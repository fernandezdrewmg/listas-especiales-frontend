-- Listas Especiales: historial privado de lotes y expedientes. Ejecutar una vez.
begin;
create schema if not exists listas_private;
create table if not exists public.listas_expedientes (
  id uuid primary key, modo text not null check(modo in ('lote','juridica')),
  titulo text not null check(length(titulo) between 1 and 320),
  origen text not null check(origen in ('WEB','ESCRITORIO')), cliente text not null,
  autor uuid not null, creado timestamptz not null default now(),
  informe jsonb not null check(jsonb_typeof(informe)='object' and octet_length(informe::text)<=12582912)
);
alter table public.listas_expedientes enable row level security;
revoke all on public.listas_expedientes from public,anon,authenticated;
grant select,insert(id,modo,titulo,origen,informe) on public.listas_expedientes to authenticated;
create index if not exists listas_expedientes_entidad_fecha on public.listas_expedientes(cliente,creado desc);
alter table public.busquedas add column if not exists expediente_id uuid references public.listas_expedientes(id);
create unique index if not exists busquedas_expediente_unico on public.busquedas(expediente_id) where expediente_id is not null;

-- Solo la identidad verificada de Auth determina la entidad, el autor y el rol.
create or replace function listas_private.perfil_expediente()
returns table(entidad text, reportes boolean) language sql stable security definer set search_path='' as $$
  select min(u.cliente::text), bool_and(lower(btrim(coalesce(u."Reporte"::text,''))) in ('si','sí'))
  from public.usuarios u where auth.uid() is not null and lower(btrim(u.email::text))=lower(btrim(auth.jwt()->>'email'))
  having count(*)=1 and min(btrim(u.cliente::text))<>'' and bool_and(lower(btrim(coalesce(u.estado::text,'')))<>'baja');
$$;
revoke all on function listas_private.perfil_expediente() from public,anon;
grant usage on schema listas_private to authenticated;
grant execute on function listas_private.perfil_expediente() to authenticated;
drop policy if exists expediente_lectura on public.listas_expedientes;
create policy expediente_lectura on public.listas_expedientes for select to authenticated
using (exists(select 1 from listas_private.perfil_expediente() p where p.entidad=cliente and (autor=(select auth.uid()) or p.reportes)));
drop policy if exists expediente_alta on public.listas_expedientes;
create policy expediente_alta on public.listas_expedientes for insert to authenticated with check (
  autor=(select auth.uid()) and cliente=(select entidad from listas_private.perfil_expediente())
);
create or replace function listas_private.identificar_expediente() returns trigger
language plpgsql set search_path='' as $$
begin
  new.autor:=auth.uid(); new.cliente:=(select entidad from listas_private.perfil_expediente());
  if new.autor is null or new.cliente is null then raise exception 'Acceso no autorizado'; end if;
  if new.informe->>'version' is distinct from '1' or jsonb_typeof(new.informe->'rows') is distinct from 'array' then
    raise exception 'Formato de expediente no válido';
  end if;
  if jsonb_array_length(new.informe->'rows') not between 1 and 500 or exists (
    select from jsonb_array_elements(new.informe->'rows') r where jsonb_typeof(r->'matches') is distinct from 'array'
    or coalesce(r->>'status','') not in ('hit','clear','incomplete') or jsonb_typeof(r->'term') is distinct from 'string'
  ) then raise exception 'Registros de expediente no válidos'; end if;
  new.informe:=new.informe || jsonb_build_object('client',new.cliente,'email',auth.jwt()->>'email','title',new.titulo,'mode',new.modo,'origin',new.origen,'id',new.id);
  return new;
end $$;
drop trigger if exists identificar_expediente on public.listas_expedientes;
create trigger identificar_expediente before insert on public.listas_expedientes for each row execute function listas_private.identificar_expediente();
create or replace function listas_private.auditar_expediente() returns trigger language plpgsql set search_path='' as $$
begin
  -- El detalle, los nombres y las wallets no se copian a la tabla histórica antigua.
  insert into public.busquedas(usuario_email,criterio,cantidad_resultados,fuente,origen,fecha,expediente_id)
  values(lower(auth.jwt()->>'email'),case when new.modo='juridica' then 'Consulta jurídica' else 'Consulta por lote' end,
    (select sum(jsonb_array_length(r->'matches')) from jsonb_array_elements(new.informe->'rows') r),
    'Consulta agrupada',new.origen,new.creado,new.id);
  return new;
end $$;
drop trigger if exists auditar_expediente on public.listas_expedientes;
create trigger auditar_expediente after insert on public.listas_expedientes for each row execute function listas_private.auditar_expediente();
revoke all on function listas_private.identificar_expediente(), listas_private.auditar_expediente() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;

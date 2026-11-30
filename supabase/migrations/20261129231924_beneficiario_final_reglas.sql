-- Reglas compartidas de beneficiario final. Requiere consultas-agrupadas.sql.
-- Aditiva: los expedientes y clientes anteriores siguen siendo compatibles.
begin;
create table if not exists public.listas_bf_reglas (
  id uuid primary key default gen_random_uuid(),
  cliente text not null,
  previous_id uuid references public.listas_bf_reglas(id),
  configuration jsonb not null,
  motive text not null check(length(btrim(motive)) between 10 and 1000),
  author uuid not null,
  author_email text not null,
  created timestamptz not null default clock_timestamp()
);
create index if not exists listas_bf_reglas_entidad_fecha on public.listas_bf_reglas(cliente,created desc,id desc);
alter table public.listas_bf_reglas enable row level security;
revoke all on public.listas_bf_reglas from public,anon,authenticated;
grant select,insert(configuration,previous_id,motive) on public.listas_bf_reglas to authenticated;
drop policy if exists bf_reglas_lectura on public.listas_bf_reglas;
create policy bf_reglas_lectura on public.listas_bf_reglas for select to authenticated
using(cliente=(select entidad from listas_private.perfil_expediente()));
drop policy if exists bf_reglas_alta on public.listas_bf_reglas;
create policy bf_reglas_alta on public.listas_bf_reglas for insert to authenticated
with check(author=(select auth.uid()) and exists(select 1 from listas_private.perfil_expediente() p where p.entidad=cliente and p.reportes));

create or replace function listas_private.validar_regla_bf() returns trigger
language plpgsql security invoker set search_path='' as $$
declare p record; anterior public.listas_bf_reglas; threshold_value numeric;
begin
  select * into p from listas_private.perfil_expediente();
  if auth.uid() is null or p.entidad is null or p.reportes is distinct from true then
    raise exception using errcode='42501',message='Solo Reportes puede configurar reglas de su entidad';
  end if;
  if jsonb_typeof(new.configuration) is distinct from 'object'
    or coalesce(new.configuration->>'profile','') not in ('BO','CUSTOM')
    or jsonb_typeof(new.configuration->'threshold') is distinct from 'string'
    or coalesce(new.configuration->>'threshold','') !~ '^[0-9]{1,3}([.][0-9]{1,4})?$'
    or jsonb_typeof(new.configuration->'allowSeniorFallback') is distinct from 'boolean'
    or jsonb_typeof(new.configuration->'reference') is distinct from 'string'
    or length(btrim(new.configuration->>'reference')) not between 5 and 300
    or (select count(*) from jsonb_object_keys(new.configuration))<>4 then
    raise exception 'Configuración de beneficiario final no válida';
  end if;
  threshold_value:=(new.configuration->>'threshold')::numeric;
  if threshold_value<=0 or threshold_value>(case when new.configuration->>'profile'='BO' then 20 else 25 end) then
    raise exception 'El umbral excede el máximo del perfil';
  end if;
  -- Serializar cambios de una misma entidad y detectar ediciones concurrentes.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('listas_bf:'||p.entidad,0));
  select * into anterior from public.listas_bf_reglas where cliente=p.entidad order by created desc,id desc limit 1;
  if new.previous_id is distinct from anterior.id then
    raise exception using errcode='40001',message='La regla fue modificada; recargue antes de guardar';
  end if;
  new.cliente:=p.entidad; new.author:=auth.uid(); new.author_email:=auth.jwt()->>'email';
  new.id:=gen_random_uuid();
  new.created:=greatest(clock_timestamp(),anterior.created+interval '1 microsecond');
  return new;
end $$;
drop trigger if exists validar_regla_bf on public.listas_bf_reglas;
create trigger validar_regla_bf before insert on public.listas_bf_reglas for each row execute function listas_private.validar_regla_bf();
revoke all on function listas_private.validar_regla_bf() from public,anon,authenticated;

-- El cliente conserva la regla usada, pero no puede inventar una configuración.
-- Una regla histórica válida sigue siendo aceptable si cambió durante la consulta.
create or replace function listas_private.validar_expediente_bf() returns trigger
language plpgsql security invoker set search_path='' as $$
declare entidad_actual text; regla public.listas_bf_reglas; config jsonb; rule_id text; canonical jsonb;
begin
  if not(new.informe ? 'beneficial') then return new; end if;
  if new.modo<>'juridica' or jsonb_typeof(new.informe->'beneficial') is distinct from 'object'
    or new.informe#>>'{beneficial,version}' is distinct from '1'
    or jsonb_typeof(new.informe#>'{beneficial,rule}') is distinct from 'object' then
    raise exception 'Formato de beneficiario final no válido';
  end if;
  entidad_actual:=(select entidad from listas_private.perfil_expediente());
  if entidad_actual is null then raise exception using errcode='42501',message='Acceso no autorizado'; end if;
  rule_id:=new.informe#>>'{beneficial,rule,id}';
  if rule_id is null then
    if exists(select 1 from public.listas_bf_reglas where cliente=entidad_actual) then
      raise exception using errcode='40001',message='Existe una regla configurada para su entidad';
    end if;
    config:='{"profile":"BO","threshold":"20","allowSeniorFallback":true,"reference":"Bolivia · DS 4904, artículo 17"}'::jsonb;
    canonical:=jsonb_build_object('id',null,'configuration',config,'created',null,'author','Regla inicial');
  else
    select * into regla from public.listas_bf_reglas where id::text=rule_id and cliente=entidad_actual;
    if regla.id is null then raise exception using errcode='42501',message='La regla no pertenece a su entidad'; end if;
    config:=regla.configuration;
    canonical:=jsonb_build_object('id',regla.id,'configuration',config,'created',regla.created,'author',regla.author_email,'motive',regla.motive);
  end if;
  if new.informe#>'{beneficial,rule,configuration}' is distinct from config then
    raise exception using errcode='42501',message='La configuración no coincide con la regla autorizada';
  end if;
  new.informe:=jsonb_set(new.informe,'{beneficial,rule}',canonical);
  return new;
end $$;
drop trigger if exists validar_expediente_bf on public.listas_expedientes;
create trigger validar_expediente_bf before insert on public.listas_expedientes for each row execute function listas_private.validar_expediente_bf();
revoke all on function listas_private.validar_expediente_bf() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;

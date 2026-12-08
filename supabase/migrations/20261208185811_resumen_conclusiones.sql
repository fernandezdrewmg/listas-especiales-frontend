begin;
create table if not exists public.listas_conclusiones (
 id uuid primary key default gen_random_uuid(),
 expediente_id uuid not null references public.listas_expedientes(id),
 previous_id uuid references public.listas_conclusiones(id),
 texto text not null check(length(btrim(texto)) between 1 and 6000),
 autor uuid not null, autor_email text not null, creado timestamptz not null default now()
);
alter table public.listas_conclusiones enable row level security;
revoke all on public.listas_conclusiones from public,anon,authenticated;
grant select,insert(expediente_id,previous_id,texto) on public.listas_conclusiones to authenticated;
create index if not exists listas_conclusiones_expediente_fecha on public.listas_conclusiones(expediente_id,creado desc,id desc);
drop policy if exists conclusion_lectura on public.listas_conclusiones;
create policy conclusion_lectura on public.listas_conclusiones for select to authenticated
using(exists(select 1 from public.listas_expedientes e where e.id=expediente_id));
drop policy if exists conclusion_alta on public.listas_conclusiones;
create policy conclusion_alta on public.listas_conclusiones for insert to authenticated
with check(autor=(select auth.uid()) and exists(select 1 from public.listas_expedientes e where e.id=expediente_id));
-- La RLS del expediente admite únicamente al autor o al rol Reportes de su entidad.
create or replace function listas_private.identificar_conclusion() returns trigger
language plpgsql security invoker set search_path='' as $$
declare anterior public.listas_conclusiones;
begin
 if auth.uid() is null or not exists(select 1 from public.listas_expedientes where id=new.expediente_id) then
  raise exception using errcode='42501',message='No tiene acceso a este expediente';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('listas_conclusion:'||new.expediente_id::text,0));
 select * into anterior from public.listas_conclusiones where expediente_id=new.expediente_id order by creado desc,id desc limit 1;
 if new.previous_id is distinct from anterior.id then
  raise exception using errcode='40001',message='Hay una nueva conclusión; recargue antes de guardar';
 end if;
 new.id:=gen_random_uuid();new.autor:=auth.uid();new.autor_email:=auth.jwt()->>'email';
 new.texto:=btrim(new.texto);new.creado:=greatest(clock_timestamp(),anterior.creado+interval '1 microsecond');
 return new;
end $$;
drop trigger if exists identificar_conclusion on public.listas_conclusiones;
create trigger identificar_conclusion before insert on public.listas_conclusiones for each row execute function listas_private.identificar_conclusion();
revoke all on function listas_private.identificar_conclusion() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;

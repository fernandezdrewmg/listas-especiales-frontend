-- Reglas propias: conserva historial, permisos y compatibilidad de reglas anteriores.
begin;
create or replace function listas_private.validar_regla_bf() returns trigger
language plpgsql security invoker set search_path='' as $$
declare p record; anterior public.listas_bf_reglas; threshold_value numeric;
begin
  select * into p from listas_private.perfil_expediente();
  if auth.uid() is null or p.entidad is null or p.reportes is distinct from true then
    raise exception using errcode='42501',message='Solo Reportes puede configurar reglas de su entidad';
  end if;
  if jsonb_typeof(new.configuration) is distinct from 'object'
    or coalesce(new.configuration->>'profile','') not in ('BO','CUSTOM','ORG')
    or jsonb_typeof(new.configuration->'threshold') is distinct from 'string'
    or coalesce(new.configuration->>'threshold','') !~ '^[0-9]{1,3}([.][0-9]{1,4})?$'
    or jsonb_typeof(new.configuration->'allowSeniorFallback') is distinct from 'boolean'
    or jsonb_typeof(new.configuration->'reference') is distinct from 'string'
    or length(btrim(new.configuration->>'reference')) not between 5 and 300
    or (select count(*) from jsonb_object_keys(new.configuration))<>4 then
    raise exception 'Configuración de beneficiario final no válida';
  end if;
  threshold_value:=(new.configuration->>'threshold')::numeric;
  if threshold_value<=0 or threshold_value>(case when new.configuration->>'profile'='ORG' then 100 when new.configuration->>'profile'='BO' then 20 else 25 end) then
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
revoke all on function listas_private.validar_regla_bf() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;

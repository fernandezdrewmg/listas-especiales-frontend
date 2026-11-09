begin;
-- Distribución por código y campo en consultas individuales. NULL conserva el
-- significado de los registros históricos que solo enumeraban sus fuentes.
alter table public.busquedas add column if not exists conteo_coincidencias jsonb;
notify pgrst, 'reload schema';
commit;

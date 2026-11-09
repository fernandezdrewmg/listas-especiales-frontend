import { supabase } from "../supabaseClient";

// Proyectar los mismos campos que la consulta por nombre, nunca descargar la lista para filtrar.
const columns = [
  "nombre_completo:NombreCompleto", "codigo:Codigo", "nro_documento:NroDocumento",
  "alias:Alias", "pais:Pais", "entidad:Entidad", "cargo:Cargo", "justificacion:Justificacion",
  "fecha_reporte:FechaReporte","pep_asociado:PEPAsociado","justificacion_all:JustificacionALL","detalle_all:DetalleALL","profesion:Profesion"
].join(",");
export function documentRequest(term, options) {
  const value=String(term ?? "").trim();
  if (!value) throw new Error("Ingrese una identificación completa.");
  const query=supabase.from("data").select(columns,options).order("NombreCompleto").order("Codigo").order("FechaReporte").order("Alias");
  // PostgREST interpreta * como comodín en ilike. Para valores literales con
  // caracteres de patrón se usa igualdad: nunca convertirlos en una búsqueda abierta.
  return /^[0-9]+$/.test(value) || /[%_*\\]/.test(value) ? query.eq("NroDocumento",value) : query.ilike("NroDocumento",value);
}
export function exactDocument(a,b) {
  const left=String(a??"").trim(), right=String(b??"").trim();
  if (!right || !left) return false;
  return /[%_*\\]/.test(right) ? left===right : left.toUpperCase()===right.toUpperCase();
}
export const documentMatch = row => ({...row, relevancia:4, campo_coincidencia:"Identificación exacta"});

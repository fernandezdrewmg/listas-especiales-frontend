import { supabase } from "../supabaseClient";
import { criteriaForReport } from "./reportCriteria";
import { countsForFile } from "./reportSummary";
export async function saveReport(report) {
  const { error } = await supabase.from("listas_expedientes").insert({
    id: report.id,
    titulo: report.title,
    modo: report.mode,
    origen: report.origin,
    informe: {...report, findingsVersion:1, criteriosReporte:criteriaForReport(report.rows), desgloseCoincidencias:countsForFile(report.rows)},
  });
  if (!error) return;
  if (error.code === "23505") {
    const lookup = await supabase
      .from("listas_expedientes")
      .select("id")
      .eq("id", report.id)
      .maybeSingle();
    if (!lookup.error && lookup.data?.id === report.id) return;
  }
  if(["42P01","PGRST205","PGRST204"].includes(error.code))
    throw new Error("El historial de expedientes no está habilitado en el servidor. Mantenga abierta esta pantalla y descargue el PDF. Cuando el administrador lo active, pulse Reintentar guardado.");
  if(["42501","PGRST301"].includes(error.code))
    throw new Error("El servidor no autorizó el guardado del expediente. Descargue el PDF y contacte al administrador para revisar su acceso.");
  throw new Error(
    "No se guardó el historial. Puede descargar el PDF y reintentar el guardado sin repetir las consultas.",
  );
}
export async function getReport(id) {
  const { data, error } = await supabase
    .from("listas_expedientes")
    .select("informe")
    .eq("id", id)
    .single();
  if (error || !data?.informe)
    throw new Error("No se pudo abrir el expediente con este acceso.");
  return data.informe;
}

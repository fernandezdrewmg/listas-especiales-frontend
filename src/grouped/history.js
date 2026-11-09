import { supabase } from "../supabaseClient";
export async function saveReport(report) {
  const { error } = await supabase.from("listas_expedientes").insert({
    id: report.id,
    titulo: report.title,
    modo: report.mode,
    origen: report.origin,
    informe: report,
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

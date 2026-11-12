import { supabase } from "../supabaseClient";

// Supabase puede limitar una respuesta incluso si el usuario no fijó un límite.
export async function readReportPages(buildPage) {
  const rows = [];
  let total;
  do {
    const { data, count, error } = await buildPage(rows.length, rows.length + 249);
    if (error) throw error;
    if (total == null && Number.isInteger(count)) total = count;
    const page = data || [];
    if (!page.length) break;
    rows.push(...page);
    if (total == null && page.length < 250) break;
  } while (total == null || rows.length < total);
  return rows;
}

export async function loadReportHistory(emails, desde, hasta) {
  const fields = "id,usuario_email,criterio,cantidad_resultados,fecha,fuente,origen";
  const file = "expediente:listas_expedientes!expediente_id(id,titulo,origen,variante:informe->>variant,resumen:informe->criteriosReporte,conteo:informe->desgloseCoincidencias)";
  const start = desde && new Date(desde + "T00:00:00-04:00").toISOString();
  const end = hasta && new Date(Date.parse(hasta + "T00:00:00-04:00") + 86400000).toISOString();
  const available = { counts:true, files:true };
  const rows = [];
  for (let i = 0; i < emails.length; i += 50) {
    const group = emails.slice(i, i + 50);
    const page = await readReportPages(async (from, to) => {
      for (;;) {
        const columns = [fields, available.counts && "conteo_coincidencias", available.files && file].filter(Boolean).join(",");
        let query = supabase.from("busquedas").select(columns, from === 0 ? { count: "exact" } : {});
        query = group.length === 1 ? query.eq("usuario_email", group[0]) : query.in("usuario_email", group);
        if (start) query = query.gte("fecha", start);
        if (end) query = query.lt("fecha", end);
        const response = await query.order("id").range(from, to);
        const error = response.error;
        if (available.counts && ["42703", "PGRST204"].includes(error?.code) && error.message?.includes("conteo_coincidencias")) {
          available.counts = false;
        } else if (available.files && ["PGRST200", "PGRST204", "PGRST205", "42P01", "42703"].includes(error?.code)) {
          available.files = false;
        } else {
          return response;
        }
      }
    });
    for (const row of page) rows.push(row);
  }
  return rows.sort((a, b) => (Date.parse(b.fecha) || 0) - (Date.parse(a.fecha) || 0));
}

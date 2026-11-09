import { supabase } from "../supabaseClient";

// Congelar el inventario al ejecutar: no reutilizar el contador del menú,
 // que puede llevar tiempo abierto o corresponder a otro CSV.
export async function centralSnapshot(signal) {
  const [counts, updated] = await Promise.allSettled([
    supabase.rpc("obtener_resumen_global_por_codigo").abortSignal(signal),
    supabase.rpc("obtener_ultima_fecha_reporte_global").abortSignal(signal),
  ]);
  const ok = counts.status === "fulfilled" && !counts.value.error && Array.isArray(counts.value.data);
  const items = ok ? counts.value.data.map(x=>({codigo:String(x.codigo||"Sin Código").trim(),count:Number(x.count)||0})) : [];
  const raw = updated.status === "fulfilled" && !updated.value.error ? updated.value.data : null;
  const d = raw ? new Date(raw) : null;
  const lastUpdate = d && Number.isFinite(d.getTime()) ? d.toLocaleDateString("es-BO",{year:"numeric",month:"long",day:"numeric",timeZone:"America/La_Paz"}) : "No disponible";
  return {coverage:items,lastUpdate,coverageNote:ok?"":"No se pudo verificar el inventario de las listas centrales."};
}
export function addLocalCoverage(central,local) {
  const combined = new Map();
  for (const {codigo,count} of [...central,...local]) combined.set(codigo,(combined.get(codigo)||0)+count);
  return Array.from(combined,([codigo,count])=>({codigo,count})).sort((a,b)=>a.codigo.localeCompare(b.codigo,"es"));
}

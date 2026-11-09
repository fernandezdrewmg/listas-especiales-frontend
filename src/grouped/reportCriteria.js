import { countsForFile } from "./reportSummary";

const text = value => typeof value === "string" ? value.trim() : "";
export function criteriaForReport(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.filter(row=>row && typeof row==="object").map(row=>({
    group:text(row.group), type:text(row.type), term:text(row.term),
    relation:text(row.relation), row:Number.isInteger(row.row)?row.row:null
  }));
}
export function criterionText(item) {
  const name=[item.row ? "Fila "+item.row : "", item.type, item.term||"(sin criterio)"].filter(Boolean).join(" · ");
  return [item.group, name, item.relation].filter(Boolean).join(" — ");
}
export const normalized = value => String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
export function filterReport(data,term) {
  const key=normalized(term);
  return key ? data.filter(r=>[r.criterio,...(r.criterios||[]).map(criterionText)].some(s=>normalized(s).includes(key))) : data;
}
// Las versiones anteriores ya guardaban las filas completas en el JSON privado.
// Solo para esos expedientes se carga el detalle; el resto usa una proyección pequeña.
export async function enrichHistory(data,load) {
  const rows=data.map(r=>({...r,criterio:r.expediente?.titulo||r.criterio,criterios:criteriaForReport(r.expediente?.resumen)}));
  const missing=rows.filter(r=>r.expediente?.id && (!Array.isArray(r.expediente.resumen) || (Number(r.cantidad_resultados)>0 && !r.expediente.conteo)));
  let i=0;
  await Promise.all(Array.from({length:Math.min(missing.length,3)},async()=>{
    while (i < missing.length) {
      const row = missing[i++];
      try {
        const report = await load(row.expediente.id);
        row.criterios = criteriaForReport(report.rows);
        row.expediente = { ...row.expediente, conteo: countsForFile(report.rows) };
      } catch {
        row.criteriaUnavailable = !Array.isArray(row.expediente.resumen);
      }
    }
  }));
  return rows;
}

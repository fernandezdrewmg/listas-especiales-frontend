import { matchBreakdown } from "./reportSummary";
import { compactMatch } from "./model";

export const FINDINGS_NOTICE = "Una coincidencia requiere corroboración; no confirma identidad ni implica una decisión de aceptación o rechazo. La ausencia de coincidencias se limita a las fuentes y criterios consultados.";
export function summarizeFindings(report) {
  const rows = report.rows || [];
  const positive = rows.filter(r => r.matches?.length);
  const incomplete = rows.filter(r => r.status === "incomplete" || r.warning);
  const clear = rows.filter(r => r.status === "clear" && !r.warning && !r.matches?.length);
  const groups = [...new Set(rows.map(r => r.group || "Consulta individual"))].map(name => {
    const selected = rows.filter(r => (r.group || "Consulta individual") === name);
    return { name, total: selected.length, positive: selected.filter(r => r.matches?.length).length };
  });
  const records = rows.map((r, index) => {
    const breakdown = matchBreakdown(r.matches || []);
    return { index, id:r.id, term:r.term || "(sin criterio)", group:r.group, relation:r.relation,
      hits:r.matches?.length || 0, lists:Object.keys(breakdown.listas), fields:Object.keys(breakdown.campos),
      warning:r.warning || (r.status === "incomplete" ? "Consulta incompleta." : "") };
  });
  const issues = [...new Set([...(report.beneficial?.issues || []), ...(report.coverageNote ? [report.coverageNote] : [])])];
  return { version:1, total:rows.length, positive:positive.length, clear:clear.length, incomplete:incomplete.length,
    hits:rows.reduce((n,r) => n+(r.matches?.length || 0),0), groups, records, issues,
    text:`Se consultaron ${rows.length} criterios: ${positive.length} con coincidencias, ${clear.length} sin coincidencias y ${incomplete.length} con revisión incompleta. Los criterios incompletos pueden incluir coincidencias parciales. Un nombre y su identificación se cuentan como criterios separados.`,
    beneficial:report.beneficial ? `Beneficiario final: ${report.beneficial.statusLabel}.` : "",
    notice:FINDINGS_NOTICE };
}

export function individualReport({ id, term, results, client, email, origin, coverage, lastUpdate, warning }) {
  return { id, version:1, mode:"lote", variant:"nombre_individual", title:term.slice(0,300), client,email,origin,
    date:new Date().toISOString(), source:origin === "WEB" ? "Base central" : "Base central y fuentes locales configuradas",
    coverage:coverage || [], lastUpdate, coverageNote:!coverage?.length ? "La cobertura no estuvo disponible al ejecutar la consulta." : "",
    rows:[{id:"individual",type:"Nombre / denominación / wallet",term,group:"Consulta individual",relation:"",
      status:warning ? "incomplete" : results.length ? "hit" : "clear",warning:warning || "",matches:results.map(compactMatch)}] };
}

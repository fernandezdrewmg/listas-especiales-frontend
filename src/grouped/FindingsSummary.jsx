import React from "react";
import { summarizeFindings } from "./findings";
export default function FindingsSummary({report,onRecord}) {
  const s=summarizeFindings(report);
  return <section className="le-findings" aria-label="Resumen de hallazgos">
    <h4>Resumen de hallazgos</h4><small>Resumen automático basado en los resultados · Versión {s.version}</small>
    <p>{s.text}</p>
    <div className="le-findings-scroll" tabIndex={0} aria-label="Hallazgos por grupo">
      <table><thead><tr><th>Grupo</th><th>Criterios</th><th>Con coincidencias</th></tr></thead>
        <tbody>{s.groups.map(g=><tr key={g.name}><td>{g.name}</td><td>{g.total}</td><td>{g.positive}</td></tr>)}</tbody></table>
    </div>
    <div className="le-findings-scroll" tabIndex={0} aria-label="Referencias de hallazgos">
      <table><thead><tr><th>Referencia</th><th>Criterio</th><th>Listas y campos coincidentes</th><th>Revisión</th></tr></thead><tbody>
        {s.records.filter(r=>r.hits || r.warning).map(r=><tr key={r.index}>
          <td>{onRecord ? <button type="button" onClick={()=>onRecord(r.index)}>Registro {r.index+1}</button> : `Registro ${r.index+1}`}</td>
          <td>{r.term}<small>{r.group}{r.relation ? ` · ${r.relation}` : ""}</small></td>
          <td>{r.hits ? `${r.hits} coincidencia(s) · ${r.lists.join(", ")} · ${r.fields.join(", ")}` : "Sin resultado concluyente"}</td>
          <td>{r.warning || "Corroborar los datos de identidad y el registro de origen."}</td></tr>)}
      </tbody></table>
    </div>
    {s.beneficial && <p>{s.beneficial}</p>}
    {s.issues.length>0 && <ul>{s.issues.map(x=><li key={x}>{x}</li>)}</ul>}
    <p className="le-findings-notice">{s.notice}</p>
  </section>;
}

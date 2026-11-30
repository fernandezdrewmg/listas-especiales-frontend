import React from "react";
export default function BeneficialResult({ value:b }) {
  if (!b) return null;
  return <section className="le-bf-result">
    <h4>Beneficiario final</h4>
    <p><strong>{b.statusLabel}</strong></p>
    <p>{b.rule.configuration.reference} · Umbral ≥ {b.rule.configuration.threshold} % · Regla {b.rule.id || "inicial"}</p>
    <p>{b.notice}</p>
    {!!b.issues.length && <ul className="le-error">{b.issues.map((s,i)=><li key={i}>{s}</li>)}</ul>}
    {b.candidates.length > 0 && <div className="le-scroll le-bf-table"><table><thead><tr><th>Persona / identificación</th><th>Directa</th><th>Indirecta</th><th>Total conocido</th><th>Criterio</th></tr></thead><tbody>{b.candidates.map(p=><tr key={p.id}><td>{p.name}<br/><small>{p.document || "Documento no declarado"}</small></td><td>{p.direct}</td><td>{p.indirect}</td><td>{p.total}{p.unknown ? " + participación sin determinar" : ""}</td><td>{p.basis.join(" · ")}</td></tr>)}</tbody></table></div>}
    <details><summary>Ver cálculo y respaldo de la estructura declarada</summary>
      {b.persons.map(p=><div key={p.id} className="le-match"><strong>{p.name} · {p.total}</strong>{p.paths.map((path,i)=><p key={i}>{path.route.map(x=>x.name+" ("+x.percentage+")").join(" → ")} = {path.effective}</p>)}{p.controls.map((c,i)=><p key={"c"+i}>Control: {c.reason} · Respaldo: {c.evidence || "Pendiente"}</p>)}</div>)}
      {b.relationships.filter(p=>p.evidence).map(p=><p key={p.id}>{p.name}: {p.evidence}</p>)}
      {b.ownershipReason && <p>Composición accionaria: {b.ownershipReason}</p>}
      {b.controlReviewNote && <p>Revisión de control: {b.controlReviewNote}</p>}
      {b.diligenceNote && <p>Evaluación subsidiaria: {b.diligenceNote}</p>}
    </details>
  </section>;
}

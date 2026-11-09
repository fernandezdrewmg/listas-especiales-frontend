import React from "react";
import { summarizeReport } from "../grouped/reportSummary";
import "./ReportSummary.css";

const format = new Intl.NumberFormat("es-BO");

function Breakdown({ title, label, groups, showPositive = true }) {
  if (!groups.length) return null;
  return (
    <table className="le-breakdown">
      <caption>{title}</caption>
      <thead><tr>
        <th scope="col">{label}</th>
        <th scope="col">Consultas</th>
        {showPositive && <th scope="col">Con coincidencias</th>}
        <th scope="col">Coincidencias</th>
      </tr></thead>
      <tbody>{groups.map(group => <tr key={group.name}>
        <th scope="row">{group.name}</th>
        <td>{format.format(group.queries)}</td>
        {showPositive && <td>{format.format(group.positive)}</td>}
        <td>{format.format(group.hits)}</td>
      </tr>)}</tbody>
    </table>
  );
}

export default function ReportSummary({ rows }) {
  const summary = summarizeReport(rows);
  return (
    <section className="le-activity" aria-label="Resumen de consultas">
      <h3>Resumen de consultas</h3>
      <dl className="le-activity-totals">
        <div><dt>Consultas realizadas</dt><dd>{format.format(summary.queries)}</dd></div>
        <div><dt>Consultas con coincidencias</dt><dd>{format.format(summary.positive)}</dd></div>
        <div><dt>Coincidencias registradas</dt><dd>{format.format(summary.hits)}</dd></div>
        <div><dt>Usuarios con actividad</dt><dd>{format.format(summary.users.length)}</dd></div>
      </dl>
      {summary.queries > 0 && <>
        <div className="le-activity-columns">
          <Breakdown title="Por plataforma" label="Plataforma" groups={summary.platforms}/>
          <Breakdown title="Por usuario" label="Usuario" groups={summary.users}/>
          <Breakdown title="Por campo coincidente" label="Campo" groups={summary.fields} showPositive={false}/>
          <Breakdown title="Por lista de coincidencia" label="Lista / código" groups={summary.lists} showPositive={false}/>
        </div>
        {(summary.lists.length > 1 || summary.fields.length > 1) && <p>Una consulta puede aparecer en varias listas y campos.</p>}
        {summary.unattributed > 0 && <p>Coincidencias sin desglose por lista en el historial: <strong>{format.format(summary.unattributed)}</strong>.</p>}
      </>}
    </section>
  );
}

import React, { useState } from "react";
import { counts, fields, outcomeText } from "./model";
import BeneficialResult from "./BeneficialResult";
import FindingsSummary from "./FindingsSummary";
import ConclusionPanel from "./ConclusionPanel";
export default function GroupResult({ report: r, logoUrl, saved=true, summaryOnly=false }) {
  const [conclusion,setConclusion]=useState(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const n = counts(r.rows);
  async function download() {
    setBusy(true);
    setError("");
    try {
      const { downloadReport } = await import("./pdf");
      await downloadReport({...r,conclusion}, logoUrl);
    } catch (e) {
      setError(e.message || "No se pudo generar el PDF.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="le-group le-results">
      <div className="le-result-head">
        <div>
          <small>INFORME DE CONSULTA</small>
          <h3>{r.title}</h3>
          <p>
            {r.client} · {new Date(r.date).toLocaleString("es-BO")}
          </p>
        </div>
        <button
          type="button"
          className="le-primary"
          disabled={busy}
          onClick={download}
        >
          {busy ? "Preparando PDF…" : "Descargar PDF"}
        </button>
      </div>
      {error && (
        <p role="alert" className="le-error">
          {error}
        </p>
      )}
      <div className="le-metrics">
        {[
          [n.total, "Registros"],
          [n.hit, "Con coincidencias"],
          [n.clear, "Sin coincidencias"],
          [n.incomplete, "Incompletos"],
        ].map(([v, k]) => (
          <div key={k}>
            <strong>{v}</strong>
            <span>{k}</span>
          </div>
        ))}
      </div>
      {r.mode === "juridica" && <p>Composición accionaria: {r.ownership}.</p>}
      <FindingsSummary report={r} onRecord={summaryOnly ? undefined : index=>{const el=document.getElementById(`record-${r.id}-${index}`);if(el){el.open=true;el.scrollIntoView({behavior:"smooth",block:"start"});}}}/>
      <ConclusionPanel key={r.id} reportId={r.id} saved={saved} onLatest={setConclusion}/>
      <BeneficialResult value={r.beneficial} />
      {!summaryOnly && [...new Set(r.rows.map((x) => x.group))].map((group) => (
        <section key={group}>
          <h4>{group}</h4>
          {r.rows
            .filter((x) => x.group === group)
            .map((row) => (
              <details key={row.id} id={`record-${r.id}-${r.rows.indexOf(row)}`}>
                <summary>
                  <span>
                    Registro {r.rows.indexOf(row)+1} · {row.row ? "Fila " + row.row + " · " : ""}
                    {row.term || "(sin criterio)"} <small>{row.type}</small>
                  </span>
                  <b data-status={row.status}>
                    {outcomeText(row)}
                  </b>
                </summary>
                {row.relation && <p>{row.relation}</p>}
                {row.warning && <p className="le-error">{row.warning}</p>}
                {row.matches.map((m, i) => (
                  <div className="le-match" key={i}>
                    {fields
                      .filter(([k]) => m[k])
                      .map(([k, h]) => (
                        <span key={k}>
                          <strong>{h}: </strong>
                          {m[k]}{" "}
                        </span>
                      ))}
                  </div>
                ))}
              </details>
            ))}
        </section>
      ))}
    </div>
  );
}

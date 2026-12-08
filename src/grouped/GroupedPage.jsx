import React, { useEffect, useRef, useState } from "react";
import CompanyForm from "./CompanyForm";
import GroupResult from "./GroupResult";
import { companyRows, newCompany, screenRows } from "./model";
import { prepareSources, origin } from "./platform";
import { saveReport } from "./history";
import { calculateBeneficial } from "./beneficial";
import { loadBFRule } from "./beneficialRules";
import "./grouped.css";
export default function GroupedPage({
  mode,
  client,
  email,
  logoUrl,
  onNameSearch,
  onSaved,
  onBusy,
}) {
  const [form, setForm] = useState(newCompany),
    [file, setFile] = useState(""),
    [rows, setRows] = useState([]);
  const [report, setReport] = useState(null),
    [audit, setAudit] = useState(""),
    [error, setError] = useState("");
  const [busy, setBusy] = useState(false),
    [progress, setProgress] = useState([0, 0]);
  const operation = useRef(null),
    seq = useRef(0),
    mounted = useRef(false),
    fileInput = useRef(null);
  const company = mode === "juridica";
  const byDocument = mode === "document";
  const [documentTerm,setDocumentTerm]=useState("");
  const [rule,setRule]=useState(null),[ruleLoading,setRuleLoading]=useState(false),[ruleError,setRuleError]=useState("");
  const ruleRequest=useRef(0);
  async function refreshRule() {
    const request=++ruleRequest.current;
    setRuleLoading(true);setRuleError("");setRule(null);
    try {const r=await loadBFRule(client);if(mounted.current&&request===ruleRequest.current)setRule(r);}
    catch(x){if(mounted.current&&request===ruleRequest.current)setRuleError(x.message);}
    finally{if(mounted.current&&request===ruleRequest.current)setRuleLoading(false);}
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      operation.current?.abort();
    };
  }, []);
  useEffect(()=>{
    if(!company||!client)return;
    const ctrl=new AbortController(),request=++ruleRequest.current;
    setRule(null);setRuleLoading(true);setRuleError("");
    loadBFRule(client,ctrl.signal).then(r=>{if(!ctrl.signal.aborted&&request===ruleRequest.current)setRule(r);}).catch(x=>{if(!ctrl.signal.aborted&&request===ruleRequest.current)setRuleError(x.message);}).finally(()=>{if(!ctrl.signal.aborted&&request===ruleRequest.current)setRuleLoading(false);});
    return ()=>ctrl.abort();
  },[company,client]);
  async function upload(f) {
    const request = ++seq.current;
    setError("");
    setRows([]);
    setFile("");
    setReport(null);
    setAudit("");
    if (!f) return;
    try {
      const { importBatch } = await import("./input");
      const parsed = await importBatch(f);
      if (request === seq.current && mounted.current) {
        setRows(parsed);
        setFile(f.name);
      }
    } catch (e) {
      if (request === seq.current && mounted.current)
        setError(e.message || "Archivo no válido.");
    }
  }
  function editForm(next) {
    setForm(next);
    setReport(null);
    setAudit("");
    setError("");
  }
  async function persist(r) {
    try {
      await saveReport(r);
      if (mounted.current) {
        setAudit("saved");
        onSaved();
      }
    } catch (e) {
      if (mounted.current) {
        setAudit("failed");
        setError(e.message);
      }
    }
  }
  async function run(e) {
    e.preventDefault();
    if (operation.current) return;
    let inputs;
    try {
      inputs = company ? companyRows(form) : byDocument ?
        [{id:"documento",type:"Identificación",term:documentTerm.trim(),group:"Consulta individual",relation:"",issue:""}] : rows;
      if(byDocument && !documentTerm.trim()) throw new Error("Ingrese una identificación completa.");
      if (!inputs.length) throw new Error("Cargue la plantilla.");
    } catch (x) {
      setError(x.message);
      return;
    }
    const ctrl = new AbortController();
    operation.current = ctrl;
    setBusy(true);
    onBusy(true);
    setError("");
    setReport(null);
    setAudit("");
    setProgress([0, inputs.length]);
    try {
      let beneficial;
      if(company && form.beneficialEnabled) {
        const current=await loadBFRule(client,ctrl.signal);
        if(!rule || current.id!==rule.id) {setRule(current);throw new Error("La regla de beneficiario final cambió. Revise el umbral mostrado y vuelva a consultar.");}
        beneficial=calculateBeneficial(form,current);
      }
      const sources = await prepareSources(ctrl.signal);
      const lookup = sources.lookup;
      const result = await screenRows(
        inputs,
        lookup,
        (n) => {
          if (mounted.current) setProgress([n, inputs.length]);
        },
        ctrl.signal,
      );
      if (ctrl.signal.aborted) return;
      const r = {
        id: crypto.randomUUID(),
        version: 1,
        // Un expediente de un solo criterio utiliza el formato de lista ya admitido
        // por instalaciones 1.2.0; la variante conserva su presentación individual.
        mode:company?"juridica":"lote",
        ...(byDocument?{variant:"identificacion_individual"}:{}),
        origin,
        title: company ? form.name.trim() : byDocument ? "Consulta por identificación" : file.slice(0, 300),
        client,
        email,
        date: new Date().toISOString(),
        ownership: company
          ? form.people.some((p) => p.role === "owner")
            ? "Participantes declarados"
            : form.ownership
          : "",
        source: sources.source,
        coverage: sources.coverage,
        lastUpdate: sources.lastUpdate,
        coverageNote: sources.coverageNote,
        rows: result,
        ...(beneficial ? {beneficial} : {}),
      };
      setReport(r);
      await persist(r);
    } catch (x) {
      if (mounted.current)
        setError(
          ctrl.signal.aborted
            ? "Consulta cancelada. No se guardó un expediente parcial."
            : x.message,
        );
    } finally {
      operation.current = null;
      if (mounted.current) {
        setBusy(false);
        onBusy(false);
      }
    }
  }
  async function retry() {
    if (busy) return;
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      await persist(report);
    } finally {
      if (mounted.current) {
        setBusy(false);
        onBusy(false);
      }
    }
  }
  const invalid = rows.filter((r) => r.issue);
  return (
    <div className="le-group">
      <form onSubmit={run} className="le-panel">
        <small>
          {company ? "EXPEDIENTE DE ENTIDAD" : byDocument ? "CONSULTA INDIVIDUAL" : "CONSULTA POR ARCHIVO"}
        </small>
        <h2>{company ? "Cliente jurídico" : byDocument ? "Consulta por identificación" : "Búsqueda por lotes"}</h2>
        <p>
          {company
            ? "Ingrese nombres y, si los conoce, los documentos completos. Cada nombre y cada identificación se verifican por separado dentro del mismo expediente."
            : byDocument ? "Ingrese el documento completo, incluidos sus ceros iniciales y complemento. La coincidencia es exacta." : "Complete la primera hoja de la plantilla: un tipo y un criterio por fila. Para CI, NIT o pasaporte use el tipo Identificación y guarde el valor como texto. Máximo 500 registros."}
        </p>
        {byDocument ? <div className="le-form"><label>Identificación completa<input required value={documentTerm} disabled={busy} maxLength={300} spellCheck={false} placeholder="CI, NIT o pasaporte" onChange={e=>{setDocumentTerm(e.target.value);setReport(null);setAudit("");setError("");}}/></label>
        <button type="button" className="le-link" disabled={busy} onClick={onNameSearch}>Volver a consulta por nombre</button></div> : company ? (
          <CompanyForm value={form} onChange={editForm} disabled={busy} rule={rule} ruleLoading={ruleLoading} ruleError={ruleError} onReloadRule={refreshRule} />
        ) : (
          <>
            <div className="le-import">
              <a
                href="./plantilla-listas.xlsx"
                download="Plantilla de consultas.xlsx"
              >
                ↓ Descargar plantilla Excel
              </a>
              <label>
                Archivo de consultas (.xlsx o .csv)
                <input
                  ref={fileInput}
                  type="file"
                  accept=".xlsx,.csv"
                  disabled={busy}
                  onChange={(e) => upload(e.target.files?.[0])}
                />
              </label>
            </div>
            {rows.length > 0 && (
              <div className="le-preview">
                <strong>
                  {file} · {rows.length} registros
                </strong>
                <p>
                  {invalid.length
                    ? invalid.length +
                      " fila(s) se incluirán como incompletas. Puede corregir el archivo y volver a cargarlo."
                    : "Todas las filas están listas para consultar."}
                </p>
                <details open={invalid.length > 0}>
                  <summary>Revisar filas</summary>
                  <div className="le-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Fila</th>
                          <th>Tipo</th>
                          <th>Criterio</th>
                          <th>Validación</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.id}>
                            <td>{r.row}</td>
                            <td>{r.type}</td>
                            <td>{r.term}</td>
                            <td>{r.issue || "Lista"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </div>
            )}
          </>
        )}
        <div className="le-actions">
          <button
            className="le-primary"
            disabled={
              !email ||
              !client ||
              busy ||
              (company && form.beneficialEnabled && (ruleLoading || !rule)) ||
              (byDocument ? !documentTerm.trim() : (!company && !rows.some((r) => !r.issue)))
            }
            type="submit"
          >
            {busy
              ? "Procesando…"
              : company
                ? "Consultar entidad"
                : byDocument ? "Consultar identificación" : "Consultar lote"}
          </button>
          {busy && !report && (
            <>
              <span role="status">
                {progress[0]} de {progress[1]} registros
              </span>
              <button
                type="button"
                className="le-subtle"
                onClick={() => operation.current?.abort()}
              >
                Cancelar consulta
              </button>
            </>
          )}
        </div>
      </form>
      {error && (
        <p role="alert" className="le-error">
          {error}
        </p>
      )}
      {report && (
        <>
          <div className="le-audit" role="status">
            {audit === "saved"
              ? "Expediente guardado en el historial."
              : audit === "failed"
                ? "Pendiente de guardar en el historial."
                : "Guardando expediente…"}{" "}
            {audit === "failed" && (
              <button type="button" disabled={busy} onClick={retry}>
                Reintentar guardado
              </button>
            )}
          </div>
          <GroupResult key={report.id} report={report} logoUrl={logoUrl} saved={audit === "saved"} />
        </>
      )}
    </div>
  );
}

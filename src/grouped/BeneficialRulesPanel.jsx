import React, { useState } from "react";
import { loadBFRule, saveBFRule, loadBFRuleHistory } from "./beneficialRules";
export default function BeneficialRulesPanel({ client, canManage }) {
  const [open,setOpen]=useState(false), [rule,setRule]=useState(null), [draft,setDraft]=useState(null);
  const [busy,setBusy]=useState(false), [error,setError]=useState(""), [message,setMessage]=useState(""), [motive,setMotive]=useState("");
  const [history,setHistory]=useState([]),[more,setMore]=useState(false),[historyError,setHistoryError]=useState("");
  async function historyPage(reset=false){
    setHistoryError("");
    try{const page=await loadBFRuleHistory(client,reset?0:history.length);setHistory(old=>reset?page:[...old,...page]);setMore(page.length===50);}
    catch(e){setHistoryError(e.message);}
  }
  async function load() {
    setBusy(true);setError("");setMessage("");
    try { const r=await loadBFRule(client);setRule(r);setDraft({...r.configuration,profile:"ORG"});setMotive("");await historyPage(true); }
    catch(e){setError(e.message);} finally{setBusy(false);}
  }
  async function save() {
    setBusy(true);setError("");setMessage("");
    try { const r=await saveBFRule({...draft,profile:"ORG"},rule.id,motive);setRule(r);setDraft({...r.configuration,profile:"ORG"});setMotive("");setMessage("Regla guardada para las próximas consultas de su entidad en web y escritorio. Los expedientes anteriores conservan su regla.");await historyPage(true); }
    catch(e){setError(e.message);} finally{setBusy(false);}
  }
  if (!canManage) return null;
  return <section className="le-group le-bf-settings">
    <button type="button" className="le-subtle" aria-expanded={open} onClick={()=>{setOpen(!open);if(!open)load();}}>Reglas de beneficiario final</button>
    {open && <div className="le-form">
      <p>Configuración de {client}. Cada cambio registra su autor y motivo. Se aplica a las nuevas consultas de todos los usuarios de esta entidad.</p>
      {busy && <p role="status">Procesando configuración…</p>}
      {error && <p role="alert" className="le-error">{error}</p>}
      {message && <p role="status">{message}</p>}
      {draft && <fieldset disabled={busy} className="le-form">
        <div className="le-line">
          <label>Nombre de la regla<input maxLength={300} minLength={5} value={draft.reference} onChange={e=>setDraft({...draft,reference:e.target.value})} placeholder="Ej.: Política interna de beneficiario final"/></label>
          <label>Umbral inclusivo (%)<input inputMode="decimal" value={draft.threshold} maxLength={9} onChange={e=>setDraft({...draft,threshold:e.target.value})}/></label>
        </div>
        <label className="le-check"><input type="checkbox" checked={draft.allowSeniorFallback} onChange={e=>setDraft({...draft,allowSeniorFallback:e.target.checked})}/>Permitir el criterio subsidiario de mayor rango gerencial, con revisión y justificación documentadas</label>
        <p>El porcentaje admite hasta cuatro decimales, debe ser mayor que 0 y puede llegar al 100 %. Incluye la igualdad. Esta es una política de su organización; configurarla no acredita su cumplimiento normativo. La revisión de control por otros medios se mantiene siempre.</p>
        <label>Motivo del cambio<textarea rows={2} maxLength={1000} value={motive} onChange={e=>setMotive(e.target.value)}/></label>
        <div className="le-actions"><button type="button" className="le-primary" onClick={save}>Guardar regla para mi entidad</button></div>
        <small>Regla vigente: {rule.author}{rule.created ? " · "+new Date(rule.created).toLocaleString("es-BO") : " · 20 % inclusivo"}{rule.id ? " · "+rule.id : ""}</small>
      </fieldset>}
      <button type="button" className="le-subtle" disabled={busy} onClick={load}>Recargar configuración</button>
      <h4>Historial de cambios de reglas</h4>
      {historyError&&<p role="alert" className="le-error">No se pudo cargar el historial: {historyError}</p>}
      {!history.length&&!historyError&&!busy&&<p>Aún no hay cambios registrados. Se utiliza la regla inicial.</p>}
      {!!history.length&&<div className="le-scroll le-bf-history" tabIndex={0} aria-label="Historial de reglas de la organización"><table><thead><tr><th>Fecha y usuario</th><th>Nombre de regla</th><th>Porcentaje</th><th>Criterio subsidiario</th><th>Motivo</th></tr></thead><tbody>{history.map(r=><tr key={r.id}><td>{new Date(r.created).toLocaleString("es-BO",{timeZone:"America/La_Paz"})}<br/>{r.author}</td><td>{r.configuration.reference}{r.id===rule?.id&&<strong> · Vigente</strong>}</td><td>≥ {r.configuration.threshold} %</td><td>{r.configuration.allowSeniorFallback?"Permitido":"No permitido"}</td><td>{r.motive}</td></tr>)}</tbody></table></div>}
      {more&&<button type="button" className="le-subtle" disabled={busy} onClick={async()=>{setBusy(true);try{await historyPage();}finally{setBusy(false);}}}>Cargar cambios anteriores</button>}
    </div>}
  </section>;
}

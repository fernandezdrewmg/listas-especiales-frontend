import React, { useState } from "react";
import { loadBFRule, saveBFRule } from "./beneficialRules";
export default function BeneficialRulesPanel({ client, canManage }) {
  const [open,setOpen]=useState(false), [rule,setRule]=useState(null), [draft,setDraft]=useState(null);
  const [busy,setBusy]=useState(false), [error,setError]=useState(""), [message,setMessage]=useState(""), [motive,setMotive]=useState("");
  async function load() {
    setBusy(true);setError("");setMessage("");
    try { const r=await loadBFRule(client);setRule(r);setDraft({...r.configuration});setMotive(""); }
    catch(e){setError(e.message);} finally{setBusy(false);}
  }
  async function save() {
    setBusy(true);setError("");setMessage("");
    try { const r=await saveBFRule(draft,rule.id,motive);setRule(r);setDraft({...r.configuration});setMotive("");setMessage("Regla guardada para las próximas consultas de su entidad en web y escritorio. Los expedientes anteriores conservan su regla."); }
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
          <label>Perfil de la regla<select value={draft.profile} onChange={e=>setDraft({...draft,profile:e.target.value,threshold:e.target.value==="BO"&&Number(draft.threshold)>20?"20":draft.threshold})}><option value="BO">Bolivia · máximo 20 %</option><option value="CUSTOM">Personalizado · máximo 25 %</option></select></label>
          <label>Umbral inclusivo (%)<input inputMode="decimal" value={draft.threshold} maxLength={9} onChange={e=>setDraft({...draft,threshold:e.target.value})}/></label>
        </div>
        <label>Referencia normativa o política aplicable<input maxLength={300} value={draft.reference} onChange={e=>setDraft({...draft,reference:e.target.value})}/></label>
        <label className="le-check"><input type="checkbox" checked={draft.allowSeniorFallback} onChange={e=>setDraft({...draft,allowSeniorFallback:e.target.checked})}/>Permitir el criterio subsidiario de mayor rango gerencial, con revisión y justificación documentadas</label>
        <p>El umbral incluye la igualdad. La revisión de control por otros medios se mantiene siempre. Un perfil personalizado debe corresponder a la normativa aplicable a su entidad.</p>
        <label>Motivo del cambio<textarea rows={2} maxLength={1000} value={motive} onChange={e=>setMotive(e.target.value)}/></label>
        <div className="le-actions"><button type="button" className="le-primary" onClick={save}>Guardar regla para mi entidad</button></div>
        <small>Regla vigente: {rule.author}{rule.created ? " · "+new Date(rule.created).toLocaleString("es-BO") : " · 20 % inclusivo"}{rule.id ? " · "+rule.id : ""}</small>
      </fieldset>}
      <button type="button" className="le-subtle" disabled={busy} onClick={load}>Recargar configuración</button>
    </div>}
  </section>;
}

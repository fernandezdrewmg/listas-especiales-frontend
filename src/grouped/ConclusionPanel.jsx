import React, {useEffect,useState} from "react";
import {loadConclusions,saveConclusion} from "./conclusions";
export default function ConclusionPanel({reportId,saved=true,onLatest}) {
  const [items,setItems]=useState([]),[draft,setDraft]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[ready,setReady]=useState(false),[more,setMore]=useState(false);
  useEffect(()=>{
    let active=true;setReady(false);setItems([]);setDraft("");setError("");onLatest(null);
    if(saved)loadConclusions(reportId).then(rows=>{if(active){setItems(rows);setMore(rows.length===50);setReady(true);onLatest(rows[0] || null);}}).catch(e=>{if(active)setError(e.message);});
    return ()=>{active=false;};
  },[reportId,saved,onLatest]);
  async function refresh(append=false){
    setBusy(true);setError("");
    try{const rows=await loadConclusions(reportId,append?items.length:0);setItems(append?[...items,...rows]:rows);setMore(rows.length===50);setReady(true);if(!append)onLatest(rows[0] || null);}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function save(){
    setBusy(true);setError("");
    try{const row=await saveConclusion(reportId,draft,items[0]?.id);setItems([row,...items]);onLatest(row);setDraft("");}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <section className="le-conclusion" aria-label="Conclusión del analista">
    <h4>Conclusión del analista <small>Opcional</small></h4>
    <p>Puede consultar, guardar el expediente y descargar el PDF sin completar este campo. El PDF incorpora únicamente la última conclusión guardada.</p>
    {!saved ? <p>Guarde primero el expediente para añadir una conclusión.</p> : <>
      {items[0] && <blockquote><p>{items[0].texto}</p><small>{items[0].autor_email} · {new Date(items[0].creado).toLocaleString("es-BO",{timeZone:"America/La_Paz"})}</small></blockquote>}
      {ready && !items.length && <p>Sin conclusión registrada.</p>}
      <label>Observaciones o conclusión (opcional)<textarea maxLength={6000} rows={4} value={draft} disabled={busy||!ready} onChange={e=>setDraft(e.target.value)}/></label>
      <small>{draft.length}/6000 · Cada versión conserva su autor y fecha.</small>
      {draft.trim() && <p>Texto pendiente de guardar; aún no se incluirá en el PDF.</p>}
      <div className="le-actions"><button type="button" disabled={busy||!ready||!draft.trim()} onClick={save}>Guardar conclusión</button>
      <button type="button" disabled={busy} onClick={()=>refresh(false)}>Recargar conclusiones</button></div>
      {items.length>1 && <details><summary>Historial de conclusiones ({items.length}{more?"+":""})</summary><div className="le-findings-scroll">{items.slice(1).map(x=><blockquote key={x.id}><p>{x.texto}</p><small>{x.autor_email} · {new Date(x.creado).toLocaleString("es-BO",{timeZone:"America/La_Paz"})}</small></blockquote>)}</div></details>}
      {more && <button type="button" disabled={busy} onClick={()=>refresh(true)}>Cargar más versiones</button>}
    </>}
    {error && <p role="alert" className="le-error">{error}</p>}
  </section>;
}

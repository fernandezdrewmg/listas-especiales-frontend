import React from "react";
import { ROOT, MAX_TERM, removePerson } from "./model";
import { resolveBFPerson } from "./beneficial";
const uuid = () => crypto.randomUUID();
export default function CompanyForm({ value: f, onChange: set, disabled, rule, ruleError, ruleLoading, onReloadRule }) {
  const patchPerson = (id, changes) =>
    set({
      ...f,
      people: f.people.map((p) => (p.id === id ? { ...p, ...changes } : p)),
    });
  const add = (role, parent = ROOT) =>
    set({
      ...f,
      people: [
        ...f.people,
        { id: uuid(), role, parent, kind: "natural", name: "", document: "" },
      ],
    });
  const owners = f.people.filter((p) => p.role === "owner");
  const choices = [
    { id: ROOT, name: f.name || "Entidad consultada" },
    ...f.people,
  ];
  function row(p, depth = 0) {
    const children = f.people.filter((c) => c.parent === p.id);
    const identity = p.kind === "natural" ? resolveBFPerson(p,f.people) : p;
    const owner = p.role === "owner";
    return (
      <div
        key={p.id}
        className="le-person"
        style={{ marginInlineStart: Math.min(depth, 4) * 10 }}
      >
        <div className="le-line">
          {owner && (
            <label>
              Tipo de accionista
              <select
                value={p.kind}
                disabled={children.length > 0}
                onChange={(e) => patchPerson(p.id, { kind: e.target.value })}
              >
                <option value="natural">Persona natural</option>
                <option value="juridica">Persona jurídica</option>
              </select>
            </label>
          )}
          <label>
            {owner
              ? p.kind === "juridica"
                ? "Razón social del accionista"
                : "Nombre del accionista"
              : p.role === "controller" ? "Nombre de quien ejerce control" : "Nombre del gerente"}
            <input
              value={identity.name}
              readOnly={Boolean(p.sameAs)}
              maxLength={MAX_TERM}
              onChange={(e) => patchPerson(p.id, { name: e.target.value })}
            />
          </label>
          <label>{owner?"Identificación del accionista":p.role==="controller"?"Identificación de quien ejerce control":"Identificación del gerente"}<input value={identity.document||""} readOnly={Boolean(p.sameAs)} spellCheck={false} maxLength={MAX_TERM} onChange={e=>patchPerson(p.id,{document:e.target.value})} placeholder="CI, NIT o pasaporte (opcional)"/></label>
          {f.beneficialEnabled && owner && <label>Participación en esta empresa (%)<input inputMode="decimal" maxLength={9} value={p.percentage || ""} onChange={e=>patchPerson(p.id,{percentage:e.target.value})} placeholder="Sin dato"/></label>}
          <button
            type="button"
            className="le-subtle"
            onClick={() => {
              if (
                !children.length ||
                window.confirm(
                  "¿Retirar este participante y sus accionistas dependientes?",
                )
              )
                set(removePerson(f, p.id));
            }}
          >
            Retirar
          </button>
        </div>
        {p.kind === "natural" && <label>Vincular a una persona ya registrada<select value={p.sameAs||""} onChange={e=>patchPerson(p.id,{sameAs:e.target.value,name:identity.name,document:identity.document})}><option value="">Persona independiente</option>{f.people.slice(0,f.people.findIndex(x=>x.id===p.id)).filter(x=>x.kind==="natural"&&!x.sameAs).map(x=><option key={x.id} value={x.id}>{x.name || x.document || "Participante sin identificar"}</option>)}</select><small>Use esta opción si la misma persona participa por varias vías. Sus porcentajes se sumarán.</small></label>}
        {f.beneficialEnabled && <label>Documento de respaldo o referencia<input maxLength={500} value={p.evidence||""} onChange={e=>patchPerson(p.id,{evidence:e.target.value})} placeholder="Escritura, registro, acta o enlace consultado"/></label>}
        {p.role === "controller" && <label>Motivo del control efectivo<textarea maxLength={1000} rows={2} value={p.controlReason||""} onChange={e=>patchPerson(p.id,{controlReason:e.target.value})} placeholder="Describa derechos de voto, facultades de decisión u otros medios"/></label>}
        {p.kind === "juridica" && (
          <>
            <button
              type="button"
              className="le-link"
              onClick={() => add("owner", p.id)}
            >
              + Agregar accionista de {p.name || "esta empresa"}
            </button>
            {children.map((c) => row(c, depth + 1))}
          </>
        )}
      </div>
    );
  }
  return (
    <fieldset className="le-form" disabled={disabled}>
      <section>
        <h3>1. Entidad</h3>
        <label>
          Razón social <span>(obligatoria)</span>
          <input
            value={f.name}
            onChange={(e) => set({ ...f, name: e.target.value })}
            maxLength={MAX_TERM}
            placeholder="Nombre legal de la entidad"
            required
          />
        </label>
        <label>Identificación de la entidad<input value={f.document||""} maxLength={MAX_TERM} spellCheck={false} onChange={e=>set({...f,document:e.target.value})} placeholder="NIT o identificación completa (opcional)"/></label>
        <label className="le-check"><input type="checkbox" checked={Boolean(f.beneficialEnabled)} onChange={e=>set({...f,beneficialEnabled:e.target.checked})}/>Incluir análisis de beneficiario final</label>
        {f.beneficialEnabled && <div className="le-bf-rule"><p>{ruleLoading?"Consultando regla de su entidad…":rule?rule.configuration.reference+" · Umbral inclusivo: "+rule.configuration.threshold+" %":"Regla pendiente de cargar"}</p><small>Las reglas se configuran desde Reportes. El análisis registra propiedad y control sobre la información declarada.</small>{ruleError&&<p className="le-error" role="alert">{ruleError}</p>}<button type="button" className="le-link" onClick={onReloadRule} disabled={ruleLoading}>Actualizar regla</button></div>}
      </section>
      <section>
        <h3>2. Socios y accionistas</h3>
        {!owners.length && (
          <label>
            Composición accionaria
            <select
              value={f.ownership}
              onChange={(e) => set({ ...f, ownership: e.target.value })}
            >
              <option>Sin información disponible</option>
              <option>No aplica</option>
            </select>
          </label>
        )}
        {owners.filter((p) => p.parent === ROOT).map((p) => row(p))}
        {f.beneficialEnabled && !owners.length && f.ownership === "No aplica" && <label>Motivo por el que no aplica la composición accionaria<textarea rows={2} maxLength={1000} value={f.ownershipReason||""} onChange={e=>set({...f,ownershipReason:e.target.value})} placeholder="Tipo de entidad y respaldo de su estructura de control"/></label>}
        <button type="button" className="le-link" onClick={() => add("owner")}>
          + Agregar socio o accionista
        </button>
      </section>

      <section>
        <h3>3. Alta gerencia</h3>
        {f.people.filter((p) => p.role === "manager").map((p) => row(p))}
        <button
          type="button"
          className="le-link"
          onClick={() => add("manager")}
        >
          + Agregar gerente
        </button>
      </section>
      <section>
        <h3>4. Wallets</h3>
        {f.wallets.map((w) => (
          <div key={w.id} className="le-line le-person">
            <label>
              Dirección de wallet
              <input
                spellCheck="false"
                value={w.address}
                maxLength={MAX_TERM}
                onChange={(e) =>
                  set({
                    ...f,
                    wallets: f.wallets.map((x) =>
                      x.id === w.id ? { ...x, address: e.target.value } : x,
                    ),
                  })
                }
              />
            </label>
            <label>
              Titular
              <select
                aria-label="Titular"
                value={w.owner}
                onChange={(e) =>
                  set({
                    ...f,
                    wallets: f.wallets.map((x) =>
                      x.id === w.id ? { ...x, owner: e.target.value } : x,
                    ),
                  })
                }
              >
                <option value="">Titular no identificado</option>
                {choices.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name || x.document || "Participante sin nombre"}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="le-subtle"
              onClick={() =>
                set({ ...f, wallets: f.wallets.filter((x) => x.id !== w.id) })
              }
            >
              Retirar
            </button>
          </div>
        ))}
        <button
          type="button"
          className="le-link"
          onClick={() =>
            set({
              ...f,
              wallets: [...f.wallets, { id: uuid(), owner: "", address: "" }],
            })
          }
        >
          + Agregar wallet
        </button>
      </section>
      {f.beneficialEnabled && <section>
        <h3>5. Beneficiario final · control y evaluación</h3>
        <label>Revisión de control por otros medios<select value={f.controlReview||"pending"} onChange={e=>set({...f,controlReview:e.target.value})}><option value="pending">Pendiente de revisión</option><option value="identified">Se identificaron personas con control</option><option value="none">No se identificó control por otros medios</option></select></label>
        {f.people.filter(p=>p.role==="controller").map(p=>row(p))}
        <button type="button" className="le-link" onClick={()=>set({...f,controlReview:"identified",people:[...f.people,{id:uuid(),role:"controller",parent:ROOT,kind:"natural",name:"",document:""}]})}>+ Agregar persona con control efectivo</button>
        <label>Respaldo de la revisión de control<textarea rows={2} maxLength={1000} value={f.controlReviewNote||""} onChange={e=>set({...f,controlReviewNote:e.target.value})}/></label>
        {rule?.configuration.allowSeniorFallback && <details><summary>Evaluación subsidiaria de mayor rango gerencial</summary><p>Solo se aplica cuando la estructura está completa, no se identificó beneficiario por propiedad ni control y se documentaron las medidas de revisión.</p><label>Persona de mayor rango gerencial<select value={f.seniorId||""} onChange={e=>set({...f,seniorId:e.target.value})}><option value="">Pendiente de identificar</option>{f.people.filter(p=>p.role==="manager").map(p=><option key={p.id} value={p.id}>{resolveBFPerson(p,f.people).name||p.document||"Gerente sin identificar"}</option>)}</select></label><label>Medidas realizadas y justificación<textarea rows={2} maxLength={1000} value={f.diligenceNote||""} onChange={e=>set({...f,diligenceNote:e.target.value})}/></label></details>}
      </section>}
    </fieldset>
  );
}

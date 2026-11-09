import React from "react";
import { ROOT, MAX_TERM, removePerson } from "./model";
const uuid = () => crypto.randomUUID();
export default function CompanyForm({ value: f, onChange: set, disabled }) {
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
        { id: uuid(), role, parent, kind: "natural", name: "" },
      ],
    });
  const owners = f.people.filter((p) => p.role === "owner");
  const choices = [
    { id: ROOT, name: f.name || "Entidad consultada" },
    ...f.people,
  ];
  function row(p, depth = 0) {
    const children = f.people.filter((c) => c.parent === p.id);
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
              : "Nombre del gerente"}
            <input
              value={p.name}
              maxLength={MAX_TERM}
              onChange={(e) => patchPerson(p.id, { name: e.target.value })}
            />
          </label>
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
                    {x.name || "Participante sin nombre"}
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
    </fieldset>
  );
}

import { beneficialPeople } from "./beneficial";
export const MAX_ROWS = 500;
export const MAX_TERM = 300;
export const ROOT = "entidad";
export const TYPE_NAMES = ["Persona", "Empresa", "Wallet", "Identificación", "Otro"];
export const tidy = (v) => String(v ?? "").trim();
const plain = (v) =>
  tidy(v)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export function parseGrid(grid) {
  const header = (grid[0] || []).map(plain);
  const indexes = ["tipo", "criterio"].map((h) => header.indexOf(h));
  if (
    indexes.some((i) => i < 0) ||
    indexes.some((i) => header.lastIndexOf(header[i]) !== i)
  )
    throw new Error(
      "La primera fila debe contener una sola columna Tipo y una sola columna Criterio.",
    );
  const rows = [];
  grid.slice(1).forEach((cells, i) => {
    if (!cells.some((v) => tidy(v))) return;
    if (rows.length >= MAX_ROWS)
      throw new Error(
        "El límite por archivo es de " +
          MAX_ROWS +
          " registros. Divida el lote.",
      );
    const [rawType, rawTerm] = indexes.map((j) => cells[j]);
    const type = ["ci","nit","documento","pasaporte","identificacion"].includes(plain(rawType)) ? "Identificación" : TYPE_NAMES.find((t) => plain(t) === plain(rawType));
    const term = tidy(rawTerm);
    let issue = !type
      ? "Tipo no admitido. Use Persona, Empresa, Wallet, Identificación u Otro."
      : "";
    if (typeof rawTerm !== "string" && rawTerm != null)
      issue =
        "Guarde el criterio como texto para conservar todos sus caracteres.";
    if (!term || term.length > MAX_TERM)
      issue = "El criterio debe tener entre 1 y " + MAX_TERM + " caracteres.";
    rows.push({
      id: "fila-" + (i + 2),
      row: i + 2,
      type: type || tidy(rawType).slice(0, 60),
      term: term.slice(0, MAX_TERM + 1),
      group: "Registros del lote",
      relation: "",
      issue,
    });
  });
  if (!rows.length)
    throw new Error(
      "El archivo solo contiene encabezados. Agregue al menos un registro.",
    );
  return rows;
}

export function newCompany() {
  return {
    name: "",
    document: "",
    ownership: "Sin información disponible",
    people: [],
    wallets: [],
    beneficialEnabled: true,
    controlReview: "pending",
  };
}
export function removePerson(form, id) {
  const gone = new Set([id]);
  let previous;
  do { previous=gone.size; form.people.forEach(p=>{if(gone.has(p.parent))gone.add(p.id);}); } while(previous!==gone.size);
  const resolved=beneficialPeople(form);
  return {
    ...form,
    people: form.people.filter((p) => !gone.has(p.id)).map(p=>gone.has(p.sameAs)?{...p,sameAs:"",name:resolved.find(x=>x.id===p.id).name,document:resolved.find(x=>x.id===p.id).document}:p),
    seniorId: gone.has(form.seniorId) ? "" : form.seniorId,
    wallets: form.wallets.map((w) =>
      gone.has(w.owner) ? { ...w, owner: "" } : w,
    ),
  };
}
export function companyRows(form) {
  const company = tidy(form.name);
  if (!company) throw new Error("Ingrese la razón social.");
  const paths = new Map([[ROOT, company]]);
  const rows = [
    {
      id: ROOT,
      type: "Empresa",
      term: company,
      group: "Entidad",
      relation: "Entidad consultada",
    },
  ];
  const docRow=(id,doc,group,subject)=>({id:id+"-doc",type:"Identificación",term:tidy(doc),group,relation:"Identificación de: "+subject});
  if (tidy(form.document)) rows.push(docRow(ROOT,form.document,"Entidad",company));
  for (const person of beneficialPeople(form)) {
    if (!tidy(person.name) && !tidy(person.document))
      throw new Error(
        "Complete el nombre o la identificación de cada participante, o retire la fila vacía.",
      );
    const parent = paths.get(person.parent);
    if (!parent)
      throw new Error("Revise la entidad a la que pertenece el participante.");
    const owner = person.role === "owner";
    const p = {
      id: person.id,
      type: person.kind === "juridica" ? "Empresa" : "Persona",
      term: tidy(person.name),
      group: owner ? "Socios y accionistas" : person.role === "controller" ? "Control efectivo" : "Alta gerencia",
      relation: (owner ? "Socio / accionista de: " : person.role === "controller" ? "Control de: " : "Gerencia de: ") + parent,
    };
    const fullPath=parent+" › "+(p.term||("ID "+tidy(person.document)));
    if (p.term) rows.push(p);
    if (tidy(person.document)) rows.push(docRow(p.id,person.document,p.group,fullPath));
    paths.set(p.id,fullPath);
  }
  for (const wallet of form.wallets) {
    if (!tidy(wallet.address))
      throw new Error(
        "Complete la dirección de cada wallet o retire la fila vacía.",
      );
    rows.push({
      id: wallet.id,
      type: "Wallet",
      term: tidy(wallet.address),
      group: "Wallets",
      relation: wallet.owner
        ? "Titular: " + paths.get(wallet.owner)
        : "Titular no identificado",
    });
  }
  if (rows.some((r) => r.term.length > MAX_TERM) || rows.length > MAX_ROWS)
    throw new Error(
      "Máximo " + MAX_ROWS + " registros de hasta " + MAX_TERM + " caracteres.",
    );
  return rows;
}
export function counts(rows) {
  return rows.reduce(
    (a, r) => {
      a.total++;
      a[r.status]++;
      a.hits += r.matches.length;
      return a;
    },
    { total: 0, hit: 0, clear: 0, incomplete: 0, hits: 0 },
  );
}
export const statusLabels = {
  hit: "Con coincidencias",
  clear: "Sin coincidencias",
  incomplete: "Revisión incompleta",
};
export function outcomeText(row) {
  const n = row.matches.length;
  if (row.status === "clear") return statusLabels.clear;
  if (row.status === "incomplete" && !n) return "Revisión incompleta · Sin resultado concluyente";
  return statusLabels[row.status] + " · " + n + (n === 1 ? " coincidencia" : " coincidencias") +
    (row.status === "incomplete" ? (n === 1 ? " parcial" : " parciales") : "");
}
export const fields = [
  ["nombre_completo", "Nombre o denominación"],
  ["codigo", "Lista"],
  ["relevancia", "Relevancia"],
  ["campo_coincidencia", "Campo coincidente"],
  ["alias", "Alias"],
  ["nro_documento", "Documento"],
  ["pais", "País"],
  ["entidad", "Entidad"],
  ["cargo", "Cargo"],
  ["pep_asociado", "PEP asociado"],
  ["justificacion", "Justificación"],
  ["justificacion_all", "Justificación relacionada"],
  ["detalle_all", "Detalle"],
  ["profesion", "Profesión"],
  ["fecha_reporte", "Fecha de reporte"],
  ["_fuente", "Fuente"],
];
export function compactMatch(item) {
  return Object.fromEntries(
    fields.filter(([k]) => tidy(item[k])).map(([k]) => [k, tidy(item[k])]),
  );
}
export async function screenRows(rows, lookup, onProgress, signal) {
  const output = [],
    cache = new Map();
  let budget = 0;
  for (const row of rows) {
    if (signal.aborted) throw new Error("Consulta cancelada.");
    let matches = [],
      warning = row.issue || "";
    if (!warning) {
      const mode=row.type==="Identificación"?"document":"name";
      const cacheKey=JSON.stringify([mode,row.term]);
      if (cache.has(cacheKey)) ({ matches, warning } = cache.get(cacheKey));
      else {
        try {
          const result = await lookup(
            row.term,
            Math.max(1, Math.min(1000, 5000 - budget)),
            signal, mode,
          );
          matches = result.matches.map(compactMatch);
          warning = result.warning || "";
        } catch (e) {
          if (signal.aborted) throw e;
          warning =
            "No se pudo consultar la fuente. Vuelva a revisar este registro.";
        }
        cache.set(cacheKey, { matches, warning });
      }
    }
    if (matches.length > 5000 - budget) {
      matches = matches.slice(0, 5000 - budget);
      warning = [warning, "Hay coincidencias sin mostrar por el límite del informe. Repita la fila en un lote más pequeño."].filter(Boolean).join(" ");
    }
    budget += matches.length;
    output.push({
      ...row,
      matches,
      warning,
      status: warning ? "incomplete" : matches.length ? "hit" : "clear",
    });
    onProgress(output.length);
  }
  return output;
}

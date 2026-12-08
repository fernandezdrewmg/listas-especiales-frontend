/* global BigInt */
// El cálculo de propiedad proporcional y la evaluación de control son independientes.
// Fracciones exactas: nunca redondear antes de comparar con el umbral.
export const DEFAULT_BF_CONFIG = Object.freeze({
  profile: "BO", threshold: "20", allowSeniorFallback: true,
  reference: "Bolivia · DS 4904, artículo 17",
});
export const DEFAULT_BF_RULE = Object.freeze({ id: null, configuration: DEFAULT_BF_CONFIG, created: null, author: "Regla inicial" });
const ROOT = "entidad";
const text = value => String(value ?? "").trim();
function units(value) {
  const s = text(value).replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,4})?$/.test(s)) return null;
  const [whole, part = ""] = s.split(".");
  return BigInt(whole) * 10000n + BigInt(part.padEnd(4, "0"));
}
export function validateBFConfig(config) {
  const n = units(config?.threshold);
  const max = config?.profile === "ORG" ? 1000000n : config?.profile === "BO" ? 200000n : 250000n;
  if (!["BO", "CUSTOM", "ORG"].includes(config?.profile) || n === null || n <= 0n || n > max)
    throw new Error("El porcentaje debe ser mayor que 0 y no superar el máximo de la regla (100 % para reglas de la organización).");
  if (typeof config.allowSeniorFallback !== "boolean" || text(config.reference).length < 5 || text(config.reference).length > 300)
    throw new Error("Indique el nombre de la regla (entre 5 y 300 caracteres).");
  return { profile: config.profile, threshold: text(config.threshold).replace(",", "."), allowSeniorFallback: config.allowSeniorFallback, reference: text(config.reference) };
}
const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
const fraction = (n, d = 1n) => { const g = gcd(n, d); return { n: n / g, d: d / g }; };
const add = (a, b) => fraction(a.n * b.d + b.n * a.d, a.d * b.d);
const multiply = (a, b) => fraction(a.n * b.n, a.d * b.d);
const zero = () => fraction(0n);
function percent(r) {
  const scaled = r.n * 100000000n / r.d;
  const rem = r.n * 100000000n % r.d;
  if (!scaled && rem) return "<0,000001 %";
  const s = (scaled / 1000000n).toString() + "." + (scaled % 1000000n).toString().padStart(6, "0");
  return (rem ? "≈" : "") + s.replace(/\.?0+$/, "").replace(".", ",") + " %";
}
export function resolveBFPerson(person, people) {
  const seen = new Set();
  let p = person;
  while (p.sameAs) {
    if (seen.has(p.id)) throw new Error("Hay una referencia circular entre personas.");
    seen.add(p.id);
    // eslint-disable-next-line no-loop-func -- Array.find evaluates synchronously.
    p = people.find(x => x.id === p.sameAs);
    if (!p || p.kind !== "natural") throw new Error("Revise la referencia a la misma persona.");
  }
  return { ...person, name: p.name, document: p.document, identityId: p.id };
}
export function beneficialPeople(form) {
  return form.people.map(p => p.kind === "natural" ? resolveBFPerson(p, form.people) : { ...p, identityId: p.id });
}
export function calculateBeneficial(form, rule = DEFAULT_BF_RULE) {
  const configuration = validateBFConfig(rule.configuration);
  const threshold = units(configuration.threshold);
  const people = beneficialPeople(form), owners = people.filter(p => p.role === "owner");
  const byId = new Map(people.map(p => [p.id, p]));
  if (byId.size !== people.length || byId.has(ROOT) || people.length > 500) throw new Error("La estructura contiene participantes duplicados o excede el límite.");
  const issues = new Set(), groups = new Map(), totals = new Map(), relationships = [];
  let propertyComplete = true;
  const issue = s => { issues.add(s); propertyComplete = false; };
  for (const p of owners) {
    if (p.parent !== ROOT && (byId.get(p.parent)?.kind !== "juridica" || byId.get(p.parent)?.role !== "owner"))
      throw new Error("Cada accionista debe pertenecer a la entidad o a un accionista jurídico.");
    const value = text(p.percentage) ? units(p.percentage) : null;
    if (text(p.percentage) && (value === null || value > 1000000n)) throw new Error("Los porcentajes deben estar entre 0 y 100, con hasta cuatro decimales.");
    groups.set(p.parent, [...(groups.get(p.parent) || []), { ...p, value }]);
  }
  for (const [parent, children] of groups) {
    const sum = children.reduce((n, p) => n + (p.value ?? 0n), 0n);
    if (sum > 1000000n) throw new Error("Las participaciones en " + (parent === ROOT ? form.name : byId.get(parent).name) + " superan el 100 %.");
  }
  const ensure = p => {
    if (!totals.has(p.identityId)) totals.set(p.identityId, { id: p.identityId, name: text(p.name) || "Identificación " + text(p.document), document: text(p.document), direct: zero(), indirect: zero(), paths: [], rowIds: [], unknown: false, controls: [] });
    return totals.get(p.identityId);
  };
  const visited = new Set();
  function walk(parent, factor, path, ancestry, depth = 0) {
    if (depth > 30) throw new Error("La estructura supera 30 niveles. Revise la cadena de propiedad.");
    const children = groups.get(parent) || [], parentName = parent === ROOT ? form.name : byId.get(parent).name;
    if (!children.length) { if (factor === null || factor.n > 0n) issue("Faltan accionistas de " + parentName + "."); return; }
    const sum = children.reduce((n, p) => n + (p.value ?? 0n), 0n);
    if ((factor === null || factor.n > 0n) && (sum < 1000000n || children.some(p => p.value === null))) issue("Composición incompleta de " + parentName + ".");
    for (const p of children) {
      if (ancestry.has(p.id)) throw new Error("Hay una cadena circular de accionistas.");
      visited.add(p.id);
      const next = p.value === null || factor === null ? (p.value === 0n ? zero() : null) : multiply(factor, fraction(p.value, 1000000n));
      const label = text(p.name) || text(p.document), route = [...path, { name: label, percentage: p.value === null ? "Sin dato" : percent(fraction(p.value, 1000000n)) }];
      const doc = text(p.document).toUpperCase();
      if (p.kind === "juridica" && doc && ancestry.has("doc:" + doc)) throw new Error("Una empresa reaparece en su propia cadena de propiedad. Se requiere revisar la participación circular.");
      relationships.push({ id:p.id, parent:p.parent, name:label, document:text(p.document), kind:p.kind, percentage:p.value === null ? "Sin dato" : percent(fraction(p.value,1000000n)), effective: next === null ? "Sin determinar" : percent(next), evidence:text(p.evidence), identityId:p.identityId });
      if (p.kind === "juridica") {
        walk(p.id, next, route, new Set([...ancestry, p.id, ...(doc ? ["doc:" + doc] : [])]), depth + 1);
      } else {
        const item = ensure(p);
        item.rowIds.push(p.id);
        item.paths.push({ route, effective: next === null ? "Sin determinar" : percent(next) });
        if (next === null) item.unknown = true;
        else item[p.parent === ROOT ? "direct" : "indirect"] = add(item[p.parent === ROOT ? "direct" : "indirect"], next);
      }
    }
  }
  const noShares = !owners.length && form.ownership === "No aplica";
  if (noShares) {
    if (text(form.ownershipReason).length < 10) issue("Falta justificar por qué no aplica la composición accionaria.");
  } else walk(ROOT, fraction(1n), [{ name: form.name, percentage: "100 %" }], new Set(text(form.document) ? ["doc:" + text(form.document).toUpperCase()] : []));
  if (visited.size !== owners.length) throw new Error("Hay accionistas desconectados o una cadena circular.");
  // Documentos iguales no bastan para asumir identidad: exigir vinculación explícita.
  const identities = new Map();
  for (const p of people.filter(x => x.kind === "natural")) {
    const doc = text(p.document).toUpperCase();
    if (doc && identities.has(doc) && identities.get(doc) !== p.identityId) issue("El documento " + doc + " aparece en personas separadas. Vincule las participaciones de la misma persona o revise el documento.");
    if (doc) identities.set(doc, p.identityId);
    if (p.role === "controller") {
      const item = ensure(p); item.rowIds.push(p.id);
      if (text(p.controlReason).length < 10 || !text(p.evidence)) issues.add("Falta motivo o respaldo del control de " + item.name + ".");
      item.controls.push({ reason:text(p.controlReason), evidence:text(p.evidence) });
    }
  }
  const controllers = people.filter(p => p.role === "controller");
  if (form.controlReview !== "none" && form.controlReview !== "identified") issues.add("La revisión de control por otros medios está pendiente.");
  if (form.controlReview === "none" && controllers.length) throw new Error("Hay personas con control registradas. Cambie el resultado de la revisión de control.");
  if (form.controlReview === "identified" && !controllers.length) issues.add("Agregue la persona que ejerce el control efectivo.");
  if (form.controlReview === "none" && text(form.controlReviewNote).length < 10) issues.add("Documente la revisión que no identificó control por otros medios.");
  const persons = [...totals.values()].map(p => {
    const total = add(p.direct, p.indirect);
    const ownership = total.n * 1000000n >= threshold * total.d;
    return { ...p, direct:percent(p.direct), indirect:percent(p.indirect), total:percent(total), ownership, basis:[...(ownership ? ["Participación"] : []), ...(p.controls.length ? ["Control por otros medios"] : [])] };
  });
  if (!persons.some(p => p.basis.length)) {
    const senior = people.find(p => p.id === form.seniorId && p.role === "manager" && p.kind === "natural");
    if (configuration.allowSeniorFallback && propertyComplete && !issues.size && form.controlReview === "none" && senior && text(form.diligenceNote).length >= 10 && text(senior.evidence)) {
      const existing = persons.find(p => p.id === senior.identityId);
      const p = existing || { id:senior.identityId, name:senior.name, document:text(senior.document), direct:"0 %", indirect:"0 %", total:"0 %", paths:[], rowIds:[], controls:[], ownership:false };
      if (!existing) persons.push(p);
      p.basis = ["Mayor rango gerencial · criterio subsidiario"];
      p.rowIds = [...new Set([...p.rowIds, senior.id])];
    } else issues.add(propertyComplete ? "No se determinó un beneficiario por propiedad o control. Complete y documente la evaluación del criterio subsidiario." : "La estructura incompleta impide cerrar la determinación del beneficiario final.");
  }
  const candidates = persons.filter(p => p.basis.length);
  return {
    version:1, rule:JSON.parse(JSON.stringify({ ...rule, configuration })), status:issues.size ? "incomplete" : "calculated",
    statusLabel:issues.size ? "Análisis incompleto" : "Determinación según información declarada",
    notice:"El cálculo utiliza los datos declarados y no acredita por sí solo la identidad ni la verificación documental del beneficiario final.",
    issues:[...issues], candidates, persons, relationships,
    declaration:JSON.parse(JSON.stringify(form)),
    ownershipReason:text(form.ownershipReason), controlReview:form.controlReview || "pending", controlReviewNote:text(form.controlReviewNote), diligenceNote:text(form.diligenceNote),
  };
}

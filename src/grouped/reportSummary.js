const UNKNOWN_LIST = "Lista sin identificar";
const UNKNOWN_FIELD = "Campo sin registrar";

function add(map, key, amount = 1) {
  map.set(key, (map.get(key) || 0) + amount);
}

export function platformLabel(origin, fileOrigin) {
  const recorded = String(origin || "").trim() || String(fileOrigin || "").trim();
  const key = recorded.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  // El cliente web histórico omitía origen. El de escritorio enviaba ESCRITORIO.
  if (["", "WEB", "APLICACION WEB"].includes(key)) return "Web";
  if (["ESCRITORIO", "DESKTOP", "APLICACION ESCRITORIO", "APLICACION DE ESCRITORIO"].includes(key)) return "Escritorio";
  return recorded;
}

function matchField(match) {
  const field = String(match.campo_coincidencia || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (field.includes("identifica") || field.includes("documento")) return "Identificación";
  if (field.includes("ambos") || (field.includes("nombre") && field.includes("alias"))) return "Nombre y alias";
  if (field.includes("nombre")) return "Nombre";
  if (field.includes("alias")) return "Alias";
  if (field.includes("wallet") || field.includes("billetera")) return "Wallet";
  return UNKNOWN_FIELD;
}

// Cada coincidencia aporta una unidad en las dos dimensiones. Se excluyen los términos consultados.
export function matchBreakdown(matches) {
  const lists = new Map();
  const fields = new Map();
  for (const match of matches) {
    const code = String(match.codigo || "").trim().toUpperCase() || UNKNOWN_LIST;
    add(lists, code);
    add(fields, matchField(match));
  }
  return { listas:Object.fromEntries(lists), campos:Object.fromEntries(fields) };
}

export function countsForFile(rows) {
  return matchBreakdown(rows.flatMap(row => row.matches || []));
}

function incrementGroup(groups, name, hits) {
  const group = groups.get(name) || { name, queries: 0, positive: 0, hits: 0 };
  group.queries++;
  if (hits > 0) group.positive++;
  group.hits += hits;
  groups.set(name, group);
}

function sorted(groups) {
  return Array.from(groups.values()).sort((a, b) =>
    b.queries - a.queries || b.hits - a.hits || a.name.localeCompare(b.name, "es")
  );
}

function distribution(counts, total) {
  const entries = Object.entries(counts || {});
  if (!entries.every(([, value]) => Number.isSafeInteger(value) && value > 0)) return null;
  return entries.reduce((sum, [, value]) => sum + value, 0) === total ? entries : null;
}

export function summarizeReport(rows) {
  const platforms = new Map(["Web", "Escritorio"].map(name => [name, { name, queries:0, positive:0, hits:0 }]));
  const users = new Map();
  const lists = new Map();
  const fields = new Map();
  let positive = 0;
  let hits = 0;
  let unattributed = 0;
  for (const row of rows) {
    const count = Math.max(0, Number(row.cantidad_resultados) || 0);
    incrementGroup(platforms, platformLabel(row.origen, row.expediente?.origen), count);
    incrementGroup(users, String(row.usuario_email || "").trim().toLowerCase() || "Usuario sin registrar", count);
    hits += count;
    if (!count) continue;
    positive++;

    const breakdown = row.expediente?.conteo || row.conteo_coincidencias;
    const source = String(row.fuente || "").trim();
    const grouped = Boolean(row.expediente) || source.toLowerCase() === "consulta agrupada";
    let byField = distribution(breakdown?.campos, count);
    if (!byField) {
      // Las consultas individuales previas al desglose buscaban por nombre.
      // La identificación individual siempre se guardó como expediente.
      let fallback = UNKNOWN_FIELD;
      if (!grouped && breakdown == null) fallback = "Nombre";
      if (row.expediente?.variante === "identificacion_individual") fallback = "Identificación";
      byField = [[fallback, count]];
    }
    for (const [field, number] of byField) incrementGroup(fields, field, number);
    let entries = distribution(breakdown?.listas, count);
    if (!entries) {
      // Los registros individuales antiguos solo enumeraban los códigos distintos.
      const codes = grouped
        ? [] : [...new Set(source.split(",").map(code => code.trim().toUpperCase()).filter(Boolean))];
      entries = codes.length <= count ? codes.map(code => [code, 1]) : [];
    }
    let attributed = 0;
    for (const [code, number] of entries) {
      incrementGroup(lists, code, number);
      attributed += number;
    }
    unattributed += count - attributed;
  }
  return { queries: rows.length, positive, hits, platforms: sorted(platforms), users: sorted(users), lists: sorted(lists), fields:sorted(fields), unattributed };
}

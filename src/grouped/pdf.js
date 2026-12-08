import { counts, fields, outcomeText } from "./model";
import { summarizeFindings } from "./findings";
const forest = "#214F46";
const wrap = (x) => String(x ?? "");
const heading = (s) => ({
  text: s,
  fontSize: 13,
  bold: true,
  color: forest,
  margin: [0, 12, 0, 5],
});
function table(widths, headers, rows) {
  return {
    fontSize: 8,
    table: {
      headerRows: 1,
      widths,
      body: [
        headers.map((h) => ({ text: h, bold: true, color: "#FFFFFF" })),
        ...rows.map((r) => r.map(wrap)),
      ],
    },
    layout: {
      hLineWidth: () => 0.35,
      vLineWidth: () => 0,
      hLineColor: () => "#CFD7D4",
      paddingLeft: () => 5,
      paddingRight: () => 5,
      paddingTop: () => 3,
      paddingBottom: () => 3,
      fillColor: (r) =>
        r === 0 ? forest : r % 2 === 0 ? "#F0F3F2" : "#FFFFFF",
    },
  };
}
async function getLogo(url) {
  const img = new Image();
  if (/^https?:/i.test(url)) img.crossOrigin = "anonymous";
  await new Promise((resolve, reject) => {
    const t = setTimeout(
      () => reject(new Error("Tiempo de espera del logo agotado.")),
      9000,
    );
    img.onload = () => {
      clearTimeout(t);
      resolve();
    };
    img.onerror = () => {
      clearTimeout(t);
      reject(new Error("Logo no disponible."));
    };
    img.src = url;
  });
  const scale = Math.min(
    1,
    360 / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}
export function documentFor(r, logo) {
  const n = {...counts(r.rows),hit:r.rows.filter(x=>x.matches.length>0).length},
    content = [];
  content.push({
    columns: [
      ...(logo ? [{ image: logo, fit: [74, 44], width: 84 }] : []),
      {
        stack: [
          {
            text: "LISTAS ESPECIALES",
            color: forest,
            bold: true,
            fontSize: 9,
            characterSpacing: 1.2,
          },
          { text: wrap(r.client), bold: true, fontSize: 16 },
        ],
      },
    ],
  });
  content.push(
    {
      text:
        r.mode === "juridica"
          ? "Consulta integral de cliente jurídico"
          : r.variant==="identificacion_individual" ? "Consulta individual por identificación" : r.variant==="nombre_individual" ? "Consulta individual por nombre o wallet" : "Informe de consultas por lote",
      fontSize: 20,
      bold: true,
      margin: [0, 14, 0, 3],
    },
    { text: wrap(r.title), fontSize: 12 },
    {
      text:
        "Consultado por " +
        r.email +
        "  |  " +
        new Date(r.date).toLocaleString("es-BO", {
          timeZone: "America/La_Paz",
        }) +
        " (Bolivia)",
      margin: [0, 5, 0, 1],
    },
    {
      text:
        "Origen: " +
        (r.origin === "WEB" ? "Web" : "Escritorio") +
        "  |  Referencia: " +
        r.id,
      fontSize: 8,
      color: "#475B54",
    },
    heading("Resumen de la consulta"),
    table(
      ["*", "*", "*", "*"],
      ["Registros", "Con coincidencias", "Sin coincidencias", "Incompletos"],
      [[n.total, n.hit, n.clear, n.incomplete]],
    ),
    {
      text:
        "Coincidencias detalladas: " +
        n.hits +
        ". Los registros incompletos pueden contener coincidencias parciales.",
      margin: [0, 5, 0, 0],
    },
  );
  const findings=summarizeFindings(r);
  content.push(heading("Resumen de hallazgos"),{text:findings.text},
    table(["*",60,85],["Grupo","Criterios","Con coincidencias"],findings.groups.map(g=>[g.name,g.total,g.positive])));
  const references=findings.records.filter(x=>x.hits||x.warning);
  if(references.length) content.push(table([35,"*","*","*"],["Registro","Criterio / grupo","Listas / campos","Revisión"],references.map(x=>[x.index+1,[x.term,x.group,x.relation].filter(Boolean).join(" · "),x.hits?`${x.hits} coincidencia(s) · ${x.lists.join(", ")} · ${x.fields.join(", ")}`:"Sin resultado concluyente",x.warning||"Corroborar identidad y registro de origen."])));
  if(findings.beneficial)content.push({text:findings.beneficial,margin:[0,4,0,4]});
  if(findings.issues.length)content.push({ul:findings.issues});
  content.push({text:findings.notice,fontSize:8,margin:[0,5,0,5]},heading("Conclusión del analista (opcional)"));
  if(r.conclusion)content.push({text:r.conclusion.texto},{text:r.conclusion.autor_email+" · "+new Date(r.conclusion.creado).toLocaleString("es-BO",{timeZone:"America/La_Paz"})+" (Bolivia)",fontSize:8,margin:[0,4,0,5]});
  else content.push({text:"Sin conclusión incorporada a este PDF.",fontSize:9});
  if (r.mode === "juridica")
    content.push({
      text: "Composición accionaria: " + r.ownership,
      margin: [0, 4, 0, 0],
    });
  if (r.beneficial) {
    const b=r.beneficial;
    content.push(heading("Beneficiario final"),{text:b.statusLabel,bold:true},
      {text:b.rule.configuration.reference+" · Umbral inclusivo ≥ "+b.rule.configuration.threshold+" %",margin:[0,3,0,3]},
      {text:"Regla: "+(b.rule.id||"Inicial · Bolivia 20 %")+" · Autor: "+b.rule.author+(b.rule.created?" · "+new Date(b.rule.created).toLocaleString("es-BO",{timeZone:"America/La_Paz"}):""),fontSize:8},
      {text:b.notice,fontSize:8,margin:[0,4,0,5]});
    if(b.issues.length)content.push({ul:b.issues,color:"#76450C",fontSize:9,margin:[0,3,0,6]});
    if(b.candidates.length)content.push(table(["*",45,45,65,"*"],["Persona / identificación","Directa","Indirecta","Total conocido","Criterio"],b.candidates.map(p=>[p.name+"\n"+(p.document||"Documento no declarado"),p.direct,p.indirect,p.total+(p.unknown?" + sin determinar":""),p.basis.join(" · ")])));
    content.push(heading("Detalle del cálculo de propiedad y control"));
    for(const p of b.persons) {
      content.push({text:p.name+" · Total conocido: "+p.total,bold:true,fontSize:9,margin:[0,6,0,2]});
      for(const path of p.paths)content.push({text:path.route.map(x=>x.name+" ("+x.percentage+")").join(" → ")+" = "+path.effective,fontSize:8,margin:[0,2,0,2]});
      for(const c of p.controls)content.push({text:"Control: "+c.reason+" · Respaldo: "+(c.evidence||"Pendiente"),fontSize:8});
    }
    if(b.relationships.length)content.push(table(["*","*",55,"*"],["Participante","Participa en","Porcentaje","Respaldo"],b.relationships.map(p=>[p.name,p.parent==="entidad"?r.title:b.relationships.find(x=>x.id===p.parent)?.name||"Sin determinar",p.percentage,p.evidence||"No declarado"])));
    for(const [label,value] of [["Composición accionaria",b.ownershipReason],["Revisión de control",b.controlReviewNote],["Evaluación subsidiaria",b.diligenceNote]])if(value)content.push({text:label+": "+value,fontSize:8,margin:[0,3,0,3]});
  }
  content.push(heading("Cobertura de listas"), {
    text: "Fuentes: " + (r.source || "Base central"),
    margin: [0, 0, 0, 4],
  });
  if (r.coverageNote) content.push({text:r.coverageNote,color:'#76450C',margin:[0,2,0,4]});
  if (r.coverage?.length) {
    const hits = new Map();
    r.rows.forEach((row) =>
      row.matches.forEach((m) =>
        hits.set(m.codigo, (hits.get(m.codigo) || 0) + 1),
      ),
    );
    content.push(
      table(
        ["*", "auto", "auto"],
        ["Código / lista", "Registros en la base", "Coincidencias"],
        r.coverage.map((c) => [c.codigo, c.count, hits.get(c.codigo) || 0]),
      ),
    );
  } else
    content.push({
      text: "La cobertura no estuvo disponible al ejecutar la consulta.",
    });
  content.push({
    text:
      "Actualización de la base: " +
      (r.lastUpdate || "No disponible") +
      ". La cobertura indica las fuentes disponibles; las incidencias se detallan por registro.",
    fontSize: 8,
    margin: [0, 4, 0, 6],
  });
  for (const group of [...new Set(r.rows.map((x) => x.group))]) {
    let firstRecord = true;
    for (const row of r.rows.filter((x) => x.group === group)) {
      content.push({
        stack: [
          ...(firstRecord ? [heading(group)] : []),
          {
            text: wrap(
              "Registro " + (r.rows.indexOf(row)+1) + " · " + (row.row ? "Fila " + row.row + " · " : "") +
                row.type +
                " · " +
                (row.term || "(sin criterio)"),
            ),
            bold: true,
            fontSize: 10,
            color: forest,
          },
          ...(row.relation ? [{ text: wrap(row.relation), fontSize: 8 }] : []),
          {
            text: outcomeText(row),
            bold: true,
          },
          ...(row.warning
            ? [{ text: wrap(row.warning), color: "#76450C" }]
            : []),
        ],
        unbreakable: true,
        margin: [0, 7, 0, 3],
      });
      firstRecord = false;
      row.matches.forEach((m, index) => {
        content.push({
          text: wrap(
            index +
              1 +
              ". " +
              (m.nombre_completo || "Registro sin denominación") +
              " · " +
              (m.codigo || "Sin código"),
          ),
          bold: true,
          margin: [6, 3, 0, 1],
        });
        const detail = fields
          .filter(([k]) => k !== "nombre_completo" && k !== "codigo" && m[k])
          .map(([k, h]) => h + ": " + wrap(m[k]))
          .join("    |    ");
        if (detail)
          content.push({ text: detail, margin: [6, 0, 0, 2], fontSize: 8 });
      });
    }
  }
  return {
    pageSize: "A4",
    pageMargins: [36, 36, 36, 40],
    defaultStyle: {
      font: "Roboto",
      fontSize: 9,

      color: "#233C34",
    },
    info: { title: r.title, author: r.client },
    content,
    footer: (page, total) => ({
      text: "Listas Especiales    ·    " + page + " / " + total,
      alignment: "right",
      color: "#52655E",
      fontSize: 8,
      margin: [32, 12, 36, 0],
    }),
  };
}
export async function downloadReport(r, logoUrl) {
  const [engine, fonts] = await Promise.all([
    import("pdfmake/build/pdfmake.min.js"),
    import("pdfmake/build/vfs_fonts.js"),
  ]);
  const pdf = engine.default || engine;
  pdf.addVirtualFileSystem(fonts.default || fonts);
  let logo;
  try {
    logo = await getLogo(logoUrl || new URL("logo.svg", document.baseURI).href);
  } catch {
    if (logoUrl)
      throw new Error(
        "No se pudo cargar el logo de su entidad. Compruebe la conexión y vuelva a descargar el PDF.",
      );
  }
  const blob = await pdf.createPdf(documentFor(r, logo)).getBlob();
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download =
    (r.mode === "juridica" ? "Consulta jurídica - " : r.variant==="identificacion_individual" ? "Identificación - " : r.variant==="nombre_individual" ? "Consulta - " : "Lote - ") +
    r.title.replace(/[^\p{L}\p{N} ._-]/gu, "_").slice(0, 70) +
    " - " +
    r.id.slice(0, 8) +
    ".pdf";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

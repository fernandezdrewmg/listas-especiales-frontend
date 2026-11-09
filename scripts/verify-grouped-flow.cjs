const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
exports.run = async function ({ page, output, desktop }) {
  const history = [],
    calls = [],
    posts = [],
    requests = [];
  let rejectOnce = true;
  const reply = (route, data, status = 200, headers = {}) =>
    route.fulfill({
      status,
      contentType: "application/json",
      headers,
      body: JSON.stringify(data),
    });
  await page.route("**/rpc/buscar_nombres*", async (route) => {
    const t = route.request().postDataJSON().termino_busqueda;
    calls.push(t);
    if (t === "Fuente fallida")
      return reply(route, { message: "unavailable" }, 503);
    const matches = /Holding|0xAb|Ana/.test(t)
      ? [
          {
            nombre_completo: t,
            codigo: "ONU",
            pais: "Bolivia",
            campo_coincidencia: "Alias",
            alias: t,
          },
        ]
      : [];
    return reply(route, matches, 200, {
      "Content-Range": matches.length ? "0-0/1" : "*/0",
      "Access-Control-Expose-Headers": "Content-Range",
    });
  });
  const docCalls=[];
  await page.route("**/rest/v1/data?*",route=>{
    const u=new URL(route.request().url()), value=u.searchParams.get("NroDocumento");
    docCalls.push(value); const matches=["eq.00017","ilike.AB-001"].includes(value)?[{nombre_completo:"Nombre localizado por documento",nro_documento:value.split(".")[1],codigo:"IDTEST"}]:[];
    return reply(route,matches,200,{"Content-Range":matches.length?"0-0/1":"*/0","Access-Control-Expose-Headers":"Content-Range"});
  });
  await page.route("**/rest/v1/listas_expedientes*", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      requests.push(body.id);
      if (rejectOnce) {
        rejectOnce = false;
        return reply(route, { message: "connection" }, 400);
      }
      posts.push(body);
      const r = body.informe;
      history.push({
        usuario_email: r.email,
        criterio: "Consulta agrupada",
        expediente: { id: r.id, titulo: r.title, resumen: r.criteriosReporte },
        cantidad_resultados: r.rows.reduce((a, i) => a + i.matches.length, 0),
        fecha: r.date,
        fuente: "Consulta agrupada",
        origen: r.origin,
      });
      return reply(route, null, 201);
    }
    return reply(route, {
      informe: posts.find(
        (x) =>
          x.id ===
          new URL(route.request().url()).searchParams.get("id").slice(3),
      ).informe,
    });
  });
  await page.route("**/rest/v1/busquedas*", (route) => reply(route, history));
  if (desktop)
    await page.evaluate(() => {
      window.__localCsv = "NombreCompleto|Codigo\nAna de prueba|LOCAL";
    });
  await page
    .getByRole("button", { name: "Búsqueda por lotes", exact: true })
    .click();
  const template = page.waitForEvent("download");
  await page.getByRole("link", { name: /Descargar plantilla/ }).click();
  const templatePath = path.join(output, "plantilla-comprobada.xlsx");
  await (await template).saveAs(templatePath);
  const { readSheet } = require("read-excel-file/node");
  assert.deepEqual((await readSheet(templatePath))[0], ["Tipo", "Criterio"]);
  assert.equal(
    (await readSheet(templatePath, 2))[0][1],
    "Guía de carga por lotes",
  );
  const { strToU8, strFromU8, unzipSync, zipSync } = require("fflate");
  const x = unzipSync(fs.readFileSync(templatePath));
  let xml = strFromU8(x["xl/worksheets/sheet1.xml"]);
  const data = [
    ["Tipo", "Criterio"],
    ["Persona", "Ana de prueba"],
    [],
    ["Wallet", "0xAb0000111122223333"],
    ["Wallet", "0xAb0000111122223333"],
    ["Empresa", "Empresa sin hallazgos"],
    ["Inválido", "Entrada no procesable"],
    ["Otro", "Fuente fallida"],
  ];
  const sheet = data
    .map(
      (row, i) =>
        '<row r="' +
        (i + 1) +
        '">' +
        row
          .map(
            (v, j) =>
              '<c r="' +
              "AB"[j] +
              (i + 1) +
              '" t="inlineStr"><is><t>' +
              v +
              "</t></is></c>",
          )
          .join("") +
        "</row>",
    )
    .join("");
  const element = /<(?:x:)?sheetData>[\s\S]*?<\/(?:x:)?sheetData>/;
  assert.ok(element.test(xml), "La plantilla debe tener una hoja de datos");
  xml = xml.replace(
    element,
    '<sheetData xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      sheet +
      "</sheetData>",
  );
  x["xl/worksheets/sheet1.xml"] = strToU8(xml);
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "Lote demostración.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(zipSync(x)),
    });
  await page
    .getByRole("button", { name: "Consultar lote", exact: true })
    .click();
  await page.getByRole("button", { name: "Reintentar guardado" }).click();
  await page.getByText("Expediente guardado en el historial.").waitFor();
  assert.deepEqual(requests, [requests[0], requests[0]]);
  const batch = posts[0].informe;
  assert.equal(batch.rows.length, 6);
  assert.deepEqual(
    batch.rows.map((x) => x.row),
    [2, 4, 5, 6, 7, 8],
  );
  assert.deepEqual(
    batch.rows.map((x) => x.status),
    ["hit", "hit", "hit", "clear", "incomplete", "incomplete"],
  );
  assert.equal(calls.filter((x) => x === "0xAb0000111122223333").length, 1);
  if (desktop) assert(batch.rows[0].matches.some((x) => x.codigo === "LOCAL"));
  if (desktop) assert.equal(batch.coverage.find((x)=>x.codigo==="LOCAL")?.count,1);
  async function pdf(name) {
    const d = page.waitForEvent("download", { timeout: 45000 });
    await page
      .getByRole("button", { name: "Descargar PDF", exact: true })
      .click();
    const f = path.join(output, name + ".pdf");
    await (await d).saveAs(f);
    assert.equal(fs.readFileSync(f).subarray(0, 4).toString(), "%PDF");
  }
  await pdf("lote");
  await page
    .getByRole("button", { name: "Cliente jurídico", exact: true })
    .click();
  await page
    .getByLabel(/Razón social.*obligatoria/)
    .fill("Entidad de prueba S.A.");
  await page
    .getByRole("button", { name: "+ Agregar socio o accionista", exact: true })
    .click();
  await page.getByLabel("Tipo de accionista").selectOption("juridica");
  await page.getByLabel("Razón social del accionista").fill("Holding Prueba");
  await page
    .getByRole("button", { name: "+ Agregar accionista de Holding Prueba" })
    .click();
  await page.getByLabel("Nombre del accionista").fill("Ana de prueba");
  await page.getByRole("button", { name: "+ Agregar gerente" }).click();
  await page.getByLabel("Nombre del gerente").fill("Gerente de ejemplo");
  await page.getByLabel("Identificación del gerente").fill("00017");
  await page.getByRole("button", { name: "+ Agregar wallet" }).click();
  await page.getByLabel("Dirección de wallet").fill("0xAb0000111122223333");
  await page
    .getByLabel("Titular", { exact: true })
    .selectOption({ label: "Ana de prueba" });
  await page
    .getByRole("button", { name: "Consultar entidad", exact: true })
    .click();
  await page.getByText("Expediente guardado en el historial.").waitFor();
  assert.equal(posts.length, 2);
  const r = posts[1].informe;
  assert.equal(r.rows.length, 6);
  assert(r.rows.some(x=>x.term==="00017" && x.matches.some(m=>m.campo_coincidencia==="Identificación exacta")));
  assert.match(r.rows[2].relation, /Entidad de prueba.*Holding Prueba/);
  assert.match(r.rows[5].relation, /Holding Prueba.*Ana de prueba/);
  await pdf("juridica");
  await page.screenshot({
    path: path.join(output, "juridica.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Reportes", exact: true }).click();
  await page
    .getByRole("button", { name: "Generar reporte", exact: true })
    .click();
  await page.getByRole("button",{name:"Ver expediente"}).first().waitFor(); const filter=page.getByLabel("Nombre o identificación en el reporte");await filter.fill("00017");
  assert.equal(await page.getByRole("button",{name:"Ver expediente"}).count(),1);
  await page.locator(".le-report-criteria").getByText(/Gerente de ejemplo/).first().waitFor();
  await filter.fill("Ana de prueba");
  await page
    .getByRole("row")
    .filter({ hasText: "Entidad de prueba S.A." })
    .getByRole("button", { name: "Ver expediente" })
    .click();
  await page
    .getByRole("button", { name: "Descargar PDF", exact: true })
    .waitFor();
  assert.equal(posts.length, 2);
  await page
    .getByRole("button", { name: "Cliente jurídico", exact: true })
    .click();
  await page
    .getByLabel(/Razón social.*obligatoria/)
    .fill("Ministerio de prueba");
  await page.getByLabel("Composición accionaria").selectOption("No aplica");
  await page
    .getByRole("button", { name: "Consultar entidad", exact: true })
    .click();
  await page.getByText("Expediente guardado en el historial.").waitFor();
  assert.equal(posts[2].informe.rows.length, 1);
  assert.equal(posts[2].informe.ownership, "No aplica");
  await page.getByRole("button",{name:"Búsqueda por lotes",exact:true}).click();
  if(desktop) await page.evaluate(()=>{window.__localCsv="NoEsNombre|Otro\nvalor|dato";});
  await page.locator("input[type=file]").setInputFiles({name:"Lote.csv",mimeType:"text/csv",
    buffer:Buffer.from('\uFEFFTipo;Criterio\r\nEmpresa;"Sociedad; de prueba"\r\n\r\nPersona;Ana de prueba\r\n',"utf8")});
  await page.getByRole("button",{name:"Consultar lote",exact:true}).click();
  await page.getByText("Expediente guardado en el historial.").waitFor();
  assert.deepEqual(posts[3].informe.rows.map(x=>x.row),[2,4]);
  assert.equal(posts[3].informe.rows[0].term,"Sociedad; de prueba");
  assert.equal(posts[3].informe.rows[0].status,desktop?"incomplete":"clear");
  await page.getByRole("button",{name:"Consultas",exact:true}).click();
  await page.getByLabel("Buscar por").selectOption("document");
  if(desktop)await page.evaluate(()=>{window.__localCsv="NombreCompleto|Codigo|NroDocumento\nDocumento local|LOCAL|AB-001";});
  await page.getByLabel("Identificación completa",{exact:true}).fill("AB-001");
  await page.getByRole("button",{name:"Consultar identificación"}).click();
  await page.getByText("Expediente guardado en el historial.").waitFor();
  const one=posts[4].informe;assert.equal(one.variant,"identificacion_individual");assert.equal(one.rows[0].term,"AB-001");
  assert.equal(one.rows[0].matches.length,desktop?2:1);assert(docCalls.includes("ilike.AB-001"));
  await pdf("identificacion");
  console.log(
    "OK: plantilla XLSX, filas originales, duplicados, acceso a fuente fallida, PDF de lote y jurídica, anidación, wallets, historial único y reintento; plataforma=" +
      r.origin,
  );
};

const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const moduleDir = process.env.PATH.split(path.delimiter)
  .map((p) => path.resolve(p, "..", "@electric-sql", "pglite"))
  .find((p) => fs.existsSync(path.join(p, "package.json")));
const { PGlite } = require(moduleDir || "@electric-sql/pglite");
(async () => {
  const db = new PGlite();
  await db.exec(
    "create role anon;create role authenticated;create schema auth;grant usage on schema auth to anon,authenticated;create function auth.uid() returns uuid language sql stable as $$select current_setting('qa.id',true)::uuid$$;create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email',current_setting('qa.email',true))$$;create table usuarios(email text,cliente text,estado text,\"Reporte\" text);create table busquedas(usuario_email text,criterio text,cantidad_resultados int,fuente text,origen text,fecha timestamptz);grant select,insert on busquedas to authenticated;",
  );
  const ddl = fs.readFileSync(
    path.join(__dirname, "../supabase/consultas-agrupadas.sql"),
    "utf8",
  );
  await db.exec(ddl);
  await db.exec(ddl);
  await db.exec(
    "insert into usuarios values('a@test.invalid','A','alta','no'),('b@test.invalid','A','alta','sí'),('c@test.invalid','B','alta','sí'),('d@test.invalid','A','baja','sí'),('e@test.invalid','A','alta','no'),('f@test.invalid','A','alta','sí'),('f@test.invalid','A','alta','sí');",
  );
  const uid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
  async function login(n, email) {
    await db.exec("reset role;set role authenticated");
    await db.query(
      "select set_config('qa.id',$1,false),set_config('qa.email',$2,false)",
      [uid(n), email + "@test.invalid"],
    );
  }
  const id = uid(91),
    payload = {
      version: 1,
      rows: [
        { term: "Socio de prueba", group:"Socios y accionistas", type:"Persona", status: "hit", matches: [{}] },
        { term: "00017", group:"Alta gerencia", type:"Identificación", status: "clear", matches: [] },
      ],
      criteriosReporte:[{term:"Socio de prueba",group:"Socios y accionistas"},{term:"00017",group:"Alta gerencia"}],
    };
  const insert = (id, p = payload) =>
    db.query(
      "insert into listas_expedientes(id,modo,titulo,origen,informe) values($1,'juridica','Entidad prueba','WEB',$2)",
      [id, JSON.stringify(p)],
    );
  const visible = async () =>
    (await db.query("select * from listas_expedientes")).rows;
  await login(1, "a");
  await insert(id);
  assert.equal((await visible())[0].informe.email, "a@test.invalid");
  assert.deepEqual((await visible())[0].informe.criteriosReporte,payload.criteriosReporte);
  assert.deepEqual((await visible())[0].informe.rows,payload.rows);
  assert.equal((await db.query("select criterio from busquedas")).rows[0].criterio,"Consulta jurídica");
  await assert.rejects(() => insert(id));
  assert.equal(
    (await db.query("select cantidad_resultados from busquedas")).rows.length,
    1,
  );
  assert.equal(
    (await db.query("select cantidad_resultados from busquedas")).rows[0]
      .cantidad_resultados,
    1,
  );
  await assert.rejects(() => insert(uid(92), { version: 1, rows: [] }));
  await assert.rejects(() =>
    db.exec("update listas_expedientes set titulo='x'"),
  );
  for (const [n, user, want] of [
    [2, "b", 1],
    [3, "c", 0],
    [4, "d", 0],
    [5, "e", 0],
    [6, "f", 0],
  ]) {
    await login(n, user);
    assert.equal((await visible()).length, want);
  }
  await assert.rejects(() => insert(uid(95)));
  await login(4, "d");
  await assert.rejects(() => insert(uid(94)));
  await db.exec("reset role;set role anon");
  await assert.rejects(() => visible());
  await db.close();
  console.log(
    "SQL OK: guardado atómico, conteo, sin duplicados, aislamiento por entidad, autor/Reporte, baja, duplicado y anónimo.",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

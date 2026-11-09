import { countsForFile, summarizeReport } from "./reportSummary";
import { readReportPages } from "./reportPages";
import { registerIndividualSearch } from "./searchAudit";
import { supabase } from "../supabaseClient";
jest.mock("../supabaseClient", () => ({ supabase: { from: jest.fn() } }));

test("un expediente con participantes cuenta una sola vez por lista, usuario y plataforma", () => {
  const conteo = countsForFile([{ matches: [{ codigo:"PEP",campo_coincidencia:"ambos" }, { codigo:"ONU",campo_coincidencia:"Identificación exacta" }] }, { matches:[{ codigo:"pep",campo_coincidencia:"NombreCompleto y Alias" }] }]);
  const rows = [
    { usuario_email:"A@example.org", origen:"ESCRITORIO", cantidad_resultados:3, expediente:{ conteo } },
    { usuario_email:"a@example.org", origen:"WEB", cantidad_resultados:"2", conteo_coincidencias:{ listas:{PEP:2}, campos:{Alias:2} } },
    { usuario_email:"b@example.org", origen:"WEB", cantidad_resultados:0 },
    { usuario_email:"b@example.org", cantidad_resultados:4, fuente:"ONU, PEP, PEP" },
  ];
  const report = summarizeReport(rows);
  expect(report).toMatchObject({ queries:4, positive:3, hits:9, unattributed:2 });
  expect(report.lists).toEqual([
    { name:"PEP",queries:3,positive:3,hits:5 }, { name:"ONU",queries:2,positive:2,hits:2 }
  ]);
  expect(report.users[0]).toMatchObject({ name:"a@example.org",queries:2,hits:5 });
  expect(report.fields).toContainEqual({name:"Nombre y alias",queries:1,positive:1,hits:2});
  expect(report.fields).toContainEqual({name:"Identificación",queries:1,positive:1,hits:1});
  expect(report.fields).toContainEqual({name:"Campo sin registrar",queries:1,positive:1,hits:4});
  expect(report.platforms).toContainEqual({ name:"Plataforma sin registrar", queries:1,positive:1,hits:4 });
  expect(summarizeReport([{cantidad_resultados:3,fuente:"Consulta agrupada"}]).unattributed).toBe(3);
});

test("recorre todas las páginas aunque el servidor limite cada respuesta y propaga los errores", async () => {
  const numbers = Array.from({length:1007}, (_, i) => i);
  const all = await readReportPages(async from => ({ data:numbers.slice(from, from+80), count:from === 0 ? numbers.length : null }));
  expect(all).toEqual(numbers);
  await expect(readReportPages(async () => ({ error:new Error("lectura") }))).rejects.toThrow("lectura");
});

test("una columna ausente conserva el registro individual, sin repetir otras escrituras fallidas", async () => {
  const record = { criterio:"prueba", origen:"WEB" };
  const insert = jest.fn().mockResolvedValueOnce({error:{ code:"PGRST204",message:"Missing conteo_coincidencias" }}).mockResolvedValue({error:null});
  supabase.from.mockReturnValue({insert});
  await registerIndividualSearch(record, [{codigo:"ONU"},{codigo:"ONU"}]);
  expect(insert.mock.calls.map(call => call[0][0])).toEqual([{...record,conteo_coincidencias:{listas:{ONU:2},campos:{"Campo sin registrar":2}}},record]);
  insert.mockClear().mockResolvedValue({error:{code:"42501"}});
  expect((await registerIndividualSearch(record, [])).error.code).toBe("42501");
  expect(insert).toHaveBeenCalledTimes(1);
});

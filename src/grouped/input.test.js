import { importBatch } from "./input";

test.each([",", ";", "|"])("importa CSV separado por %s y respeta las comillas y filas originales", async (separator) => {
  const name = 'Empresa, Norte; "A" | B';
  const quoted = '"' + name.replace(/"/g, '""') + '"';
  const csv = "\uFEFF" + [
    ["Tipo", "Criterio"].join(separator),
    ["Empresa", quoted].join(separator),
    "",
    ["Wallet", "0xAb0012"].join(separator),
  ].join("\r\n");
  const rows = await importBatch({name: "clientes.csv", size: 150, text: async () => csv});
  expect(rows.map(({row, type, term}) => [row, type, term])).toEqual([
    [2, "Empresa", name], [4, "Wallet", "0xAb0012"],
  ]);
});

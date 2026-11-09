import { render, screen, within } from "@testing-library/react";
import ReportSummary from "./ReportSummary";
import { countsForFile } from "../grouped/reportSummary";

test("muestra las dos clasificaciones y actualiza los totales al filtrar los expedientes", () => {
  const rows = [
    { usuario_email:"ana@example.org", origen:"ESCRITORIO", cantidad_resultados:2,
      expediente:{conteo:countsForFile([{matches:[{codigo:"ONU",campo_coincidencia:"Identificación exacta"},{codigo:"ONU",campo_coincidencia:"Alias"}]}])} },
    { usuario_email:"luis@example.org", origen:"WEB", cantidad_resultados:0 }
  ];
  const {rerender} = render(<ReportSummary rows={rows}/>);
  const table = name => within(screen.getByRole("table",{name}));
  expect(table("Por plataforma").getByRole("row",{name:"Escritorio 1 1 2"})).toBeInTheDocument();
  expect(table("Por usuario").getByRole("row",{name:"luis@example.org 1 0 0"})).toBeInTheDocument();
  expect(table("Por lista de coincidencia").getByRole("row",{name:"ONU 1 2"})).toBeInTheDocument();
  expect(table("Por campo coincidente").getByRole("row",{name:"Identificación 1 1"})).toBeInTheDocument();
  rerender(<ReportSummary rows={rows.slice(1)}/>);
  expect(screen.queryByText("ana@example.org")).not.toBeInTheDocument();
  expect(screen.getByText("Consultas con coincidencias").nextElementSibling).toHaveTextContent("0");
});

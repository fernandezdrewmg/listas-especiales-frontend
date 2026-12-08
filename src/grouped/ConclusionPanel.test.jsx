import React from "react";
import {render,screen,fireEvent,waitFor} from "@testing-library/react";
import ConclusionPanel from "./ConclusionPanel";
import {loadConclusions,saveConclusion} from "./conclusions";
jest.mock("./conclusions",()=>({loadConclusions:jest.fn(),saveConclusion:jest.fn()}));
beforeEach(()=>{jest.clearAllMocks();loadConclusions.mockResolvedValue([]);});
test("es opcional y no guarda texto vacío ni bloquea resultados pendientes",async()=>{
 const changed=jest.fn();const {rerender}=render(<ConclusionPanel reportId="x" saved={false} onLatest={changed}/>);
 expect(loadConclusions).not.toHaveBeenCalled();
 rerender(<ConclusionPanel reportId="x" saved onLatest={changed}/>);
 await screen.findByText("Sin conclusión registrada.");
 expect(screen.getByRole("button",{name:"Guardar conclusión"})).toBeDisabled();
 expect(saveConclusion).not.toHaveBeenCalled();
});
test("solo comunica la versión guardada, y conserva el borrador si falla",async()=>{
 const changed=jest.fn();render(<ConclusionPanel reportId="x" onLatest={changed}/>);
 await screen.findByText("Sin conclusión registrada.");
 fireEvent.change(screen.getByRole("textbox"),{target:{value:"Revisión pendiente"}});
 expect(changed).not.toHaveBeenCalledWith(expect.objectContaining({texto:"Revisión pendiente"}));
 saveConclusion.mockRejectedValueOnce(new Error("Sin conexión"));
 fireEvent.click(screen.getByRole("button",{name:"Guardar conclusión"}));
 await screen.findByText("Sin conexión");expect(screen.getByRole("textbox")).toHaveValue("Revisión pendiente");
 const row={id:"n",texto:"Revisión pendiente",autor_email:"a@test.invalid",creado:"2026-12-08T12:00:00Z"};saveConclusion.mockResolvedValueOnce(row);
 fireEvent.click(screen.getByRole("button",{name:"Guardar conclusión"}));
 await waitFor(()=>expect(changed).toHaveBeenLastCalledWith(row));
 expect(saveConclusion).toHaveBeenLastCalledWith("x","Revisión pendiente",undefined);
});

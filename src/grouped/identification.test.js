import {companyRows,newCompany,parseGrid,screenRows} from "./model";
import {criteriaForReport,enrichHistory,filterReport} from "./reportCriteria";
import {documentRequest,exactDocument} from "./documents";
import {supabase} from "../supabaseClient";
import {saveReport} from "./history";
jest.mock("../supabaseClient",()=>({supabase:{from:jest.fn()}}));
test("separa nombre y documento aunque tengan el mismo valor; conserva ceros, socios y titular",async()=>{
  const form={...newCompany(),name:"Empresa",document:"00120",people:[{id:"a",parent:"entidad",role:"owner",kind:"natural",name:"00120",document:"AB-003"}],wallets:[{id:"w",owner:"a",address:"w-demo"}]};
  const inputs=companyRows(form); const calls=[];
  const rows=await screenRows(inputs,async(term,limit,signal,mode)=>{calls.push([term,mode]);return {matches:mode==="document"?[{nro_documento:term,codigo:"D"}]:[]};},()=>{},new AbortController().signal);
  expect(calls).toContainEqual(["00120","document"]);expect(calls).toContainEqual(["00120","name"]);expect(rows[3].relation).toContain("00120");
  expect(rows.filter(x=>x.status==="hit").length).toBe(2);
  expect(parseGrid([["Tipo","Criterio"],["NIT","00041"],["Documento","X-12"]]).map(x=>x.type)).toEqual(["Identificación","Identificación"]);
  expect(parseGrid([["Tipo","Criterio"],["CI",123]] )[0].issue).toMatch(/texto/);
});
test("la identificación no realiza búsquedas parciales ni interpreta comodines",()=>{
  const q={select:jest.fn(()=>q),order:jest.fn(()=>q),eq:jest.fn(()=>q),ilike:jest.fn(()=>q)};
  supabase.from.mockReturnValue(q);documentRequest(" ab-001 ");
  expect(supabase.from).toHaveBeenCalledWith("data");expect(q.ilike).toHaveBeenCalledWith("NroDocumento","ab-001");
  documentRequest("A*00%");expect(q.eq).toHaveBeenCalledWith("NroDocumento","A*00%");
  expect(exactDocument("AB-001","ab-001")).toBe(true);expect(exactDocument("00120","120")).toBe(false);
});
test("los reportes muestran nombres y documentos anteriores y nuevos, una sola fila por expediente",async()=>{
  const rows=[{group:"Socios y accionistas",type:"Persona",term:"Pérez Demo"},{group:"Alta gerencia",type:"Identificación",term:"00017",relation:"Titular: Marta"}];
  const get=jest.fn(async()=>({rows}));
  const data=await enrichHistory([{criterio:"Consulta jurídica",expediente:{id:"1",titulo:"Primera",resumen:criteriaForReport(rows)}},{criterio:"Consulta jurídica",expediente:{id:"2",titulo:"Segunda",resumen:null}},{criterio:"Nombre individual"}],get);
  expect(get).toHaveBeenCalledTimes(1);expect(data).toHaveLength(3);
  expect(filterReport(data,"perez demo")).toHaveLength(2);expect(filterReport(data,"00017")).toHaveLength(2);expect(filterReport(data,"Marta")).toHaveLength(2);
});
test("el resumen se guarda en el expediente privado y la falta del esquema se distingue de un fallo de red",async()=>{
 const insert=jest.fn().mockResolvedValue({error:{code:"42P01"}});supabase.from.mockReturnValue({insert});
 const r={id:"x",title:"Entidad",mode:"juridica",origin:"WEB",rows:[{group:"Socios",term:"Nombre",type:"Persona",matches:[{nro_documento:"no copiar al resumen"}]}]};
 await expect(saveReport(r)).rejects.toThrow(/no está habilitado/);
 expect(supabase.from).toHaveBeenCalledWith("listas_expedientes");
 expect(insert.mock.calls[0][0].informe.criteriosReporte[0]).toMatchObject({term:"Nombre",group:"Socios"});
 expect(insert.mock.calls[0][0].informe.criteriosReporte[0]).not.toHaveProperty("matches");
});

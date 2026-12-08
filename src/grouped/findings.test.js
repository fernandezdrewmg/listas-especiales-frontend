import {summarizeFindings,individualReport} from "./findings";
import {documentFor} from "./pdf";
const rows=[
 {id:"a",term:"Empresa",group:"Entidad",type:"Empresa",status:"clear",matches:[]},
 {id:"b",term:"Ana",group:"Accionistas",type:"Persona",status:"hit",matches:[{codigo:"ONU",campo_coincidencia:"nombre"}]},
 {id:"c",term:"00123",group:"Accionistas",type:"Identificación",status:"incomplete",warning:"Fuente local no disponible",matches:[{codigo:"PEP",campo_coincidencia:"Identificación"}]},
 {id:"d",term:"wallet",group:"Wallets",status:"incomplete",warning:"No se pudo consultar",matches:[]}
];
const report={id:"x",title:"Empresa",client:"Cliente",email:"analista@test.invalid",date:"2026-12-08T12:00:00Z",mode:"lote",origin:"WEB",rows};
test("cuenta criterios parciales con coincidencias sin presentarlos como completos ni duplicar personas",()=>{
 const s=summarizeFindings(report);
 expect(s).toMatchObject({total:4,positive:2,clear:1,incomplete:2,hits:2});
 expect(s.records[2]).toMatchObject({lists:["PEP"],fields:["Identificación"],warning:"Fuente local no disponible"});
 expect(s.notice).toMatch(/no confirma identidad/);
});
test("incluye problemas de beneficiario final y no inventa campos ausentes",()=>{
 const s=summarizeFindings({...report,beneficial:{statusLabel:"Análisis incompleto",issues:["Falta porcentaje"]},rows:[{...rows[1],matches:[{codigo:"X"}]}]});
 expect(s.issues).toEqual(["Falta porcentaje"]);
 expect(s.records[0].fields).toEqual(["Campo sin registrar"]);
});
test("consulta individual conserva advertencia local y los ceros de identificación",()=>{
 const r=individualReport({id:"i",term:"Ana",results:[{nro_documento:"00123"}],warning:"CSV no disponible",origin:"ESCRITORIO"});
 expect(r.rows[0]).toMatchObject({status:"incomplete",matches:[{nro_documento:"00123"}]});
});
test("PDF funciona sin conclusión y conserva referencias y autor cuando existe",()=>{
 const without=JSON.stringify(documentFor(report));
 expect(without).toContain("Sin conclusión incorporada");
 expect(without).toContain("Registro 3");
 const withNote=JSON.stringify(documentFor({...report,conclusion:{texto:"Revisar documento original",autor_email:"revisor@test.invalid",creado:report.date}}));
 expect(withNote).toContain("Revisar documento original");expect(withNote).toContain("revisor@test.invalid");
});

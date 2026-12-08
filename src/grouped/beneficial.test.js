import { calculateBeneficial as calc, DEFAULT_BF_RULE, validateBFConfig } from "./beneficial";
import { companyRows, removePerson } from "./model";
import { documentFor } from "./pdf";
const p=(id,percentage,parent="entidad",kind="natural",extra={})=>({id,name:id,document:id,role:"owner",kind,parent,percentage,...extra});
const form=people=>({name:"Entidad QA",document:"NIT-E",people,wallets:[],ownership:"Sin información disponible",controlReview:"none",controlReviewNote:"Se revisaron los documentos de control.",beneficialEnabled:true});
test("incluye exactamente 20 % y conserva decimales sin redondear el umbral",()=>{
  let r=calc(form([p("Ana","20"),p("Luis","80")]));
  expect(r.candidates.map(p=>p.name)).toEqual(["Ana","Luis"]);expect(r.status).toBe("calculated");
  r=calc(form([p("Ana","19.9999"),p("Luis","80.0001")]));
  expect(r.candidates.map(p=>p.name)).toEqual(["Luis"]);
  expect(calc(form([p("Ana","20,0000"),p("Luis","80")])).candidates[0].total).toBe("20 %");
});
test("multiplica cadenas y suma participaciones directas e indirectas de una misma persona",()=>{
  const f=form([p("Ana","5"),p("Holding","40","entidad","juridica"),p("Ana2","50","Holding","natural",{sameAs:"Ana"}),p("Luis","50","Holding"),p("Maria","55")]);
  const r=calc(f),ana=r.candidates.find(p=>p.id==="Ana");
  expect([ana.direct,ana.indirect,ana.total]).toEqual(["5 %","20 %","25 %"]);expect(ana.paths).toHaveLength(2);
  expect(companyRows(f).find(r=>r.id==="Ana2").term).toBe("Ana");
  const removed=removePerson(f,"Ana");expect(companyRows(removed).find(r=>r.id==="Ana2").term).toBe("Ana");
});
test("no confunde homónimos ni suma documentos repetidos sin una vinculación explícita",()=>{
  const r=calc(form([p("a","10","entidad","natural",{name:"Ana",document:"001"}),p("b","10","entidad","natural",{name:"Ana",document:"001"}),p("c","80")]));
  expect(r.status).toBe("incomplete");expect(r.candidates).toHaveLength(1);expect(r.issues.join(" ")).toMatch(/Vincule/);
});
test("detecta porcentajes inválidos, sumas mayores a 100 y ciclos",()=>{
  for(const value of ["-1","101","NaN","1.12345"]) expect(()=>calc(form([p("a",value)]))).toThrow();
  expect(()=>calc(form([p("a","60"),p("b","60")]))).toThrow(/100/);
  expect(()=>calc(form([p("a","100","b","juridica"),p("b","100","a","juridica")]))).toThrow(/circular/);
  expect(()=>calc(form([p("a","100","entidad","juridica",{document:"NIT-E"})]))).toThrow(/circular/);
});
test("una cadena sin porcentajes o accionistas sigue incompleta y no activa un gerente automáticamente",()=>{
  const f=form([p("a","","entidad","juridica"),p("m","","entidad","natural",{role:"manager",evidence:"Acta"})]);
  f.seniorId="m";f.diligenceNote="Se realizaron las medidas razonables.";
  const r=calc(f);expect(r.status).toBe("incomplete");expect(r.candidates).toHaveLength(0);
});
test("control efectivo incluye personas sin participación y exige respaldo",()=>{
  const f=form([p("a","100"),p("c","","entidad","natural",{role:"controller",controlReason:"Puede designar al directorio.",evidence:"Estatuto artículo 4"})]);
  f.controlReview="identified";
  const r=calc(f);expect(r.candidates.find(p=>p.id==="c").basis).toEqual(["Control por otros medios"]);expect(r.status).toBe("calculated");
  f.people[1].evidence="";expect(calc(f).status).toBe("incomplete");
});
test("el criterio subsidiario requiere estructura completa, revisión de control y justificación",()=>{
  const f=form([...Array.from({length:10},(_,i)=>p("p"+i,"10")),p("m","","entidad","natural",{role:"manager",evidence:"Acta de designación"})]);
  expect(calc(f).status).toBe("incomplete");
  f.seniorId="m";f.diligenceNote="Se documentaron las medidas realizadas.";
  expect(calc(f).candidates[0].basis[0]).toMatch(/subsidiario/);
  expect(calc(f,{...DEFAULT_BF_RULE,configuration:{...DEFAULT_BF_RULE.configuration,allowSeniorFallback:false}}).status).toBe("incomplete");
});
test("una entidad sin acciones exige motivo y revisión de control",()=>{
  const f=form([]);f.ownership="No aplica";
  expect(calc(f).status).toBe("incomplete");
  f.ownershipReason="Fundación sin participaciones según estatuto.";f.controlReview="identified";
  f.people.push(p("c","","entidad","natural",{role:"controller",controlReason:"Designa la mayoría del órgano de gobierno.",evidence:"Estatuto"}));
  expect(calc(f).status).toBe("calculated");
});
test("las reglas conservan los topes de perfil y la copia histórica no cambia",()=>{
  expect(()=>validateBFConfig({...DEFAULT_BF_RULE.configuration,threshold:"21"})).toThrow();
  expect(()=>validateBFConfig({...DEFAULT_BF_RULE.configuration,profile:"CUSTOM",threshold:"26"})).toThrow();
  const rule=JSON.parse(JSON.stringify(DEFAULT_BF_RULE));const r=calc(form([p("a","100")]),rule);
  rule.configuration.threshold="10";expect(r.rule.configuration.threshold).toBe("20");
  expect(()=>JSON.stringify(r)).not.toThrow();
});
test("el PDF conserva regla, cálculo, pendientes y documentos sin recalcular el historial",()=>{
  const b=calc(form([p("Ana","20"),p("Luis","80")]));
  const r={id:"qa",mode:"juridica",title:"Entidad QA",client:"Cliente QA",email:"qa@test.invalid",date:"2026-11-29T10:00:00Z",origin:"WEB",ownership:"Participantes declarados",rows:[],beneficial:b};
  const pdf=JSON.stringify(documentFor(r));expect(pdf).toContain("Beneficiario final");expect(pdf).toContain("20 %");expect(pdf).toContain("DS 4904");expect(pdf).toContain("Ana");
  expect(()=>documentFor({...r,beneficial:undefined})).not.toThrow();
});

test("reglas propias admiten porcentaje personalizado sin cambiar reglas históricas",()=>{
 const config={...DEFAULT_BF_RULE.configuration,profile:"ORG",threshold:"40",reference:"Política interna 40"};
 expect(validateBFConfig(config).threshold).toBe("40");
 expect(validateBFConfig({...config,threshold:"100"}).threshold).toBe("100");
 for(const threshold of ["0","101","-1","1.12345"]) expect(()=>validateBFConfig({...config,threshold})).toThrow();
 const r=calc(form([p("Ana","30"),p("Luis","70")]),{...DEFAULT_BF_RULE,configuration:config});
 expect(r.candidates.map(p=>p.name)).toEqual(["Luis"]);
 expect(r.rule.configuration.reference).toBe("Política interna 40");
});

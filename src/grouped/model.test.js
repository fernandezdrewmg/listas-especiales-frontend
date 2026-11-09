import {screenRows, parseGrid, removePerson, companyRows} from "./model";
test("un criterio repetido mantiene filas separadas y se distingue la capitalización de una wallet", async()=>{
  const rows=parseGrid([["Tipo","Criterio"],["Wallet","0xAB"],[],["Wallet","0xab"],["Wallet","0xAB"],["Desconocido","Ana"]]);
  const lookup=jest.fn(async term=>({matches:term==="0xAB"?[{nombre_completo:term,codigo:"A"}]:[],warning:""}));
  const out=await screenRows(rows,lookup,()=>{},new AbortController().signal);
  expect(lookup).toHaveBeenCalledTimes(2);
  expect(out.map(r=>[r.row,r.status])).toEqual([[2,"hit"],[4,"clear"],[5,"hit"],[6,"incomplete"]]);
});
test("al retirar una empresa se quitan sus accionistas dependientes y una wallet queda sin titular",()=>{
  const form={name:"Entidad",ownership:"Sin información disponible",people:[{id:"a",parent:"entidad",name:"Holding",role:"owner",kind:"juridica"},{id:"b",parent:"a",name:"Ana",role:"owner",kind:"natural"}],wallets:[{id:"w",owner:"b",address:"0xAB"}]};
  const initial=companyRows(form);
  expect(initial[2].relation).toContain("Entidad › Holding");
  expect(initial[3].relation).toContain("Entidad › Holding › Ana");
  const trimmed=removePerson(form,"a");
  expect(trimmed.people).toHaveLength(0);expect(companyRows(trimmed)[1].relation).toBe("Titular no identificado");
});
test("una fuente incompleta conserva las coincidencias recuperadas",async()=>{
  const [row]=await screenRows([{term:"Ana"}],async()=>({matches:[{nombre_completo:"Ana",codigo:"LOCAL"}],warning:"Falló la base central"}),()=>{},new AbortController().signal);
  expect(row.status).toBe("incomplete");expect(row.matches).toHaveLength(1);
});
test("alcanzar el límite de detalle no impide revisar los criterios restantes",async()=>{
  const rows=Array.from({length:7},(_,i)=>({term:String(i)}));
  const lookup=jest.fn(async(term,limit)=>({matches:term==="6"?[]:Array.from({length:limit},()=>({codigo:"T"})),warning:""}));
  const out=await screenRows(rows,lookup,()=>{},new AbortController().signal);
  expect(lookup).toHaveBeenCalledTimes(7);expect(out[5].status).toBe("incomplete");expect(out[6].status).toBe("clear");
});

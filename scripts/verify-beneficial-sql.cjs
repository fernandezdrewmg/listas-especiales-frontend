const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
(async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create schema auth;grant usage on schema auth to anon,authenticated;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('qa.id',true),'')::uuid$$;
  create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email',current_setting('qa.email',true))$$;
  create table usuarios(email text,cliente text,estado text,"Reporte" text);
  create table busquedas(usuario_email text,criterio text,cantidad_resultados int,fuente text,origen text,fecha timestamptz);
  grant select,insert on busquedas to authenticated;`);
  await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/consultas-agrupadas.sql'),'utf8'));
  const ddl=fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261129231924_beneficiario_final_reglas.sql'),'utf8');
  await db.exec(ddl);await db.exec(ddl);
  await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261208003752_reglas_bf_organizacion.sql'),'utf8'));
  await db.exec(`insert into usuarios values('reader@test.invalid','A','alta','no'),('admin@test.invalid','A','alta','sí'),('other@test.invalid','B','alta','si'),('inactive@test.invalid','A','baja','si'),('duplicate@test.invalid','A','alta','si'),('duplicate@test.invalid','A','alta','si');`);
  const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
  async function login(n,name){await db.exec('reset role;set role authenticated');await db.query("select set_config('qa.id',$1,false),set_config('qa.email',$2,false)",[uid(n),name+'@test.invalid']);}
  const config={profile:'BO',threshold:'20',allowSeniorFallback:true,reference:'Bolivia · DS 4904, artículo 17'};
  const save=async(c=config,previous=null)=>(await db.query('insert into listas_bf_reglas(configuration,previous_id,motive) values($1,$2,$3) returning *',[JSON.stringify(c),previous,'Política aprobada para la entidad'])).rows[0];
  const report=(n,rule)=>db.query("insert into listas_expedientes(id,modo,titulo,origen,informe) values($1,'juridica','Empresa QA','WEB',$2)",[uid(n),JSON.stringify({version:1,rows:[{term:'Ana',status:'clear',matches:[]}],...(rule?{beneficial:{version:1,rule}}:{})})]);
  await login(1,'reader');
  await report(100,{id:null,configuration:config});
  await assert.rejects(()=>save());
  await assert.rejects(()=>report(101,{id:null,configuration:{...config,threshold:'5'}}));
  await login(2,'admin');
  await assert.rejects(()=>save({...config,threshold:'21'}));
  await assert.rejects(()=>save({...config,profile:'CUSTOM',threshold:'26'}));
  const a=await save();assert.equal(a.cliente,'A');assert.equal(a.author,uid(2));
  await assert.rejects(()=>save(config));
  const b=await save({...config,threshold:'10'},a.id);assert.ok(new Date(b.created)>=new Date(a.created));
  await assert.rejects(()=>db.exec("update listas_bf_reglas set configuration='{}'"));
  await assert.rejects(()=>db.exec('delete from listas_bf_reglas'));
  await assert.rejects(()=>db.query("insert into listas_bf_reglas(cliente,configuration,motive) values('B',$1,'Intento de otra entidad')",[config]));
  await login(1,'reader');assert.equal((await db.query('select * from listas_bf_reglas')).rows.length,2);
  await report(102,{id:a.id,configuration:config,author:'inventado'});
  assert.equal((await db.query("select informe#>>'{beneficial,rule,author}' as author from listas_expedientes where id=$1",[uid(102)])).rows[0].author,'admin@test.invalid');
  await assert.rejects(()=>report(103,{id:b.id,configuration:config}));
  await assert.rejects(()=>report(104,{id:null,configuration:config}));
  await report(105); // Los clientes anteriores no necesitan el campo nuevo.
  await login(3,'other');assert.equal((await db.query('select * from listas_bf_reglas')).rows.length,0);
  await assert.rejects(()=>report(106,{id:a.id,configuration:config}));
  const other=await save({...config,profile:'ORG',threshold:'40',reference:'Política propia de B'});assert.equal(other.cliente,'B');
  await assert.rejects(()=>save({...config,profile:'ORG',threshold:'101'},other.id));
  await login(2,'admin');assert.equal((await db.query('select * from listas_bf_reglas')).rows.length,2);
  for(const [n,user] of [[4,'inactive'],[5,'duplicate']]){await login(n,user);assert.equal((await db.query('select * from listas_bf_reglas')).rows.length,0);await assert.rejects(()=>save());}
  await db.exec('reset role;set role anon');await assert.rejects(()=>db.query('select * from listas_bf_reglas'));await assert.rejects(()=>save());
  console.log('SQL BF OK: rol Reportes, aislamiento por entidad, reglas inmutables, concurrencia, validación, snapshots y compatibilidad anterior.');
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

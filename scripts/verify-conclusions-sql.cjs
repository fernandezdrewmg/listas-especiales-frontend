const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
(async()=>{const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create schema auth;grant usage on schema auth to anon,authenticated;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('qa.id',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email',current_setting('qa.email',true))$$;
 create table usuarios(email text,cliente text,estado text,"Reporte" text);
 create table busquedas(usuario_email text,criterio text,cantidad_resultados int,fuente text,origen text,fecha timestamptz);
 grant select,insert on busquedas to authenticated;`);
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/consultas-agrupadas.sql'),'utf8'));
 const ddl=fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261208185811_resumen_conclusiones.sql'),'utf8');await db.exec(ddl);await db.exec(ddl);
 await db.exec(`insert into usuarios values('owner@test.invalid','A','alta','no'),('peer@test.invalid','A','alta','no'),('admin@test.invalid','A','alta','sí'),('other@test.invalid','B','alta','si');`);
 const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 async function login(n,name){await db.exec('reset role;set role authenticated');await db.query("select set_config('qa.id',$1,false),set_config('qa.email',$2,false)",[uid(n),name+'@test.invalid']);}
 async function note(text,previous=null){return (await db.query('insert into listas_conclusiones(expediente_id,texto,previous_id) values($1,$2,$3) returning *',[uid(100),text,previous])).rows[0];}
 await login(1,'owner');
 await db.query("insert into listas_expedientes(id,modo,titulo,origen,informe) values($1,'lote','Consulta sin conclusión','WEB',$2)",[uid(100),{version:1,rows:[{term:'Ana',status:'clear',matches:[]}]}]);
 assert.equal((await db.query('select * from busquedas')).rows.length,1);
 assert.equal((await db.query('select * from listas_conclusiones')).rows.length,0);
 await assert.rejects(()=>note('   '));
 const a=await note('Revisión del analista');assert.equal(a.autor,uid(1));assert.equal(a.autor_email,'owner@test.invalid');
 await assert.rejects(()=>note('Cambio concurrente sin versión anterior'));
 await assert.rejects(()=>db.exec("update listas_conclusiones set texto='alterado'"));
 await assert.rejects(()=>db.exec('delete from listas_conclusiones'));
 await assert.rejects(()=>db.query('insert into listas_conclusiones(expediente_id,texto,autor) values($1,$2,$3)',[uid(100),'Autor inventado',uid(9)]));
 await login(2,'peer');assert.equal((await db.query('select * from listas_conclusiones')).rows.length,0);await assert.rejects(()=>note('No soy autor',a.id));
 await login(4,'other');assert.equal((await db.query('select * from listas_conclusiones')).rows.length,0);await assert.rejects(()=>note('Otra organización',a.id));
 await login(3,'admin');const b=await note('Revisión complementaria de Reportes',a.id);assert.equal(b.autor_email,'admin@test.invalid');
 assert.equal((await db.query('select * from listas_conclusiones')).rows.length,2);
 await login(1,'owner');assert.equal((await db.query('select * from listas_conclusiones')).rows.length,2);
 assert.equal((await db.query('select * from busquedas')).rows.length,1); // No aumenta el número de consultas al añadir conclusiones.
 await db.exec("reset role;update usuarios set estado='baja' where email='owner@test.invalid'");await login(1,'owner');
 assert.equal((await db.query('select * from listas_conclusiones')).rows.length,0);await assert.rejects(()=>note('Cuenta inactiva',b.id));
 await db.exec('reset role;set role anon');await assert.rejects(()=>db.query('select * from listas_conclusiones'));
 console.log('SQL conclusiones OK: opcional, una consulta, autor verificado, versiones inmutables, concurrencia, RLS por expediente/entidad y bloqueo de baja/anon.');
}finally{await db.close();}})().catch(e=>{console.error(e);process.exitCode=1;});

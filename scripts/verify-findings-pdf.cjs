const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'), original=require.extensions['.js'];
require.extensions['.js']=(module,filename)=>{
 if(filename.startsWith(path.join(root,'src')+path.sep)){
  const code=require('@babel/core').transformSync(fs.readFileSync(filename,'utf8'),{filename,presets:[[require.resolve('@babel/preset-env'),{targets:{node:'current'}}]],babelrc:false,configFile:false}).code;
  module._compile(code,filename);
 } else original(module,filename);
};
const {documentFor}=require('../src/grouped/pdf');
const pdf=require('pdfmake/build/pdfmake.min.js');pdf.addVirtualFileSystem(require('pdfmake/build/vfs_fonts.js'));
const output=path.join(root,'tmp','pdfs');fs.mkdirSync(output,{recursive:true});
const r={id:'00000000-0000-4000-8000-000000000001',mode:'juridica',title:'Entidad de prueba',client:'Cliente de demostración',email:'analista@example.invalid',origin:'WEB',date:'2026-12-08T15:00:00Z',ownership:'Participantes declarados',source:'Base de pruebas',coverage:[{codigo:'ONU',count:100},{codigo:'PEP',count:200}],lastUpdate:'8 de diciembre de 2026',rows:[
 {id:'1',type:'Empresa',term:'Entidad de prueba',group:'Entidad',status:'clear',matches:[]},
 {id:'2',type:'Persona',term:'Ana de prueba',group:'Accionistas',relation:'Accionista de Entidad de prueba',status:'hit',matches:[{nombre_completo:'Ana de prueba',codigo:'ONU',campo_coincidencia:'Nombre',pais:'Bolivia',nro_documento:'0012345'}]},
 {id:'3',type:'Identificación',term:'0012345',group:'Accionistas',relation:'Documento de Ana de prueba',status:'incomplete',warning:'Fuente local no disponible. Corroborar el resultado.',matches:[{nombre_completo:'Ana de prueba',codigo:'PEP',campo_coincidencia:'Identificación',nro_documento:'0012345'}]}
],conclusion:{texto:'Se solicita verificar el documento original y contrastar la información con la fuente. Las coincidencias por nombre requieren corroboración adicional.',autor_email:'analista@example.invalid',creado:'2026-12-08T15:05:00Z'}};
(async()=>{
 for(const [name,report] of [['con-conclusion',r],['sin-conclusion',{...r,conclusion:null}]]){
  const doc=documentFor(report);doc.content[0].columns.unshift({svg:fs.readFileSync(path.join(root,'public/logo.svg'),'utf8'),fit:[74,44],width:84});
  const blob=await pdf.createPdf(doc).getBlob();fs.writeFileSync(path.join(output,name+'.pdf'),Buffer.from(await blob.arrayBuffer()));
 }
 console.log('PDF de prueba con y sin conclusión generados en '+output);
})().catch(e=>{console.error(e);process.exitCode=1;});

import { supabase } from "../supabaseClient";
const columns="id,expediente_id,previous_id,texto,autor_email,creado";
function failure(error) {
  if (["42P01","PGRST205"].includes(error?.code)) return new Error("Las conclusiones todavía no están habilitadas en el servidor. Puede consultar y descargar el PDF sin conclusión.");
  if (error?.code === "40001") return new Error("Otra persona añadió una conclusión. Recargue las conclusiones antes de guardar su versión.");
  return new Error("No se pudo acceder a las conclusiones. Sus resultados siguen disponibles; reintente o revise su acceso con el administrador.");
}
export async function loadConclusions(id,offset=0) {
  const {data,error}=await supabase.from("listas_conclusiones").select(columns).eq("expediente_id",id).order("creado",{ascending:false}).order("id",{ascending:false}).range(offset,offset+49);
  if(error)throw failure(error);
  return data || [];
}
export async function saveConclusion(id,text,previousId) {
  const value=text.trim();
  if(!value || value.length>6000)throw new Error("Escriba entre 1 y 6000 caracteres para guardar una conclusión; también puede dejarla sin registrar.");
  const {data,error}=await supabase.from("listas_conclusiones").insert({expediente_id:id,texto:value,previous_id:previousId || null}).select(columns).single();
  if(error)throw failure(error);
  return data;
}

import { supabase } from "../supabaseClient";
import { DEFAULT_BF_RULE, validateBFConfig } from "./beneficial";
const mapRule = row => ({ id:row.id, configuration:validateBFConfig(row.configuration), created:row.created, author:row.author_email, motive:row.motive });
export async function loadBFRuleHistory(client, offset=0) {
  const {data,error}=await supabase.from("listas_bf_reglas").select("id,previous_id,configuration,created,author_email,motive").eq("cliente",client).order("created",{ascending:false}).order("id",{ascending:false}).range(offset,offset+49);
  if(error)throw failure(error);
  return (data||[]).map(row=>({...mapRule(row),previousId:row.previous_id}));
}
function failure(error) {
  if (["42P01", "PGRST205", "PGRST204"].includes(error?.code))
    return new Error("Las reglas de beneficiario final aún no están habilitadas en el servidor. Puede continuar la consulta desmarcando este análisis.");
  if (error?.code === "40001") return new Error("Otro usuario cambió la regla. Recargue la configuración antes de guardar.");
  if (error?.code === "42501") return new Error("Solo los usuarios vigentes con acceso a Reportes pueden modificar las reglas de su entidad.");
  return new Error("No se pudo consultar o guardar la regla de beneficiario final. Compruebe la conexión y reintente.");
}
export async function loadBFRule(client, signal) {
  let query = supabase.from("listas_bf_reglas").select("id,configuration,created,author_email,motive").eq("cliente", client).order("created", { ascending:false }).order("id", { ascending:false }).limit(1);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query.maybeSingle();
  if (error) throw failure(error);
  return data ? mapRule(data) : JSON.parse(JSON.stringify(DEFAULT_BF_RULE));
}
export async function saveBFRule(configuration, previousId, motive) {
  const config = validateBFConfig(configuration);
  if (String(motive || "").trim().length < 10) throw new Error("Explique el motivo del cambio (al menos 10 caracteres).");
  const { data, error } = await supabase.from("listas_bf_reglas").insert({ configuration:config, previous_id:previousId, motive:motive.trim() }).select("id,configuration,created,author_email,motive").single();
  if (error) throw failure(error);
  return mapRule(data);
}

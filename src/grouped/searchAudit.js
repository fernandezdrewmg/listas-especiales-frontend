import { supabase } from "../supabaseClient";
import { matchBreakdown } from "./reportSummary";

export async function registerIndividualSearch(record, results) {
  const audit = supabase.from("busquedas");
  const response = await audit.insert([{ ...record, conteo_coincidencias: matchBreakdown(results) }]);
  const error = response.error;
  // Un servidor anterior puede seguir registrando consultas durante la actualización.
  if (error && ["PGRST204", "42703"].includes(error.code) && String(error.message).includes("conteo_coincidencias")) {
    return audit.insert([record]);
  }
  return response;
}

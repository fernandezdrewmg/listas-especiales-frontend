import { supabase } from "../supabaseClient";
import {documentRequest,documentMatch} from "./documents";

// La misma RPC que la consulta individual. No transformar nombres ni direcciones.
export async function centralMatches(term, limit, signal, mode="name") {
  const matches = [];
  while (matches.length < limit) {
    const start = matches.length,
      size = Math.min(200, limit - start);
    const query=mode==="document" ? documentRequest(term,{count:"exact"}) : supabase.rpc("buscar_nombres",{termino_busqueda:term},{count:"exact"});
    const { data, error, count } = await query
      .range(start, start + size - 1)
      .abortSignal(signal);
    if (error || !Array.isArray(data))
      return {
        matches,
        warning: "No se pudo completar la consulta en las listas centrales.",
      };
    matches.push(
      ...data.slice(0, size).map((r) => ({ ...(mode==="document"?documentMatch(r):r), _fuente: "Central" })),
    );
    if (count != null && matches.length >= count)
      return { matches, warning: "" };
    // Un servidor puede entregar páginas más pequeñas que el límite pedido.
    // Sin total confirmado, solo una página vacía confirma el final.
    if (count == null && data.length === 0) return { matches, warning: "" };
    if (!data.length) break;
  }
  return {
    matches,
    warning:
      "Consulta parcial: la fuente tiene más coincidencias de las que se pudieron incluir.",
  };
}

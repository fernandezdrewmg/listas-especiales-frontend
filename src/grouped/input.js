import Papa from "papaparse";
import { parseGrid } from "./model";

export async function importBatch(file) {
  if (!file || file.size > 2 * 1024 * 1024)
    throw new Error("Seleccione un archivo de hasta 2 MB.");
  if (/\.xlsx$/i.test(file.name)) {
    const bytes = await file.arrayBuffer();
    // Reject oversized ZIP directories before expanding workbook data.
    const view = new DataView(bytes);
    let end = bytes.byteLength - 22;
    for (; end >= Math.max(0, bytes.byteLength - 65557); end--)
      if (view.getUint32(end, true) === 0x06054b50) break;
    if (end < 0 || view.getUint32(end, true) !== 0x06054b50)
      throw new Error("El archivo Excel no es válido.");
    const entries = view.getUint16(end + 10, true);
    let offset = view.getUint32(end + 16, true),
      expanded = 0;
    if (entries > 200)
      throw new Error(
        "Use una copia sencilla de la plantilla, sin imágenes ni hojas adicionales.",
      );
    for (let i = 0; i < entries; i++) {
      if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50)
        throw new Error("Archivo Excel dañado.");
      expanded += view.getUint32(offset + 24, true);
      if (expanded > 8 * 1024 * 1024)
        throw new Error(
          "El contenido de la plantilla supera el tamaño admitido.",
        );
      offset +=
        46 +
        view.getUint16(offset + 28, true) +
        view.getUint16(offset + 30, true) +
        view.getUint16(offset + 32, true);
    }
    // Una celda aislada al final de una hoja de Excel no debe expandirse a
    // una matriz de millones de filas en el navegador.
    const { unzipSync, strFromU8 } = await import("fflate");
    const sheets = unzipSync(new Uint8Array(bytes), {filter: item => /^xl\/worksheets\/[^/]+\.xml$/i.test(item.name)});
    for (const packed of Object.values(sheets)) {
      const xml = strFromU8(packed);
      if (/<!DOCTYPE/i.test(xml)) throw new Error("La hoja contiene elementos no admitidos.");
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      const cells = doc.getElementsByTagNameNS("*", "c");
      if (cells.length > 40000) throw new Error("Use una hoja más pequeña o copie sus registros a la plantilla.");
      for (const cell of cells) {
        const pos = /^([A-Z]+)([0-9]+)$/.exec(cell.getAttribute("r") || "");
        if (!pos || pos[1].length > 2 || (pos[1].length===2 && pos[1]>"BL") || Number(pos[2])>5000)
          throw new Error("La hoja contiene celdas alejadas del área de carga. Copie los registros a una plantilla nueva.");
      }
    }
    const { readSheet } = await import("read-excel-file/browser");
    return parseGrid(await readSheet(bytes, 1));
  }
  if (!/\.csv$/i.test(file.name))
    throw new Error("Se admiten archivos Excel (.xlsx) y CSV.");
  const data = (await file.text()).replace(/^\uFEFF/, "");
  // Las filas en blanco cuentan para el número de fila original, pero no
  // deben influir al reconocer el separador de las dos columnas obligatorias.
  const delimiter = [";", ",", "\t", "|"].find((candidate) => {
    const head = Papa.parse(data, { delimiter: candidate, preview: 1 }).data[0] || [];
    const names = head.map(x => String(x).trim().toLowerCase());
    return names.includes("tipo") && names.includes("criterio");
  });
  if (!delimiter) throw new Error("El CSV debe comenzar con las columnas Tipo y Criterio.");
  const parsed = Papa.parse(data, {delimiter, skipEmptyLines: false});
  if (parsed.errors.length)
    throw new Error(
      "Revise los separadores o comillas del CSV. Use las columnas Tipo y Criterio.",
    );
  return parseGrid(parsed.data);
}

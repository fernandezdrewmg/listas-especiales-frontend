// src/components/ReportPage.js
import { useState, useEffect, useRef } from "react";
import { supabase } from "../supabaseClient";
import styles from "./SearchPage.module.css";
import Icon from "./Icon";
import GroupResult from "../grouped/GroupResult";
import {enrichHistory, filterReport, criterionText} from "../grouped/reportCriteria";
import {getReport} from "../grouped/history";
import "../grouped/grouped.css";

export default function ReportPage({
  cliente,
  logoUrl,
  clienteNombre,
  puedeVerReporte,
  onOpenAnalytics,
}) {
  const [emailsCliente, setEmailsCliente] = useState([]);
  const [selectedEmail, setSelectedEmail] = useState("");
  const [fechaDesde, setFechaDesde] = useState("");
  const [fechaHasta, setFechaHasta] = useState("");
  const [loadedData, setReportData] = useState([]);
  const [criterionFilter,setCriterionFilter]=useState("");
  const reportData=filterReport(loadedData,criterionFilter);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const tableRef = useRef(null);
  const [detail,setDetail]=useState(null);
  const detailRequest=useRef(0);
  const clearDetail=()=>{detailRequest.current++;setDetail(null);};
  const openDetail=async id=>{
    const request=++detailRequest.current;setDetail(null);setError("");
    try{const result=await getReport(id);if(request===detailRequest.current)setDetail(result);}
    catch(e){if(request===detailRequest.current)setError(e.message);}
  };

  // 1) Cargar TODOS los emails de la entidad
  useEffect(() => {
    const fetchEmailsCliente = async () => {
      setError("");

      try {
        const { data, error: usersError } = await supabase
          .from("usuarios")
          .select("email")
          .eq("cliente", cliente);

        if (usersError) {
          console.error(
            "Error al obtener usuarios de la entidad:",
            usersError.message,
          );

          setError("No se pudieron obtener los usuarios de la entidad.");
          return;
        }

        const emails = (data || [])
          .map((u) => (u.email || "").toLowerCase())
          .filter(Boolean);

        setEmailsCliente(emails);
      } catch (err) {
        console.error(
          "Error inesperado al obtener usuarios de la entidad:",
          err,
        );

        setError("Ocurrió un error al obtener los usuarios de la entidad.");
      }
    };

    if (cliente) {
      fetchEmailsCliente();
    }
  }, [cliente]);

  // 2) Registrar uso del reporte
  const registrarUsoReporte = async (totalRegistrosLocal, dataLocal) => {
    try {
      const filtrosUsuario = selectedEmail || "Todos";

      const totalResultados =
        dataLocal && dataLocal.length
          ? dataLocal.reduce(
              (acc, row) => acc + (row.cantidad_resultados || 0),
              0,
            )
          : 0;

      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError) {
        console.error(
          "Error al obtener usuario autenticado:",
          userError.message,
        );
      }

      const authEmail = userData?.user?.email || null;

      const fechaLocal = new Date().toLocaleString("es-BO", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
        timeZone: "America/La_Paz",
      });

      const { error: insertError } = await supabase.from("reportes").insert([
        {
          usuario_email: authEmail,
          cliente: cliente || null,
          filtros_usuario: filtrosUsuario,
          filtro_fecha_desde: fechaDesde || null,
          filtro_fecha_hasta: fechaHasta || null,
          total_registros: totalRegistrosLocal,
          total_resultados: totalResultados,
          fecha: new Date().toISOString(),
          fecha_local: fechaLocal,
        },
      ]);

      if (insertError) {
        console.error(
          "Error al registrar uso de reporte:",
          insertError.message,
        );
      }
    } catch (err) {
      console.error("Error inesperado al registrar uso de reporte:", err);
    }
  };

  // 3) Construir y ejecutar la consulta a busquedas con filtros
  const fetchReport = async () => {
    clearDetail();
    setLoading(true);
    setError("");

    try {
      if (!cliente) {
        setError("No se ha definido la entidad para el reporte.");
        setLoading(false);
        return;
      }

      if (!emailsCliente || emailsCliente.length === 0) {
        setError("No hay usuarios registrados para esta entidad.");
        setLoading(false);
        return;
      }

      if (fechaDesde && fechaHasta && fechaDesde > fechaHasta) {
        setError("La fecha desde no puede ser posterior a la fecha hasta.");
        setLoading(false);
        return;
      }

      const baseFields="usuario_email, criterio, cantidad_resultados, fecha, fuente, origen";
      const buildQuery=(fields)=>{
      let query=supabase.from("busquedas").select(fields,{count:"exact"});
      if (selectedEmail) {
        query = query.eq("usuario_email", selectedEmail);
      } else {
        query = query.in("usuario_email", emailsCliente);
      }

      if (fechaDesde) {
        const desdeISO = new Date(fechaDesde + "T00:00:00").toISOString();
        query = query.gte("fecha", desdeISO);
      }

      if (fechaHasta) {
        const hastaISO = new Date(fechaHasta + "T23:59:59").toISOString();
        query = query.lte("fecha", hastaISO);
      }

      query = query.order("fecha", { ascending: false });

      return query;
      };
      let {data,error:reportError}=await buildQuery(baseFields+",expediente:listas_expedientes!expediente_id(id,titulo,resumen:informe->criteriosReporte)");
      // Compatibilidad con el historial individual antes de activar el nuevo esquema.
      if(reportError && ["PGRST200","PGRST204","PGRST205","42703","42P01"].includes(reportError.code)){
        ({data,error:reportError}=await buildQuery(baseFields));
      }

      if (reportError) {
        console.error("Error al obtener reporte:", reportError.message);
        setError("No se pudo obtener el reporte.");
        setLoading(false);
        return;
      }

      const safeData=await enrichHistory(data||[],getReport);
      setReportData(safeData);

      const totalRegistrosLocal = safeData.length;
      await registrarUsoReporte(totalRegistrosLocal, safeData);
    } catch (err) {
      console.error("Error inesperado al obtener reporte:", err);
      setError("Ocurrió un error al obtener el reporte.");
    } finally {
      setLoading(false);
    }
  };

  // 4) Limpiar filtros
  const handleClearFilters = () => {
    setCriterionFilter("");
    clearDetail();
    setSelectedEmail("");
    setFechaDesde("");
    setFechaHasta("");
    setReportData([]);
    setError("");
  };

  // 5) Generar CSV con separador "|"
  const handleDownloadCsv = () => {
    if (!reportData || reportData.length === 0) return;

    const normalizeCsvText = (value) => {
      const text = String(value ?? "").replace(/\r?\n/g, " ").replace(/\|/g, "/").trim();
      return /^[=+@-]/.test(text) ? "'" + text : text;
    };

    const headers = [
      "usuario_email",
      "criterio",
      "participantes_y_criterios",
      "cantidad_resultados",
      "fecha",
      "fuente",
      "origen",
    ];

    const headerLine = headers.join("|");

    const lines = reportData.map((row) => {
      const usuario_email = normalizeCsvText(row.usuario_email);
      const criterio = normalizeCsvText(row.criterio);
      const cantidad_resultados = row.cantidad_resultados ?? 0;
      const fecha = normalizeCsvText(row.fecha);
      const fuente = normalizeCsvText(row.fuente);
      const origenTexto =
        row.origen === "ESCRITORIO"
          ? "Aplicación escritorio"
          : "Aplicación web";

      return [
        usuario_email,
        criterio,
        normalizeCsvText(row.criteriaUnavailable?"Detalle no disponible":(row.criterios||[]).map(criterionText).join("; ")),
        cantidad_resultados,
        fecha,
        fuente,
        origenTexto,
      ].join("|");
    });

    const csvContent = [headerLine, ...lines].join("\n");

    const blob = new Blob([csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    // Ajustar a Bolivia (UTC-4) para el nombre de archivo
    const ahora = new Date();
    const fechaBolivia = new Date(ahora.getTime() - 4 * 60 * 60 * 1000);
    const year = fechaBolivia.getFullYear();
    const month = String(fechaBolivia.getMonth() + 1).padStart(2, "0");
    const day = String(fechaBolivia.getDate()).padStart(2, "0");
    const fechaActual = `${year}-${month}-${day}`;

    link.href = url;
    link.setAttribute(
      "download",
      `reporte_busquedas_${cliente}_${fechaActual}.csv`,
    );

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // 6) Imprimir / guardar en PDF
  const handlePrintPdf = () => {
    window.print();
  };

  // 7) Fecha/hora mostrada
  const getPrintDateTime = () => {
    const now = new Date();

    return now.toLocaleString("es-BO", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone: "America/La_Paz",
    });
  };

  const formatDateTime = (value) => {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return value;
    }

    return date.toLocaleString("es-BO", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone: "America/La_Paz",
    });
  };

  // 8) Resumen de filtros
  const getFiltersSummary = () => {
    const emailText = selectedEmail ? selectedEmail : "Todos los usuarios";
    const desdeText = fechaDesde || "Sin límite inferior";
    const hastaText = fechaHasta || "Sin límite superior";

    return `Usuario: ${emailText} | Rango de fechas: ${desdeText} - ${hastaText}${criterionFilter ? " | Nombre o identificación: "+criterionFilter : ""}`;
  };

  const totalRegistros = reportData ? reportData.length : 0;

  const totalCoincidencias = reportData
    ? reportData.reduce((acc, row) => acc + (row.cantidad_resultados || 0), 0)
    : 0;

  const puedeExportar = reportData && reportData.length > 0;

  return (
    <div
      className={styles.reportContainer}
      data-print-date={getPrintDateTime()}
    >
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          {logoUrl && (
            <div className={styles.onlyPrint}>
              <img
                src={logoUrl}
                alt={clienteNombre || "Logo de la entidad"}
                width="50"
                height="50"
                style={{ objectFit: "contain" }}
              />
            </div>
          )}
          <h2>Historial de consultas</h2>
          <p className={styles.userEmail}>
            Actividad registrada de{" "}
            <strong>{clienteNombre || "su entidad"}</strong>
          </p>
          <p className={styles.onlyPrint}>
            Fecha de impresión: {getPrintDateTime()} · {getFiltersSummary()}
          </p>
        </div>
        {puedeVerReporte && typeof onOpenAnalytics === "function" && (
          <button
            type="button"
            onClick={onOpenAnalytics}
            className={styles.exportButton}
          >
            <Icon name="chart" size={16} />
            Ver análisis histórico
          </button>
        )}
      </div>
      {/* Filtros */}
      <div className={styles.reportFilters}>
        <div className={styles.filterGroup}>
          <label htmlFor="usuarioReporte">Usuario</label>

          <select
            id="usuarioReporte"
            value={selectedEmail}
            onChange={(e) => setSelectedEmail(e.target.value.toLowerCase())}
            className={styles.filterSelect}
          >
            <option value="">Todos los usuarios</option>

            {emailsCliente.map((email) => (
              <option key={email} value={email}>
                {email}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.filterGroup}>
          <label htmlFor="fechaDesde">Fecha desde</label>

          <input
            id="fechaDesde"
            type="date"
            value={fechaDesde}
            onChange={(e) => setFechaDesde(e.target.value)}
            className={styles.filterInput}
          />
        </div>

        <div className={styles.filterGroup}>
          <label htmlFor="fechaHasta">Fecha hasta</label>

          <input
            id="fechaHasta"
            type="date"
            value={fechaHasta}
            onChange={(e) => setFechaHasta(e.target.value)}
            className={styles.filterInput}
          />
        </div>

        <div className={styles.filterGroup}><label htmlFor="criterio-reporte">Nombre o identificación en el reporte</label>
          <input id="criterio-reporte" type="search" className={styles.filterInput} value={criterionFilter} onChange={e=>setCriterionFilter(e.target.value)} placeholder="Filtrar los expedientes cargados"/></div>
        <div className={styles.filterActions}>
          <button
            type="button"
            onClick={fetchReport}
            className={styles.searchButton}
            disabled={loading}
          >
            {loading ? "Generando..." : "Generar reporte"}
          </button>

          <button
            type="button"
            onClick={handleClearFilters}
            className={styles.exportButton}
            disabled={loading}
          >
            Limpiar filtros
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className={styles.exportButton}
            disabled={!puedeExportar}
          >
            Descargar CSV
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className={styles.exportButton}
            disabled={!puedeExportar}
          >
            Imprimir / PDF
          </button>
        </div>
      </div>

      <div className={styles.analyticsStats}>
        <div>
          <span>Consultas en el reporte</span>
          <strong>{totalRegistros.toLocaleString("es-BO")}</strong>
        </div>
        <div>
          <span>Coincidencias reportadas</span>
          <strong>{totalCoincidencias.toLocaleString("es-BO")}</strong>
        </div>
        <div>
          <span>Usuarios en el reporte</span>
          <strong>
            {new Set(reportData.map((row) => row.usuario_email)).size}
          </strong>
        </div>
      </div>
      {/* Mensajes */}
      {loading && (
        <p className={styles.loading}>
          Generando reporte de consultas. Espere un momento...
        </p>
      )}

      {error && <p className={styles.error}>{error}</p>}

      {detail&&<div className="le-history-detail"><button type="button" onClick={clearDetail}>Cerrar detalle</button><GroupResult report={detail} logoUrl={logoUrl}/></div>}
      {/* Tabla */}
      <div
        className={styles.searchResultsContainer}
        ref={tableRef}
        tabIndex={0}
        role="region"
        aria-label="Tabla del reporte de consultas"
      >
        {reportData && reportData.length > 0 ? (
          <table className={styles.resultsTable}>
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Criterio consultado</th>
                <th>Resultados</th>
                <th>Fecha/hora</th>
                <th>Fuente / código</th>
                <th>Origen</th>
              </tr>
            </thead>

            <tbody>
              {reportData.map((row, idx) => (
                <tr key={`${row.usuario_email}-${row.fecha}-${idx}`}>
                  <td>{row.usuario_email}</td>
                  <td>{row.criterio}{row.criterios?.length>0&&<ul className="le-report-criteria">{row.criterios.map((c,i)=><li key={i}>{criterionText(c)}</li>)}</ul>}{row.criteriaUnavailable&&<small>No se pudo cargar la lista de participantes.</small>}{row.expediente&&<> <button type="button" className={styles.textButton} onClick={()=>openDetail(row.expediente.id)}>Ver expediente</button></>}</td>
                  <td>{row.cantidad_resultados}</td>
                  <td>{formatDateTime(row.fecha)}</td>
                  <td>{row.fuente || ""}</td>
                  <td>
                    {row.origen === "ESCRITORIO"
                      ? "Aplicación escritorio"
                      : "Aplicación web"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          !loading &&
          !error && (
            <p className={styles.noResults}>
              {criterionFilter && loadedData.length ? "Ningún expediente cargado coincide con ese nombre o identificación." : "Seleccione los filtros y presione Generar reporte para consultar el historial de la entidad."}
            </p>
          )
        )}
      </div>
    </div>
  );
}

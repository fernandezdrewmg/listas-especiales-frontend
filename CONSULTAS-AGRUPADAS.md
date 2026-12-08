# Consultas por lote y de clientes jurídicos

## Beneficiario final

Cliente jurídico permite incluir el análisis de beneficiario final. Ingrese el porcentaje respecto de la empresa inmediatamente anterior en cada cadena. La participación indirecta se multiplica y las vías de una misma persona se suman mediante «Vincular a una persona ya registrada». Los documentos repetidos sin vincular se señalan para revisión; los nombres iguales no se fusionan automáticamente.

Se evalúa el umbral inclusivo con fracciones exactas, sin redondear antes de comparar. Las reglas nuevas de la organización admiten un nombre propio y un porcentaje mayor que 0 y hasta 100 %, con hasta cuatro decimales. Los perfiles antiguos se conservan únicamente para leer sus versiones históricas. El control por otros medios se registra por separado. El criterio subsidiario de mayor rango gerencial requiere estructura completa, revisión sin control identificado, respaldo y justificación. Un análisis incompleto conserva sus hallazgos y pendientes; el cálculo sobre datos declarados no implica verificación documental.

En Reportes, «Reglas de beneficiario final» permite configurar las próximas consultas de la propia entidad. Solo el permiso Reporte habilita la escritura, también en el servidor. Cada cambio conserva autor, fecha, motivo y regla previa. El historial y el PDF usan la copia guardada al consultar, sin recalcular con reglas nuevas.

Activación: aplicar `supabase/migrations/20261129231924_beneficiario_final_reglas.sql` después de `consultas-agrupadas.sql`. La migración es compartida por web y escritorio y compatible con expedientes anteriores. Si el servidor aún no está habilitado, se puede desmarcar el análisis para continuar la consulta habitual.

Validación: pruebas de cálculo en `src/grouped/beneficial.test.js` y permisos/aislamiento/versiones en `scripts/verify-beneficial-sql.cjs` (PGlite). La compilación no sustituye la aplicación de la migración ni la publicación de cada plataforma.

Las dos aplicaciones ofrecen **Búsqueda por lotes** y **Cliente jurídico** a los usuarios con acceso al espacio de consultas. El acceso al historial de la entidad se mantiene bajo el permiso **Reporte**.

En lotes, descargue la plantilla desde el formulario y complete la primera hoja. Las columnas son **Tipo** (Persona, Empresa, Wallet, Identificación u Otro) y **Criterio**. Escriba las direcciones y los identificadores como texto. La segunda hoja contiene ejemplos que no se consultan. También se admite CSV UTF-8 con los mismos encabezados. El separador se detecta automáticamente: coma (,), punto y coma (;) o barra vertical (|). Si un criterio contiene el separador, escríbalo entre comillas dobles. Se conserva el número de fila y la escritura original de cada criterio. El límite por archivo es de 500 registros y 2 MB.

En la consulta jurídica solo es obligatoria la razón social. Agregue manualmente los accionistas conocidos: una persona jurídica puede tener sus propios socios o accionistas. Agregue gerentes y vincule una wallet con su titular cuando se conozca. **No aplica** y **Sin información disponible** describen la composición accionaria; ninguno constituye un resultado de búsqueda.

La consulta utiliza la misma función central de cotejo de la búsqueda individual. El tipo organiza los criterios y no restringe el listado consultado. Escritorio incluye el CSV propio, si está configurado. Un fallo de fuente, una fila no válida o un límite de coincidencias produce **Revisión incompleta**. El informe conserva las coincidencias parciales. Las repeticiones exactas usan el mismo resultado durante una ejecución, manteniendo cada fila y relación por separado. Los límites de detalle son 1.000 coincidencias por registro y 5.000 por informe.

La salida es un único PDF con identidad institucional, fecha y usuario, cobertura disponible, totales y detalle de todos los registros. Cuando el logo institucional configurado no carga, se informa el problema para poder reintentar. Los archivos de entrada no se suben como archivos a Supabase; los criterios se envían al buscador y se guarda el resultado de la ejecución en un expediente de la entidad.

## Identificación y participantes

En **Consultas**, el selector **Buscar por** ofrece identificación completa. En lotes puede elegirse el tipo **Identificación** (también se aceptan CI, NIT, Documento o Pasaporte). En clientes jurídicos se puede ingresar el documento de la entidad y el de cada participante; el nombre y el documento se revisan como criterios separados. Conserve los ceros iniciales, los espacios internos y los complementos. No se hacen coincidencias parciales por número.

En **Reportes**, cada expediente sigue contando una sola vez. Bajo su título aparecen los nombres, los documentos consultados y sus grupos; el filtro de nombre o identificación opera sobre el reporte cargado. Los mismos criterios se incluyen en el CSV del historial y en su impresión. No se copian a la tabla antigua con permisos de lectura heredados.

## Activación del historial

Antes de publicar las nuevas versiones, aplicar en **Listas Especiales** (`wncyqrhmcvgssehcufpb`) el archivo `supabase/consultas-agrupadas.sql`. Es compartido por web y escritorio y se aplica una sola vez. Conserva los registros, permisos y búsquedas individuales existentes.

La nueva tabla guarda los expedientes con acceso por entidad, estado y permiso. El guardado crea en la misma transacción una sola entrada en `busquedas`. Los nombres y las wallets del detalle no se copian a esa tabla anterior. Una falla de guardado se indica en pantalla: se puede descargar el informe y reintentar sin repetir la consulta. El permiso **Reporte** permite volver a abrir el expediente y descargar su PDF en el historial.

Comprobar con dos entidades aisladas y un usuario de reportes antes de desplegar a producción. No habilitar acceso anónimo a la nueva tabla. La versión web se entrega mediante Netlify y la versión de escritorio mediante su canal privado de actualizaciones.

Las reglas propias requieren adicionalmente `supabase/migrations/20261208003752_reglas_bf_organizacion.sql`. En Reportes se muestra el historial paginado de cambios (autor, fecha, nombre, porcentaje, criterio subsidiario y motivo). Cada guardado agrega una versión; no modifica registros anteriores. Coordinar la publicación web y escritorio antes de utilizar nuevas reglas ORG, porque el escritorio 1.2.2 no reconoce ese perfil.

Resumen de hallazgos y conclusión opcional: las consultas nuevas por nombre conservan expediente completo. Las conclusiones se guardan como versiones inmutables en listas_conclusiones, visibles para el autor del expediente y usuarios con Reporte de su entidad. Aplicar supabase/migrations/20261208185811_resumen_conclusiones.sql antes de publicar. El PDF incluye la última conclusión cargada y guardada; no incluye borradores. No se utiliza un proveedor de IA externo.

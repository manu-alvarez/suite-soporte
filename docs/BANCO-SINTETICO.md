# Suite de soporte · Banco sintético y protocolo de piloto

Fecha: 13 de diciembre de 2026. Base: commit 37d3e1d. Candidata: af98ecc (Radar L2) sobre c1cf083 (Línea Cero). Chromium 158, 375 px, movimiento reducido. Pruebas ejecutadas localmente con Playwright, sin datos reales y sin llamadas a IA.

## Resultados

| Indicador | Base | Versión revisada |
|---|---:|---:|
| Notas que entran directamente por el modo asistido (5 casos) | 0/5 | 5/5 |
| Campos de borrador sustituidos manualmente en el recorrido guionizado por caso | 3 | 0 |
| Clic adicional de análisis en Radar (cada configuración) | 1 | 0 |
| Radar contextual: suma de esperados encontrados / disponibles (se repiten datasets) | 14/20 | 14/20 |
| Radar contextual: suma de distractores incluidos (se repiten datasets) | 0 | 0 |
| Radar simple: suma de esperados encontrados / disponibles (se repiten datasets) | 19/20 | 19/20 |
| Radar simple: suma de distractores incluidos (se repiten datasets) | 9 | 9 |
| Mediana técnica del recorrido N1, script en entorno local | 289 ms | 252 ms |
| Mediana técnica de cambio de parámetros y lectura en L2, script en entorno local | 153 ms | 114 ms |

El recuento L2 procede de cinco configuraciones sobre dos datasets fijos, no de veinte incidencias independientes. La tasa de aciertos no mejora frente a la misma regla en la base. El contexto evita distractores en este banco, pero con un umbral de cinco no propone el grupo verdadero de cuatro. Conservar 10 minutos y tres tickets como ajuste inicial de estos ejemplos; revisar el umbral si un grupo esperado no aparece.

En Línea Cero se verificó la conservación literal de notas, el bloqueo previo a la aprobación, el estado Incompleto, la no atribución de una sede negada o no confirmada y la ausencia de una comprobación inventada ante negación o pregunta. En la base, el guion sustituyó manualmente título, resumen y pendientes para no confundir un preset con los datos del caso. La candidata conserva las notas tal cual en el resumen y organiza lo que pudo extraer sin esta sustitución. Son comprobaciones del flujo, no estimaciones de una tasa humana de error.

En Radar se comprobó que descartar sin motivo no escribe nada y enfoca el selector, que el motivo aparece en el grupo y en el registro solo una vez, que confirmar sigue funcionando, que cambiar de método y volver conserva la decisión, y que reiniciar vuelve al estado de demo. Todo a 375 px sin desplazamiento horizontal.

Los milisegundos miden comandos y renderizado de una ejecución local, con secuencia fija. No incluyen lectura, verificación humana ni latencia de producción, y no sustentan por sí solos un ahorro real de segundos.

## Piloto humano propuesto

- Datos: 10 casos sintéticos adicionales, revisados previamente por un técnico que no participe en la prueba. Para Radar, lotes distintos, no nuevas configuraciones de los mismos dos datasets. Incluir incidentes inexistentes, sede desconocida, duplicados y un incidente real bajo el umbral.
- Participantes: dos técnicos N1 y dos supervisores L2 si están disponibles. Alternar orden de versiones y repartir casos equivalentes para reducir el efecto de práctica. No usar datos de clientes.
- N1: cronometrar desde que la persona recibe la nota hasta que el ticket está aprobado y guardado. Registrar dato inventado, omisión crítica sin marcar, cola incorrecta y revisiones necesarias. Contar como válido un ticket incompleto cuando lo desconocido está marcado con claridad.
- L2: cronometrar desde que se muestra el lote hasta que se registra una decisión justificada. Guardar aciertos, falsos positivos, incidentes omitidos, descartes sin justificar y cambios de umbral.
- Hoja de recogida: rol, seudónimo de participante, versión, caso, orden, segundos, resultado esperado/observado, errores y motivo. Comparar medianas por rol y recuentos con denominador. No fijar todavía 35 s ni 20 s como umbrales de aprobación.

## Reproducción

Con Python y Playwright, descargue Chromium de Playwright o indique su binario mediante CHROMIUM_BIN. Prepare dos copias del repositorio de portfolio, base 37d3e1d y candidata af98ecc, con la estructura apps/ intacta.

    CHROMIUM_BIN=/ruta/a/chromium python banco.py /ruta/base /ruta/candidata
    CHROMIUM_BIN=/ruta/a/chromium python test_radar.py /ruta/candidata

El banco intercepta todas las peticiones del navegador y sirve archivos locales. Resultados detallados: resultados.json.

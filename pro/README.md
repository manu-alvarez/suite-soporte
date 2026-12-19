# Suite de Soporte · Estudio IA (piloto local)
Este piloto da persistencia al flujo Línea Cero → Radar L2. No reemplaza las demos del portfolio ni el Worker archivado. No se publica como servidor web abierto.

## Arranque
Requiere Node.js 24+; no hay npm install, servicios cloud ni cuotas. Desde la raíz:
```sh
node pro/server.mjs
```
Abre http://127.0.0.1:8787 (usa la IP, no localhost). La base SQLite queda, por defecto, bajo el directorio de datos de tu usuario, fuera del repositorio. Usa un directorio dedicado con SUITE_DATA_DIR para datos sintéticos. Cierra el servidor antes de copiar la base para una copia coherente. PORT permite elegir otro puerto local.

### Dos copilotos, un cerebro
- **Línea Cero (N1):** recupera procedimientos por servicio, síntoma o código conocido. Con un código exacto da prioridad a esa ficha sin consultar al modelo; si falta la sede pide confirmarla salvo que exista un código conocido.
- **Radar L2:** agrupa por reglas reproducibles usando sede, servicio, síntoma e intervalo de 15 minutos. Exige dos alias de puesto distintos. El copiloto sugiere una comprobación para ese patrón. Tú confirmas o descartas con un motivo.
- Ambos usan el mismo adaptador Ollama, con selección de catálogo validada por el servidor, una inferencia a la vez y fallback a reglas. No se envían notas, alias, títulos o secretos al modelo. Solo recibe hechos estructurados y las fichas recuperadas. Devuelve un identificador de ficha permitido; el servidor añade la referencia versionada. Cada recomendación enlaza con la ficha, que enlaza a documentación oficial o al protocolo propio. El modelo no genera diagnósticos libres ni ejecuta acciones.
- Arranca solo con reglas. Para activar Ollama, ejecuta previamente tu Ollama local y elige un modelo ya descargado, compatible con salidas estructuradas:
```sh
SUITE_OLLAMA_MODEL='nombre-exacto-del-modelo-local' node pro/server.mjs
```
Para un entorno sin nube, ejecuta el servicio Ollama con `OLLAMA_NO_CLOUD=1` y un modelo descargado en ese equipo. El adaptador rechaza nombres explícitamente cloud y no sustituye la política del servidor Ollama. El adaptador conecta únicamente a 127.0.0.1:11434 y no sigue redirecciones ni usa proxy. El indicador «Ollama configurado» no significa que la inferencia haya respondido: la sugerencia muestra «Ollama» solo si llega salida válida, «Reglas» si no. [Documentación de Ollama](https://docs.ollama.com/capabilities/structured-outputs).

### Base de procedimientos local
- 14 fichas iniciales para VPN Windows, Outlook, impresoras Windows y triaje L2. El catálogo vive en `knowledge/catalog.mjs`: versiona la ficha y registra la fecha de consulta de la referencia oficial, no una versión de la web de Microsoft. Las fichas son orientaciones en español, no copias de esas páginas ni diagnósticos confirmados.
- Índice [SQLite FTS5](https://sqlite.org/fts5.html) en memoria, regenerado al arrancar; no modifica la base de tickets. Busca sin tildes, por término, identificador (p. ej. `VPN_809`) o código conocido (`809`, `691`, `0x800CCC0F`). Términos simples combinados con OR y filtro opcional de servicio. No usa embeddings.
- Las búsquedas manuales y los códigos desconocidos no se envían a ningún modelo. Escribir un código en N1 solo sirve para la consulta; no se añade automáticamente al ticket. Puedes consultar la ficha local sin Internet; abrir el enlace del fabricante sí necesita conectividad.
- Antes de agregar una ficha, comprueba el procedimiento en una fuente original, asigna ID único, sube `source.version` si cambia materialmente y añade un caso de recuperación para términos o código nuevos.

## Guion reproducible de portfolio
1. Crea un ticket VPN/Norte/Tiempo de espera, puesto PC-01; consulta N1, revisa y guarda.
2. Crea un segundo ticket con la misma clasificación y puesto PC-02; Radar explica por qué los relaciona. Un ticket en Sur queda fuera.
3. Consulta L2 y confirma o descarta con motivo. Abre el historial de un ticket para ver la decisión. Actualiza la página o reinicia Node con el mismo directorio de datos y verifica ambos.
4. Escoge «En curso», «Resuelto» y «Reabrir» para ver transiciones y auditoría.
5. Con Ollama apagado, repite sin perder el flujo ni conceder accesos.

## Límites deliberados de esta versión
Un operador local, sin usuarios/roles independientes ni acceso desde otros equipos. No uses un proxy ni lo expongas al VPS. Los alias se aportan manualmente y los patrones se recalculan mientras están en ventana; una decisión guarda la evidencia de ese cálculo. Por ahora la vista muestra hasta los 200 tickets más recientes y 100 decisiones. La base documental es pequeña, de revisión editorial; no indexa documentos privados o tickets. Quedan autenticación, roles, retención y copia/restauración ensayada antes de un piloto compartido. No usar expedientes reales de terceros sin autorización. No mezclar con la demo pública.

## Pruebas
```sh
node --test worker/worker.test.mjs pilot/gateway.test.mjs pro/*.test.mjs
```
Las pruebas del adaptador simulan una respuesta válida/inválida de Ollama. Además, el flujo real del servidor funciona sin un modelo. No confundir las dos verificaciones. La batería nueva de 8 sugerencias N1 evalúa las reglas de selección y no la exactitud de Ollama. Radar tiene 12 escenarios nuevos (6 incidentes y 6 controles), sin reutilizar conjuntos anteriores: 4 detectados, 1 agrupación sin causa común, 5 controles descartados y 2 incidentes omitidos. Precisión 4/5 y cobertura 4/6 en esta muestra sintética, no métricas de producción. Se omiten el caso con un aviso fuera de los 15 minutos y el que no acredita dos puestos; coincidir en servicio, sede, síntoma y tiempo no prueba causa compartida.


Para el humo móvil en Chromium, arranca el piloto con una base vacía (por ejemplo `SUITE_DATA_DIR=$(mktemp -d) PORT=18787 node pro/server.mjs`) y ejecuta `python3 pro/browser-smoke.py` con Playwright/Chromium instalados. `CHROMIUM_BIN` permite usar un navegador alternativo; `SUITE_URL` permite usar otro puerto. La prueba crea dos tickets ficticios y confirma un patrón: no apuntarla a una base de trabajo real.

Verificación del modelo: en el Mac de prueba, Ollama 0.40.23 y `qwen3.5:2b` devolvieron códigos válidos para Línea Cero (`VPN_CODE`) y Radar (`L2_SCOPE`) con datos ficticios. El primer intento con razonamiento activado devolvió contenido vacío; se desactiva en el adaptador para esta selección acotada. Los tiempos observados en dos peticiones fueron 0,73 y 2,08 s, no un benchmark.

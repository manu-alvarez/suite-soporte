# Suite de Soporte · Estudio IA (piloto local)
Este piloto da persistencia al flujo Línea Cero → Radar L2. No reemplaza las demos del portfolio ni el Worker archivado. No se publica como servidor web abierto.

## Arranque
Requiere Node.js 24+; no hay npm install, servicios cloud ni cuotas. Desde la raíz:
```sh
node pro/server.mjs
```
Abre http://127.0.0.1:8787 (usa la IP, no localhost). La base SQLite queda, por defecto, bajo el directorio de datos de tu usuario, fuera del repositorio. Usa un directorio dedicado con SUITE_DATA_DIR para datos sintéticos. Cierra el servidor antes de copiar la base para una copia coherente. PORT permite elegir otro puerto local.

### Dos copilotos, un cerebro
- **Línea Cero (N1):** sugiere la primera comprobación del catálogo para el servicio, si el síntoma está identificado y si hay sede confirmada.
- **Radar L2:** agrupa por reglas reproducibles usando sede, servicio, síntoma e intervalo de 15 minutos. Exige dos alias de puesto distintos. El copiloto sugiere una comprobación para ese patrón. Tú confirmas o descartas con un motivo.
- Ambos usan el mismo adaptador Ollama, con selección de catálogo validada por el servidor, una inferencia a la vez y fallback a reglas. No se envían notas, alias, títulos o secretos al modelo. El catálogo incluye la comprobación que se referencia desde la interfaz, no fuentes simuladas. El modelo no genera diagnósticos libres ni ejecuta acciones.
- Arranca solo con reglas. Para activar Ollama, ejecuta previamente tu Ollama local y elige un modelo ya descargado, compatible con salidas estructuradas:
```sh
SUITE_OLLAMA_MODEL='nombre-exacto-del-modelo-local' node pro/server.mjs
```
Para un entorno sin nube, ejecuta el servicio Ollama con `OLLAMA_NO_CLOUD=1` y un modelo descargado en ese equipo. El adaptador rechaza nombres explícitamente cloud y no sustituye la política del servidor Ollama. El adaptador conecta únicamente a 127.0.0.1:11434 y no sigue redirecciones ni usa proxy. El indicador «Ollama configurado» no significa que la inferencia haya respondido: la sugerencia muestra «Ollama» solo si llega salida válida, «Reglas» si no. [Documentación de Ollama](https://docs.ollama.com/capabilities/structured-outputs).

## Guion reproducible de portfolio
1. Crea un ticket VPN/Norte/Tiempo de espera, puesto PC-01; consulta N1, revisa y guarda.
2. Crea un segundo ticket con la misma clasificación y puesto PC-02; Radar explica por qué los relaciona. Un ticket en Sur queda fuera.
3. Consulta L2 y confirma o descarta con motivo. Abre el historial de un ticket para ver la decisión. Actualiza la página o reinicia Node con el mismo directorio de datos y verifica ambos.
4. Escoge «En curso», «Resuelto» y «Reabrir» para ver transiciones y auditoría.
5. Con Ollama apagado, repite sin perder el flujo ni conceder accesos.

## Límites deliberados de esta versión
Un operador local, sin usuarios/roles independientes ni acceso desde otros equipos. No uses un proxy ni lo expongas al VPS. Los alias se aportan manualmente y los patrones se recalculan mientras están en ventana; una decisión guarda la evidencia de ese cálculo. Por ahora la vista muestra hasta los 200 tickets más recientes y 100 decisiones. El catálogo es estático y pequeño; quedan pendiente la búsqueda documental, autenticación, roles, retención y copia/restauración ensayada antes de un piloto compartido. No usar expedientes reales de terceros sin autorización. No mezclar con la demo pública.

## Pruebas
```sh
node --test worker/worker.test.mjs pilot/gateway.test.mjs pro/studio.test.mjs
```
Las pruebas del adaptador simulan una respuesta válida/inválida de Ollama. Además, el flujo real del servidor funciona sin un modelo. No confundir las dos verificaciones.


Para el humo móvil en Chromium, arranca el piloto con una base vacía (por ejemplo `SUITE_DATA_DIR=$(mktemp -d) PORT=18787 node pro/server.mjs`) y ejecuta `python3 pro/browser-smoke.py` con Playwright/Chromium instalados. `CHROMIUM_BIN` permite usar un navegador alternativo; `SUITE_URL` permite usar otro puerto. La prueba crea dos tickets ficticios y confirma un patrón: no apuntarla a una base de trabajo real.

Verificación del modelo: en el Mac de prueba, Ollama 0.40.23 y `qwen3.5:2b` devolvieron códigos válidos para Línea Cero (`VPN_CODE`) y Radar (`L2_SCOPE`) con datos ficticios. El primer intento con razonamiento activado devolvió contenido vacío; se desactiva en el adaptador para esta selección acotada. Los tiempos observados en dos peticiones fueron 0,73 y 2,08 s, no un benchmark.

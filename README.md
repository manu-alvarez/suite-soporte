# Suite de Soporte · Línea Cero y Radar L2

Proyecto de portfolio de **Manuel Álvarez** para mostrar un flujo completo de soporte IT: de las notas del técnico N1 a la agrupación supervisada de incidencias en L2. Las demos están abiertas y usan datos ficticios.

**[Abrir la centralita de la Suite](https://manuelalvarez.dev/apps/suite-soporte/)** · Menú con tres etapas: triaje en Línea Cero, correlación en Radar L2 y [Resolución](https://manuelalvarez.dev/apps/suite-soporte/resolucion/) con casos de VPN e impresión. Los [procedimientos](https://manuelalvarez.dev/apps/suite-soporte/procedimientos/) y el [recorrido guiado N1 → L2](https://manuelalvarez.dev/apps/suite-soporte/recorrido/) tienen sus propias páginas.

| Versión | Qué puedes hacer | Motor y datos |
|---|---|---|
| **Demo pública** | Aprobar tickets, confirmar o descartar agrupaciones y buscar 14 procedimientos con fuente. | Correlación por reglas y análisis de IA en la nube para dos casos ficticios de Resolución. El navegador no guarda claves. Los cambios de la simulación se pierden al recargar o cerrar. |
| **Estudio IA local** | Crear y seguir tickets con historial y consultar los copilotos N1/L2. | Node.js 24+, SQLite con FTS5, cerebro en nube para el laboratorio ficticio, con reglas de reserva. No es un servicio multiusuario ni público. |

**Laboratorio de resolución:** prueba un caso N1 de impresión y uno L2 de VPN. La demo simula diagnóstico, aprobación, cambio y verificación; si fuerzas un fallo, revierte y escala sin cerrar. El botón «Analizar con IA» consulta un Worker que solo acepta esos dos casos. Si recomienda esperar, no se puede aprobar un cambio. Tras confirmar un grupo VPN compatible, Radar puede transferirlo desde la misma pestaña; el Worker nunca recibe los tickets. La persona aprueba y el simulador ejecuta. El simulador funciona aunque la IA no esté disponible. [Alcance del agente y criterios de integración](docs/AGENTES-RESOLUCION.md).

La centralita enlaza con las demos de [Línea Cero](https://manuelalvarez.dev/apps/linea-cero/), [Radar L2](https://manuelalvarez.dev/apps/radar-l2/) y [Resolución](https://manuelalvarez.dev/apps/suite-soporte/resolucion/). Línea Cero y Radar conservan el puente de traspaso entre módulos. El sitio vive en el [repositorio del portfolio](https://github.com/manu-alvarez/manu-alvarez.github.io/tree/main/apps/suite-soporte); el Worker público solo recomienda sobre dos casos ficticios y no comparte datos con el piloto privado.

| Parte | Ubicación | Referencia archivada |
|---|---|---|
| Frontend publicado | [Portfolio y GitHub Pages](https://github.com/manu-alvarez/manu-alvarez.github.io/tree/main/apps) | Rama `main` del portfolio |
| Demo integrada | [Suite de Soporte](https://manuelalvarez.dev/apps/suite-soporte/) | `demo/` y correlación compartida en `pro/correlate.mjs` |
| Línea Cero | [Demo pública](https://manuelalvarez.dev/apps/linea-cero/) | `apps/linea-cero/` |
| Radar L2 | [Demo pública](https://manuelalvarez.dev/apps/radar-l2/) | `apps/radar-l2/` |
| Cloudflare Worker de producción | `worker/worker.mjs` | Versión activa `e4ef17b7` al exportar |
| Servidor experimental para Ollama | `pilot/` | Prototipo local; **no desplegado** |
| Pruebas y documentación | `tests/`, `docs/` | Banco sintético, móvil, audio y protocolo de piloto |

## Estudio IA · piloto local

El [Estudio IA](pro/README.md) añade una cola SQLite persistente, un Radar compartido y dos copilotos de catálogo y un laboratorio con proveedores en nube opcionales. Arranca con Node.js 24+ desde la raíz: `node pro/server.mjs` y visita `http://127.0.0.1:8787`. Es un piloto de operador único y no modifica las demos públicas ni el Worker.

## Generar la demo pública
Desde la raíz, ejecuta `node demo/build.mjs /tmp/suite-demo` y luego `python3 -m http.server 8080 --bind 127.0.0.1 --directory /tmp/suite-demo`. Se generan solo el HTML, estilos, lógica del escenario y catálogo; no se copian bases, variables de entorno ni archivos del servidor. GitHub Pages los sirve desde `apps/suite-soporte/` en el repositorio del portfolio.

## Arranque local de las demos originales

Desde la raíz, ejecuta `python3 -m http.server 8080 --bind 127.0.0.1`. Abre `http://localhost:8080/apps/linea-cero/` o `http://localhost:8080/apps/radar-l2/`. Los frontends son estáticos, con fuentes incluidas; no requieren instalar dependencias para navegar. El catálogo local enlaza solo estas dos demos. Abre ambas por la misma pestaña para probar el puente.

En local, la sugerencia de Línea Cero funciona por reglas si el Worker no acepta el origen local. No amplíes CORS en producción para hacer una prueba. La validación del Worker archivado usa un proveedor simulado y no consume cuota.

## Pruebas

- `node --test worker/worker.test.mjs pilot/gateway.test.mjs pro/*.test.mjs` (Node.js 24+).
- Las pruebas de navegador requieren Python, Playwright y Chromium. Indica el binario con `CHROMIUM_BIN=/ruta/a/chromium`, y ejecuta `python tests/test_audio.py .`, `python tests/test_mobile.py .`, `python tests/test_obsidian.py .` y `python tests/test_radar.py .`.
- El banco de comparación y sus comandos están en [docs/BANCO-SINTETICO.md](docs/BANCO-SINTETICO.md), con los resultados originales en `tests/resultados.json`. Los tiempos son de automatización, no de técnicos.

## Operación y alcance de las demos originales

- Línea Cero prepara borradores y exige la aprobación humana. Las notas libres se procesan con reglas en el navegador; nunca se envían a la IA. La IA del Worker selecciona una comprobación de catálogo para uno de tres casos ficticios (`vpn`, `mail`, `printer`).
- Radar L2 compara dos reglas y registra decisiones localmente; no crea ni notifica incidentes. El puente usa `sessionStorage`, con categorías de catálogo y sin notas de llamada. El escenario de referencia no se altera.
- El secreto `OPENROUTER_API_KEY` vive únicamente en Cloudflare. No hay un valor en este repositorio. La clave dedicada se creó con límite 0 USD y el Worker solo solicita `openrouter/free`; si falla, usa reglas. La caché y el límite local del Worker no son un control global de cuota.
- No hay CI de publicación, credenciales ni configuración automática vinculada al Worker. No sobrescribas producción partiendo del piloto Ollama. Consulta [docs/OPERACION.md](docs/OPERACION.md) antes de un despliegue.
- Sin uso de datos corporativos reales. Está preparado para un piloto sintético; quedan por medir tiempos y errores con operadores y queda pendiente validar Safari en un iPhone físico.

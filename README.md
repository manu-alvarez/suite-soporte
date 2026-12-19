# Suite de Soporte · Línea Cero y Radar L2

Proyecto de portfolio de **Manuel Álvarez** para mostrar un flujo completo de soporte IT: de las notas del técnico N1 a la agrupación supervisada de incidencias en L2. Las demos están abiertas y usan datos ficticios.

**Prueba [Línea Cero](https://manuelalvarez.dev/apps/linea-cero/) o [Radar L2](https://manuelalvarez.dev/apps/radar-l2/).** Para ver el contraste, abre Radar L2 en «VPN de una sede»: los dos métodos encuentran 4 de 4 incidencias relacionadas; el contextual evita los dos falsos positivos de la regla simple en ese escenario sintético.

Este repositorio es una copia de trabajo y recuperación; no despliega ni modifica los servicios activos.

| Parte | Ubicación | Referencia archivada |
|---|---|---|
| Frontend publicado | [Portfolio y GitHub Pages](https://github.com/manu-alvarez/manu-alvarez.github.io/tree/main/apps) | `049e67b7ce149c41f9b4b98be528a7c6c75d8d93` |
| Línea Cero | [Demo pública](https://manuelalvarez.dev/apps/linea-cero/) | `apps/linea-cero/` |
| Radar L2 | [Demo pública](https://manuelalvarez.dev/apps/radar-l2/) | `apps/radar-l2/` |
| Cloudflare Worker de producción | `worker/worker.mjs` | Versión activa `e4ef17b7` al exportar |
| Servidor experimental para Ollama | `pilot/` | Prototipo local; **no desplegado** |
| Pruebas y documentación | `tests/`, `docs/` | Banco sintético, móvil, audio y protocolo de piloto |

## Estudio IA · piloto local

El [Estudio IA](pro/README.md) añade una cola SQLite persistente, un Radar compartido y dos copilotos con Ollama local opcional. Arranca con Node.js 24+ desde la raíz: `node pro/server.mjs` y visita `http://127.0.0.1:8787`. Es un piloto de operador único y no modifica las demos públicas ni el Worker.

## Arranque local

Desde la raíz, ejecuta `python3 -m http.server 8080 --bind 127.0.0.1`. Abre `http://localhost:8080/apps/linea-cero/` o `http://localhost:8080/apps/radar-l2/`. Los frontends son estáticos, con fuentes incluidas; no requieren instalar dependencias para navegar. El catálogo local enlaza solo estas dos demos. Abre ambas por la misma pestaña para probar el puente.

En local, la sugerencia de Línea Cero funciona por reglas si el Worker no acepta el origen local. No amplíes CORS en producción para hacer una prueba. La validación del Worker archivado usa un proveedor simulado y no consume cuota.

## Pruebas

- `node --test worker/worker.test.mjs pilot/gateway.test.mjs` (Node.js 22+).
- Las pruebas de navegador requieren Python, Playwright y Chromium. Indica el binario con `CHROMIUM_BIN=/ruta/a/chromium`, y ejecuta `python tests/test_audio.py .`, `python tests/test_mobile.py .`, `python tests/test_obsidian.py .` y `python tests/test_radar.py .`.
- El banco de comparación y sus comandos están en [docs/BANCO-SINTETICO.md](docs/BANCO-SINTETICO.md), con los resultados originales en `tests/resultados.json`. Los tiempos son de automatización, no de técnicos.

## Operación y alcance

- Línea Cero prepara borradores y exige la aprobación humana. Las notas libres se procesan con reglas en el navegador; nunca se envían a la IA. La IA del Worker selecciona una comprobación de catálogo para uno de tres casos ficticios (`vpn`, `mail`, `printer`).
- Radar L2 compara dos reglas y registra decisiones localmente; no crea ni notifica incidentes. El puente usa `sessionStorage`, con categorías de catálogo y sin notas de llamada. El escenario de referencia no se altera.
- El secreto `OPENROUTER_API_KEY` vive únicamente en Cloudflare. No hay un valor en este repositorio. La clave dedicada se creó con límite 0 USD y el Worker solo solicita `openrouter/free`; si falla, usa reglas. La caché y el límite local del Worker no son un control global de cuota.
- No hay CI de publicación, credenciales ni configuración automática vinculada al Worker. No sobrescribas producción partiendo del piloto Ollama. Consulta [docs/OPERACION.md](docs/OPERACION.md) antes de un despliegue.
- Sin uso de datos corporativos reales. Está preparado para un piloto sintético; quedan por medir tiempos y errores con operadores y queda pendiente validar Safari en un iPhone físico.

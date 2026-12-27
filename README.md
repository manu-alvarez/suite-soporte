# Suite de Soporte · del ticket al cierre verificado

Proyecto de **Manuel Álvarez**. Una demo pública de soporte IT, sin cuenta y con datos ficticios. [Abrir la centralita](https://manuelalvarez.dev/apps/suite-soporte/).

| Etapa | Módulo | Qué demuestra |
|---|---|---|
| 01 · Triaje | [Línea Cero](https://manuelalvarez.dev/apps/linea-cero/) · turquesa | Convierte una llamada de prueba en un ticket; el operador lo revisa y decide si lo envía a Radar. |
| 02 · Correlación | [Radar L2](https://manuelalvarez.dev/apps/radar-l2/) · magenta | Compara correlación por servicio con contexto explicable y deja constancia de la decisión. |
| 03 · Resolución | [Resolución IA](https://manuelalvarez.dev/apps/suite-soporte/resolucion/) · ámbar | El agente analiza un caso ficticio de VPN o impresión; propone un cambio reversible o pide más evidencia. Solo se cierra tras aprobar el cambio simulado y comprobar el resultado. |

La centralita azul es solo navegación. El [recorrido guiado](https://manuelalvarez.dev/apps/suite-soporte/recorrido/) y los [procedimientos con sus fuentes](https://manuelalvarez.dev/apps/suite-soporte/procedimientos/) están separados. El sonido es opcional, se comparte entre páginas en la misma pestaña y no se reproduce automáticamente. Los bordes de la portada se iluminan en bucle. La animación se puede pausar y respeta la preferencia del dispositivo de reducir movimiento.

## Probar el recorrido completo

1. En Línea Cero abre el caso VPN, genera y aprueba el borrador. En la cola selecciona **Norte** y **Tiempo de espera del túnel** antes de enviarlo a Radar L2.
2. En la cola recibida de Radar, confirma el grupo contextual VPN compatible y elige **Enviar a Resolución**. El traspaso entre módulos se queda en la misma pestaña.
3. Pulsa **Analizar con IA**. Si propone un cambio, apruébalo, verifica y cierra. Si pide más evidencias, no habilita la aprobación. Puedes forzar una verificación fallida para comprobar la reversión.

La web no envía notas, tickets ni datos personales a la IA. Solo se consulta el identificador de uno de los dos ejemplos. Si el proveedor no está disponible, se señala que el plan procede de reglas. En ningún caso se toca un sistema real. [Arquitectura y límites](docs/AGENTES-RESOLUCION.md).

| Componente | Dónde vive |
|---|---|
| Web pública | [GitHub Pages del portfolio](https://github.com/manu-alvarez/manu-alvarez.github.io/tree/main/apps/suite-soporte); entradas en `demo/` y `apps/` |
| Worker de Resolución IA | `worker/resolution.mjs` · `wrangler.resolution.toml` · Cloudflare Workers Free |
| Worker de Línea Cero | `worker/worker.mjs` · `wrangler.n1.toml` · Cloudflare Workers Free |
| Piloto privado y prototipo | `pro/` y `pilot/` · no expuestos en el portfolio |
| Pruebas y documentación | `tests/`, `docs/` y pruebas Node distribuidas por módulo |

## Estudio IA · piloto local

El [Estudio IA](pro/README.md) añade una cola SQLite persistente, un Radar compartido y dos copilotos de catálogo y un laboratorio con proveedores en nube opcionales. Arranca con Node.js 24+ desde la raíz: `node pro/server.mjs` y visita `http://127.0.0.1:8787`. Es un piloto de operador único y no modifica las demos públicas ni el Worker.

## Generar la demo pública
Desde la raíz, prepara en un directorio temporal la misma estructura que utiliza el portfolio:

```sh
preview=$(mktemp -d)
cp -R apps "$preview/apps"
node demo/build.mjs "$preview/apps/suite-soporte"
python3 -m http.server 8080 --bind 127.0.0.1 --directory "$preview"
```

Abre `http://127.0.0.1:8080/apps/suite-soporte/`. El entorno local demuestra el respaldo por reglas; no amplíes CORS en producción para probar proveedores. El generador no copia bases, secretos ni el servidor privado.

## Arranque local de las demos originales

Desde la raíz, ejecuta `python3 -m http.server 8080 --bind 127.0.0.1`. Abre `http://localhost:8080/apps/linea-cero/` o `http://localhost:8080/apps/radar-l2/`. Los frontends son estáticos, con fuentes incluidas; no requieren instalar dependencias para navegar. El catálogo local enlaza solo estas dos demos. Abre ambas por la misma pestaña para probar el puente.

En local, la sugerencia de Línea Cero funciona por reglas si el Worker no acepta el origen local. No amplíes CORS en producción para hacer una prueba. Las pruebas locales usan dobles de proveedor y no consumen cuota; las dos pruebas en producción documentadas abajo sí fueron inferencias reales.

## Pruebas

- `node --test worker/*.test.mjs pilot/gateway.test.mjs pro/*.test.mjs` (Node.js 24+).
- Las pruebas de navegador requieren Python, Playwright y Chromium. Indica el binario con `CHROMIUM_BIN=/ruta/a/chromium`, y ejecuta `python tests/test_audio.py .`, `python tests/test_mobile.py .`, `python tests/test_obsidian.py .` y `python tests/test_radar.py .`.
- El banco de comparación y sus comandos están en [docs/BANCO-SINTETICO.md](docs/BANCO-SINTETICO.md), con los resultados originales en `tests/resultados.json`. Los tiempos son de automatización, no de técnicos.

## Operación y alcance de las demos originales

- Línea Cero prepara borradores y exige la aprobación humana. Las notas libres se procesan con reglas en el navegador; nunca se envían a la IA. La IA del Worker selecciona una comprobación de catálogo para uno de tres casos ficticios (`vpn`, `mail`, `printer`).
- Radar L2 compara dos reglas y registra decisiones localmente; no crea ni notifica incidentes. El puente usa `sessionStorage`, con categorías de catálogo y sin notas de llamada. El escenario de referencia no se altera.
- El 24/12 los dos Workers públicos usan exclusivamente Workers AI nativo, con 12 intentos al día UTC por módulo y cuotas globales persistentes independientes. OpenRouter queda desactivado; las claves antiguas no se usan. El motor local de reglas se identifica cuando no hay inferencia.
- No hay CI de publicación, credenciales ni configuración automática vinculada al Worker. No sobrescribas producción partiendo del piloto Ollama. Consulta [docs/OPERACION.md](docs/OPERACION.md) antes de un despliegue.
- Sin uso de datos corporativos reales. Está preparado para un piloto sintético; quedan por medir tiempos y errores con operadores y queda pendiente validar Safari en un iPhone físico.

## Producción verificada · 24 diciembre 2026

- Línea Cero: [Worker N1](https://suite-soporte-ia.manuelalvarezdianez.workers.dev/health), cuota persistente global, modelo fijo Llama 3.3 70B y JSON/enum, OpenRouter desactivado. Versión Cloudflare `65cc84ec-8ee6-4b71-a126-3e084a5194fa`. Una consulta real VPN devolvió `source: cloudflare-ai`, sugerencia de catálogo y contabilidad de tokens informada.
- Resolución IA: exclusivamente Workers AI, modelo Llama 3.3 70B fijo; versión `1914c99a-dc90-4107-b2fd-635c8b125fd5`. Una consulta VPN real devolvió `source: cloudflare`, plan `apply`, sin caché.
- Cuenta Workers Free ($0) comprobada; límites 12 intentos por módulo/día UTC, sin fallback a pago, 15 min de caché, y cooldown global de 60 s para N1. Las inferencias son reales, las incidencias y operaciones siguen siendo sintéticas/supervisadas. No se garantiza disponibilidad ilimitada ni acceso a sistemas de empresas. El método permite validar el razonamiento en un laboratorio publicado.
- Los endpoints rechazan origen indebido (403) y parámetros fuera de catálogo (400). Documentación técnica: [N1](docs/N1-GATE-PROPUESTA.md) y [Resolución](docs/RESOLUCION-SEGURA.md).

## IA personal de DeepSeek (27/12/2026)

Los módulos Línea Cero y Resolución IA ofrecen una acción adicional únicamente si el navegador del propietario está vinculado en [IA personal](https://manuelalvarez.dev/MSB/apps/personal-ai/). Al pulsarla, se envía al modelo DeepSeek V4.1 Flash 1214 solo la descripción fija del ejemplo sintético ya autorizado por el catálogo. Las notas libres, las ediciones del borrador, los tickets, el contenido de Radar y las credenciales de proveedor nunca se incluyen. La respuesta se acepta únicamente como JSON con un valor permitido de catálogo; cualquier error conserva el respaldo local por reglas y no cambia a otra nube. La aprobación, verificación, reversión y cierre siguen regidos por el simulador, no por el modelo. Los visitantes mantienen la ruta pública y local existentes.

# Resolución IA · cambio acotado del Worker público

Desplegado 24/12/2026, versión `1914c99a-dc90-4107-b2fd-635c8b125fd5`. Basado en c854cce5. No modifica el frontend ni el planificador privado/compartido.

- Única inferencia de este Worker: binding `AI.run` con `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (activo y compatible JSON Mode según documentación oficial). Sin OpenRouter, credenciales externas, rutas pagadas alternativas ni llamadas HTTP directas a proveedores. Ni siquiera una clave o bandera antigua activa OpenRouter. Su eventual reactivación exige revisión y aprobación explícita, con verificación de cuenta, límite, precios y coste de respuesta.
- Condición de despliegue: cuenta Workers Free comprobada por responsable del despliegue; no añadir tarjeta, plan de pago ni modelos alternativos. La cuota gratuita de Workers AI es compartida y la controla Cloudflare; la aplicación no promete que esté siempre disponible. DO mantiene las 12 admisiones máximas por día UTC, consumo antes de despachar (incluyendo errores), caché de 15 minutos, una inferencia simultánea. Se conserva `ResolutionBudget`, SQLite, nombre `global-v1` y migración `v1` exacta. La caché `plan-v2-*` no reutiliza antiguos resultados multiproveedor.
- Sólo fixtures sintéticos `print` y `vpn`, GET exacto, origen permitido del portfolio (control CORS, no autenticación), 96 tokens, temperatura 0, JSON Schema `planId=apply|observe`. Se rechazan errores, payloads no válidos y resultados de fuente/modelo no autorizados. El motor local de reglas se identifica inequívocamente como `source: rules` cuando la inferencia no está disponible. No se toca infraestructura real ni se ejecutan cambios.
- Pruebas: `node --test worker/resolution.test.mjs` (Node 22+ con SQLite), 8/8. Mocks locales y SQLite real en memoria; ninguna llamada a IA o red en esas pruebas, ninguna clave inspeccionada. Después del despliegue una prueba VPN real dio `source: cloudflare`, `planId: apply`, sin caché. `pro/cloud-planner.mjs` y `wrangler.resolution.toml` son copias byte idénticas a la base.

Fuentes oficiales:
- Modelo y esquema: https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/
- Changelog, variantes que permanecen activas: https://developers.cloudflare.com/changelog/post/2026-05-08-planned-model-deprecations/
- JSON Mode (incluye Llama -fast): https://developers.cloudflare.com/workers-ai/features/json-mode/
- Cuotas y precio: https://developers.cloudflare.com/workers-ai/platform/pricing/

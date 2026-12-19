# Agentes de resolución: alcance y pruebas de admisión

La aplicación tiene dos copilotos de recomendación (N1 Línea Cero y L2 Radar) en el piloto local. La recomendación devuelve un identificador de una ficha permitida. No llama a herramientas ni ejecuta cambios. La web pública tiene un simulador operativo, no inferencia en directo: los dos casos ejecutan en memoria una máquina de estados con aprobación, verificación, cierre, reversión simulada y escalado.

## Siguiente corte: modelo conectado al laboratorio

1. **Agente N1.** Aclara síntomas, verifica el alcance, recupera fuente y propone una acción de puesto para VPN/correo/impresión o escala. No solicita contraseñas ni códigos MFA.
2. **Agente L2.** Consume un patrón y sus evidencias estructuradas, separa coincidencia de causa y elige una comprobación. Devuelve un plan acotado y un criterio de verificación.
3. **Cerebro y contrato.** Devuelve un plan que contiene caseId, evidenceIds, procedureId, toolId y condiciones de éxito; valida todos contra el catálogo del caso. El modelo no genera comandos, destinos ni rutas ejecutables. El estado del sistema procede del resultado de la comprobación, no de la prosa del modelo.
4. **Pasarela de ejecución.** Conserva autorización por caso, clave de idempotencia, cuota y estado de cada operación. Etiqueta explícitamente reglas, modelo y simulación. Permisos de observación y modificación distintos. Si no puede comprobar el resultado, escala sin cerrar. Una reversión solo se declara si se ha ejecutado y verificado.
5. **OpenBot es opcional, no requisito.** Primero validar el cerebro en nube + herramientas del laboratorio. Añadir adaptador OpenBot solo si demuestra una ventaja comprobable y puede trabajar con un agente dedicado, sin sesiones personales, terminal general, credenciales de infraestructura ni acceso a redes internas. En público, únicamente escenarios y destinos sintéticos; la ruta privada queda separada. No conectar un agente existente de uso personal.

## Decisión de publicación

Abrir la simulación sin cuenta está permitido. Un motor de IA público necesita límite verificable de gasto, frecuencia, concurrencia y tamaño, un interruptor de parada y fallback local de reglas. No exponer Ollama del Mac ni del VPS. No abrir el acceso del público al soporte real o a datos de terceros.

Casos de aceptación: N1 resuelve lo que cabe en su alcance y escala lo demás; dos avisos simultáneos sin causa común no se tratan como caída; aprobación caducada o repetida no muta estado; fallo de comprobación impide cerrar, y el historial muestra resultado confirmado o incertidumbre. Probar primero todo con datos sintéticos.

## Piloto con cerebro en nube

En el piloto local, el laboratorio de resolución consulta Gemini → Groq (GPT-OSS 20B) → OpenRouter Free (NVIDIA Nemotron 3.5 Super VL) → reglas. El modelo gratuito queda fijado para evitar que el selector dinámico derive a un modelo que agote la salida en razonamiento. No llama a Ollama en esta ruta. El modelo solo recibe un caso de catálogo ficticio, sin texto ni datos aportados por un visitante. Selecciona entre proponer un cambio reversible o pedir más evidencia; no controla el ejecutor. El servidor escucha en loopback y las claves se suministran por variables de entorno, nunca en el navegador:

| Variable | Se necesita |
|---|---|
| SUITE_GEMINI_KEY, SUITE_GEMINI_MODEL, SUITE_GEMINI_PAID_APPROVED=1 | Proyecto dedicado con facturación autorizada y modelo exacto, compatible con salidas estructuradas. No se activa por defecto. |
| SUITE_GROQ_KEY, SUITE_GROQ_FREE_VERIFIED=1 | Clave de un proyecto cuya organización permanece en el plan gratuito. Verificarlo en la consola; el indicador local no certifica el plan. |
| SUITE_OPENROUTER_KEY, SUITE_OPENROUTER_FREE_VERIFIED=1 | Clave dedicada al router gratuito, sin modelos de pago. |

SQLite reserva de forma atómica un máximo de 25 intentos al día UTC (hasta 5 de Gemini), en el fichero cloud-quota.sqlite del directorio de datos. Cuenta antes de llamar y persiste tras reiniciar. Dos procesos que compartan el fichero comparten el límite. Sin base disponible, no salen peticiones. El piloto aún limita a una petición activa por proceso; el contador no es un tope financiero ni cubre réplicas con ficheros distintos. [Condiciones de Gemini](https://aistudio.google.com/docs/terms) requieren Paid Services para ofrecer la API a usuarios en el EEE. No se usa la cuota gratuita de Gemini en la app pública, ni se abre la API local al público. Antes de inferencia pública, hace falta pasarela con cuota persistente y una política de acceso acorde al proveedor; confirmación específica para activar cualquier ruta facturable. Las pruebas usan dobles de API, no prueban claves ni facturación.

### Publicación del laboratorio (separada del piloto privado)

El Worker `suite-soporte-resolucion` solo acepta dos casos sintéticos y
consulta exclusivamente el modelo `:free` fijado, con precios máximos cero.
Una SQLite Durable Object global limita las llamadas a 12 al día (UTC) y
reutiliza las recomendaciones válidas 15 minutos. Si la IA falla, el
simulador no pierde funciones. No publica SQLite de tickets, comandos ni
claves, ni conecta Gemini, Groq u Ollama en esta ruta.

Usar únicamente Workers Free y configurar `SUITE_OPENROUTER_KEY` como
secreto dedicado, sin saldo ni recarga automática, antes de publicar el
frontend. No reutilizar el Worker antiguo. El nuevo manifiesto es
`wrangler.resolution.toml`. Probar los casos `vpn` y `print` y confirmar
modelo, coste cero y retaguardia por reglas antes de actualizar la demo.

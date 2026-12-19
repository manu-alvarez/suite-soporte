# Agentes de resolución: alcance y pruebas de admisión

La aplicación tiene dos copilotos de recomendación (N1 Línea Cero y L2 Radar) en el piloto local. El adaptador Ollama devuelve un identificador de una ficha permitida. No llama a herramientas ni ejecuta cambios. La web pública tiene un simulador operativo, no inferencia en directo: los dos casos ejecutan en memoria una máquina de estados con aprobación, verificación, cierre, reversión simulada y escalado.

## Siguiente corte: modelo conectado al laboratorio

1. **Agente N1.** Aclara síntomas, verifica el alcance, recupera fuente y propone una acción de puesto para VPN/correo/impresión o escala. No solicita contraseñas ni códigos MFA.
2. **Agente L2.** Consume un patrón y sus evidencias estructuradas, separa coincidencia de causa y elige una comprobación. Devuelve un plan acotado y un criterio de verificación.
3. **Cerebro y contrato.** Devuelve un plan que contiene caseId, evidenceIds, procedureId, toolId y condiciones de éxito; valida todos contra el catálogo del caso. El modelo no genera comandos, destinos ni rutas ejecutables. El estado del sistema procede del resultado de la comprobación, no de la prosa del modelo.
4. **Pasarela de ejecución.** Conserva autorización por caso, clave de idempotencia, cuota y estado de cada operación. Etiqueta explícitamente reglas, modelo y simulación. Permisos de observación y modificación distintos. Si no puede comprobar el resultado, escala sin cerrar. Una reversión solo se declara si se ha ejecutado y verificado.
5. **OpenBot es opcional, no requisito.** Primero validar Ollama + herramientas del laboratorio. Añadir adaptador OpenBot solo si demuestra una ventaja comprobable y puede trabajar con un agente dedicado, sin sesiones personales, terminal general, credenciales de infraestructura ni acceso a redes internas. En público, únicamente escenarios y destinos sintéticos; la ruta privada queda separada. No conectar un agente existente de uso personal.

## Decisión de publicación

Abrir la simulación sin cuenta está permitido. Un motor de IA público necesita límite verificable de gasto, frecuencia, concurrencia y tamaño, un interruptor de parada y fallback local de reglas. No exponer Ollama del Mac ni del VPS. No abrir el acceso del público al soporte real o a datos de terceros.

Casos de aceptación: N1 resuelve lo que cabe en su alcance y escala lo demás; dos avisos simultáneos sin causa común no se tratan como caída; aprobación caducada o repetida no muta estado; fallo de comprobación impide cerrar, y el historial muestra resultado confirmado o incertidumbre. Probar primero todo con datos sintéticos.

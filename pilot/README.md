# Suite de soporte · Backend piloto de IA

No está desplegado ni conectado a las demos públicas. No tiene dependencias npm ni base de datos. Requiere Node.js 22+ y debe ejecutarse en el mismo equipo que Ollama.

- El servidor solo escucha en 127.0.0.1:8787. Ollama debe seguir en 127.0.0.1:11434.
- Definir SUITE_TOKEN como un secreto aleatorio largo en el gestor de secretos del proceso, nunca en el frontend. Definir OLLAMA_MODEL con un modelo descargado y ejecutado localmente; no configurar un modelo cloud.
- OpenRouter queda apagado por defecto. Activación explícita: ALLOW_OPENROUTER_FREE=1 y OPENROUTER_API_KEY, mediante secretos de servidor. Solo se llama a openrouter/free. No hay conversión automática a modelos de pago, reintentos, ni llamadas a OpenCode o Hugging Face.
- Arranque: node server.mjs. Endpoint POST /v1/suggest, autenticado con Authorization: Bearer y JSON exacto {"caseId":"vpn"} (vpn, mail o printer). No admite notas, usuarios ni otro texto libre. Los datos enviados al modelo proceden de ejemplos del propio código.
- La IA elige una comprobación del catálogo. La salida no modifica tickets ni decisiones; si no responde o falla, se devuelve una sugerencia por reglas. Límite local de 24 intentos de derivación al día por proceso, una petición a la vez, y caché en memoria por caso y día; no es un límite distribuido.
- Para un piloto accesible sin Tailscale en el móvil: conectar únicamente este backend (no el puerto de Ollama) a un túnel saliente protegido con Cloudflare Access y Service Auth. El servicio público debe hablar con Access desde el servidor, con sus secretos y un límite de abuso independiente antes de llegar al túnel. Primero validar una petición autorizada y otra rechazada desde fuera. No publicar ni añadir claves al JavaScript o a la URL.
- Pruebas: node --test gateway.test.mjs. Dobles locales; no gastan cuota ni prueban credenciales o disponibilidad de proveedores reales.

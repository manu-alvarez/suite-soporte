# Operación e integración futura

## Separación de entornos

- **Producción web:** los frontends se sirven desde el repositorio del portfolio, no desde este repositorio.
- **Producción IA:** Dos Workers independientes Cloudflare Free. N1 acepta tres casos de catálogo y Resolución dos. La sugerencia/plan procede de una inferencia real solo cuando se informa la fuente Cloudflare; en otro caso, reglas. El origen permitido no es autenticación.
- **Copia versionada:** este repositorio conserva el código, pruebas y documentación. Pages sirve el frontend desde el portfolio; este repositorio documenta y versiona los Workers desplegados por separado. No se conectó a Server Dev. No se tocó el servidor recuperado.
- **Piloto Ollama:** experimental. No sustituyó al Worker publicado y no requiere ni expone ningún equipo del usuario en la red.

## Mantenimiento

Al ampliar la suite, cambia el frontend y el Worker por separado con revisión y pruebas. Mantén en blanco cualquier secreto local y recupera las credenciales solo desde el gestor de secretos. No pegues claves en GitHub, notas de despliegue o URLs. Si una clave estaba en un adjunto, rota la credencial en su proveedor y revisa sus dependencias antes de desactivarla.

Después de un cambio aprobado comprueba: casos rápidos, notas libres sin tráfico de IA, revalidación al editar, traspaso de categorías ficticias, Radar 4/4 con 0 falsos positivos frente a 2 de la regla simple, descarte con motivo, silencio inicial y audio al habilitarlo.

## Integración futura en Server Dev

Si se aprueba, el primer paso sería una rama o PR dedicada que importe el archivo a un subdirectorio separado, con esta referencia de origen y sin secretos. Antes de fusionar, revisar rutas absolutas /apps/, orígenes permitidos, fuentes, política OpenRouter, permisos, almacenamiento de datos y el despliegue de Server Dev. No conectar ni desplegar automáticamente. Mantener el portfolio y su URL actual durante toda la prueba; solo cambiar el destino de producción por una decisión explícita.

import {cp, mkdir} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
if(!process.argv[2])throw new Error('Uso: node demo/build.mjs <directorio-de-salida>');
const base=resolve(dirname(fileURLToPath(import.meta.url)),'..'), out=resolve(process.argv[2]);
await mkdir(out,{recursive:true});
for(const [src,dest] of Object.entries({
  'demo/index.html':'index.html','demo/menu.css':'menu.css','demo/portada.css':'portada.css','demo/movimiento.mjs':'movimiento.mjs','demo/agente.css':'agente.css','demo/rutas.mjs':'rutas.mjs',
  'demo/resolucion/index.html':'resolucion/index.html','demo/procedimientos/index.html':'procedimientos/index.html','demo/recorrido/index.html':'recorrido/index.html',
  'demo/knowledge-ui.mjs':'knowledge-ui.mjs','demo/laboratorio.mjs':'laboratorio.mjs','demo/resolution.mjs':'resolution.mjs','demo/demo.mjs':'demo.mjs','pro/ui/studio.css':'studio.css',
  'pro/correlate.mjs':'correlate.mjs','pro/knowledge/catalog.mjs':'catalog.mjs',
  'pro/knowledge/procedimientos.txt':'procedimientos.txt'
})){await mkdir(dirname(join(out,dest)),{recursive:true});await cp(join(base,src),join(out,dest));}

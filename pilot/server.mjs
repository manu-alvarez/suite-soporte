import {createServer} from 'node:http';
import {createGateway} from './gateway.mjs';
const gateway=createGateway();
const server=createServer({requestTimeout:12000,headersTimeout:5000}, async(req,res)=>{
 try{
  if(req.method!=='POST'||req.url!=='/v1/suggest'){res.writeHead(404).end();return;}
  const chunks=[];let size=0;
  for await(const chunk of req){
   size+=chunk.length;
   if(size>192){res.writeHead(413,{'connection':'close'}).end();return;}
   chunks.push(chunk);
  }
  const headers=new Headers();
  for(const name of ['authorization','content-type'])if(typeof req.headers[name]==='string')headers.set(name,req.headers[name]);
  const response=await gateway(new Request('http://127.0.0.1/v1/suggest',{method:'POST',headers,body:Buffer.concat(chunks)}));
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
 }catch{if(!res.headersSent)res.writeHead(500);res.end();}
});
server.listen(8787,'127.0.0.1',()=>console.info('Suite Soporte · API piloto local en 127.0.0.1:8787'));

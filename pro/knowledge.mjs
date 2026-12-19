import { DatabaseSync } from 'node:sqlite';
import { catalog } from './knowledge/catalog.mjs';

export const playbook=Object.freeze(Object.fromEntries(catalog.map(({tags,codes,...entry})=>[entry.id,entry])));
const db=new DatabaseSync(':memory:');
db.exec(`CREATE VIRTUAL TABLE kb USING fts5(id, title, body, tags, service UNINDEXED, tokenize='unicode61 remove_diacritics 2');`);
const insert=db.prepare('INSERT INTO kb VALUES (?,?,?,?,?)');
for(const k of catalog)insert.run(k.id,k.title,k.text,k.tags,k.service);
const search=db.prepare('SELECT id FROM kb WHERE kb MATCH ? AND (? IS NULL OR service=?) ORDER BY bm25(kb,5,4,0.5,2),id LIMIT 8');

export const isCodeOnly=id=>catalog.some(k=>k.id===id&&k.codes.length>0);

export function exactCode(raw,service){
  if(typeof raw!=='string'||raw.length>20)return null;
  const code=raw.trim().toLowerCase();
  return catalog.find(k=>(!service||k.service===service)&&k.codes.includes(code))??null;
}
export function lookup(raw,service=null){
  if(typeof raw!=='string'||raw.length>120)return [];
  const query=raw.trim();
  const id=query.toUpperCase();
  if(Object.hasOwn(playbook,id))return !service||playbook[id].service===service?[playbook[id]]:[];
  const exact=exactCode(query,service);
  if(exact)return [playbook[exact.id]];
  const tokens=query.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.slice(0,8)??[];
  if(!tokens.length)return [];
  return search.all(tokens.map(t=>'"'+t+'"').join(' OR '),service,service).map(r=>playbook[r.id]);
}

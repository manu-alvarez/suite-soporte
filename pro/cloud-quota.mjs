import {DatabaseSync} from 'node:sqlite';

const caps=Object.freeze({gemini:5,groq:25,openrouter:25});
const TOTAL=25;
export function openCloudQuota(path,{now=Date.now}={}){
  const db=new DatabaseSync(path);
  try{
    db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=1000;
      CREATE TABLE IF NOT EXISTS cloud_quota(
        day TEXT NOT NULL, provider TEXT NOT NULL, attempts INTEGER NOT NULL CHECK(attempts>=0),
        PRIMARY KEY(day,provider)
      ) STRICT;`);
    const reserve=db.prepare(`INSERT INTO cloud_quota(day,provider,attempts) VALUES(?,?,1)
      ON CONFLICT(day,provider) DO UPDATE SET attempts=cloud_quota.attempts+1
      WHERE cloud_quota.attempts<? RETURNING attempts`);
    return {
      close:()=>db.close(),
      claim(provider){
        if(!Object.hasOwn(caps,provider))return false;
        const day=new Date(now()).toISOString().slice(0,10);
        db.exec('BEGIN IMMEDIATE');
        try{
          if(!reserve.get(day,'total',TOTAL)||!reserve.get(day,provider,caps[provider])){
            db.exec('ROLLBACK');return false;
          }
          db.exec('COMMIT');return true;
        }catch(e){db.exec('ROLLBACK');throw e;}
      }
    };
  }catch(e){db.close();throw e;}
}

import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {root,config} from '../src/config.js';

try{
  if(!process.env.DATABASE_URL)throw new Error('Falta DATABASE_URL');
  const connection=new URL(process.env.DATABASE_URL);
  const executable=process.env.PG_DUMP_PATH||[
    'C:/Program Files/PostgreSQL/18/bin/pg_dump.exe',
    'C:/Program Files/PostgreSQL/17/bin/pg_dump.exe',
  ].find(file=>fs.existsSync(file))||'pg_dump';
  const directory=path.resolve(root,'../.local-backups');
  fs.mkdirSync(directory,{recursive:true});
  const file=path.join(directory,`antes-reducir-alcance-${new Date().toISOString().replaceAll(':','-')}.dump`);
  const env={...process.env,PGHOST:connection.hostname,PGPORT:connection.port||'5432',
    PGUSER:decodeURIComponent(connection.username),PGPASSWORD:decodeURIComponent(connection.password),
    PGDATABASE:decodeURIComponent(connection.pathname.slice(1)),
    PGSSLMODE:process.env.DB_SSL==='false'?'disable':process.env.DB_SSL_REJECT_UNAUTHORIZED==='false'?'require':'verify-full',
    PGCONNECT_TIMEOUT:'15',...(process.env.DB_CA_FILE?{PGSSLROOTCERT:process.env.DB_CA_FILE}:{})};
  const result=spawnSync(executable,['--no-password','--format=custom','--schema='+config.schema,'--file='+file],{env,encoding:'utf8',timeout:180000,windowsHide:true});
  if(result.error||result.status!==0){
    // No registrar stderr: puede contener información de conexión.
    if(fs.existsSync(file))fs.unlinkSync(file);
    throw new Error(`No se completó el respaldo (${result.error?.code||result.status})`);
  }
  const restore=path.join(path.dirname(executable),process.platform==='win32'?'pg_restore.exe':'pg_restore');
  const check=spawnSync(fs.existsSync(restore)?restore:'pg_restore',['--list',file],{encoding:'utf8',windowsHide:true});
  if(check.error||check.status!==0)throw new Error('El respaldo no superó la comprobación del archivo');
  console.log(JSON.stringify({backup:file,bytes:fs.statSync(file).size,archiveVerified:true}));
}catch(error){console.error(error.message);process.exitCode=1;}

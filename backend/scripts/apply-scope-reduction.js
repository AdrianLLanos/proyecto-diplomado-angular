import {pool,quote} from '../src/db.js';
import {loadMigrations,migrate} from '../src/migrations.js';
import {config} from '../src/config.js';

// Verifica dentro de la misma transacción que la reducción no cambia registros
// de identidad ni del flujo radiográfico, antes de confirmar los DROP TABLE.
const protectedTables=['usuarios','usuarios_empresas','roles','roles_modelos','empresas',
  'pacientes_odontologos','solicitudes_radiografias','radiografias',
  'accesos_radiografias','eventos_radiografias','notificaciones_radiografias',
  'archivos','sesiones_revocadas','restablecimientos_contrasena'];
async function fingerprints(client){
  const result={};
  for(const table of protectedTables){
    const {rows}=await client.query(`SELECT count(*)::int AS total,md5(COALESCE(string_agg(value,E'\n' ORDER BY value),'')) AS fingerprint FROM (SELECT row_to_json(t)::text AS value FROM ${quote(config.schema)}.${quote(table)} t) records`);
    result[table]=rows[0];
  }
  return result;
}

try{
  const migrations=await loadMigrations(new URL('../../database/',import.meta.url));
  const existing=(await pool.query('SELECT nombre FROM migraciones_node')).rows.map(r=>r.nombre);
  const pending=migrations.filter(m=>!existing.includes(m.name));
  if(pending.some(m=>m.name!=='11-reducir-alcance-pacientes-radiografias.sql'))throw new Error('Hay otras migraciones pendientes; revisa el estado antes de reducir el alcance');
  const guardedPool={connect:async()=>{
    const client=await pool.connect();
    let before;
    return {
      query:async(sql,params)=>{
        // Se adquiere el bloqueo antes de tomar el estado de referencia.
        const result=await client.query(sql==='COMMIT'?'SELECT 1':sql,params);
        if(sql==='SELECT pg_advisory_xact_lock(684271905)')before=await fingerprints(client);
        if(sql==='COMMIT'){
          const after=await fingerprints(client);
          if(JSON.stringify(before)!==JSON.stringify(after))throw new Error('Cambió un registro protegido; se canceló la reducción');
          return client.query('COMMIT');
        }
        return result;
      },
      release:()=>client.release(),
    };
  }};
  await migrate(guardedPool,migrations);
  console.log('Verificado: los registros de usuarios y radiografías se conservaron íntegros.');
}catch(error){console.error('No se aplicó la reducción:',error.code||error.message);process.exitCode=1;}
finally{await pool.end();}

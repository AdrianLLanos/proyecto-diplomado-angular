import {pool} from '../src/db.js';
import {config} from '../src/config.js';

try {
  const tables=await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema=$1 AND table_type='BASE TABLE' ORDER BY table_name",[config.schema]);
  const counts={};
  for(const {table_name} of tables.rows){
    const result=await pool.query(`SELECT count(*)::int AS total FROM "${config.schema}"."${table_name.replaceAll('"','""')}"`);
    counts[table_name]=result.rows[0].total;
  }
  console.log(JSON.stringify({schema:config.schema,tables:counts},null,2));
  if(counts.migraciones_node!==undefined){
    const result=await pool.query('SELECT nombre FROM migraciones_node ORDER BY nombre');
    console.log(JSON.stringify({migrations:result.rows.map(row=>row.nombre)}));
  }
}catch(error){console.error('No se pudo inspeccionar la base:',error.code||error.name);process.exitCode=1;}
finally{await pool.end();}

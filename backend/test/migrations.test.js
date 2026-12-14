import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {loadMigrations,migrate} from '../src/migrations.js';
test('migraciones: instalación, repetición, checksum y rollback',async()=>{
 const db=new PGlite();
 const query=async(sql,params)=>params?db.query(sql,params):(await db.exec(sql)).at(-1);
 const pool={connect:async()=>({query,release(){}})};
 const options={log(){}};
 try {
  const migrations=await loadMigrations(new URL('../../database/',import.meta.url));
  assert.equal(migrations.length,12);
  const reductionIndex=migrations.findIndex(m=>m.name.startsWith('11-'));
  const beforeReduction=migrations.slice(0,reductionIndex),throughReduction=migrations.slice(0,reductionIndex+1);
  await migrate(pool,migrations,{...options,status:true});
  assert.equal((await db.query("SELECT to_regclass('usuarios') AS name")).rows[0].name,null);
  assert.equal(await migrate(pool,beforeReduction,options),9);
  // Simula una instalación previa con datos que deben sobrevivir a la reducción.
  await db.exec(`INSERT INTO usuarios(id,empresa_id,nombre,correo,contrasena) VALUES(900,1,'Registro sintético','migration@example.test','hash-de-prueba');
    INSERT INTO departamentos_hospitalarios(id,empresa_id,nombre) VALUES(900,1,'Departamento sintético');
    INSERT INTO detalles_medicos(usuario_id,departamento_hospitalario_id,especialidad) VALUES(900,900,'Odontología');
    INSERT INTO solicitudes_radiografias(id,empresa_id,paciente_id,odontologo_id,tipo) VALUES(900,1,900,900,'Prueba');
    INSERT INTO radiografias(solicitud_id,nombre,tipo,tamano,storage_path) VALUES(900,'prueba.png','image/png',10,'prueba/conservar.png');
    INSERT INTO eventos_radiografias(empresa_id,solicitud_id,paciente_id,actor,evento) VALUES(1,900,900,'Prueba','Conservar');`);
  // Una dependencia inesperada impide el DROP y revierte también las eliminaciones anteriores.
  await db.exec('CREATE VIEW agenda_dependiente AS SELECT id FROM citas_pacientes');
  await assert.rejects(migrate(pool,throughReduction,options));
  assert.equal((await db.query("SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name='detalles_medicos' AND column_name='departamento_hospitalario_id'")).rows[0].n,1);
  await db.exec('DROP VIEW agenda_dependiente');
  assert.equal(await migrate(pool,throughReduction,options),1);
  assert.equal((await db.query('SELECT storage_path FROM radiografias WHERE solicitud_id=900')).rows[0].storage_path,'prueba/conservar.png');
  assert.equal((await db.query('SELECT especialidad FROM detalles_medicos WHERE usuario_id=900')).rows[0].especialidad,'Odontología');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM eventos_radiografias WHERE solicitud_id=900')).rows[0].n,1);
  const removed=['antecedentes_pacientes','recetas','departamentos_hospitalarios','informes_laboratorio','plantillas_informes_laboratorio','cuentas_contables','facturas','detalles_facturas','pagos','seguros','monedas','impuestos','campanas_correo','registros_campanas_correo','plantillas_correo','campanas_sms','registros_campanas_sms','plantillas_sms','proveedores_sms','entregas_campanas','paginas_publicas','mensajes_contacto','citas_pacientes','horarios_medicos'];
  const remaining=(await db.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'")).rows.map(r=>r.table_name);
  assert.deepEqual(remaining.filter(name=>removed.includes(name)),[]);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM permisos WHERE nombre ~ '^(citas|horarios|recetas|antecedentes|campanas-correo|campanas-sms|paginas|contactos)\\.'")).rows[0].n,0);
  assert.equal(await migrate(pool,migrations,options),2);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM fichas_odontologicas')).rows[0].n,0);
  assert.equal((await db.query('SELECT ficha_id FROM solicitudes_radiografias WHERE id=900')).rows[0].ficha_id,null);
  const legacy=(await db.query('SELECT nombre,apellido_paterno,apellido_materno FROM usuarios WHERE id=900')).rows[0];
  assert.deepEqual(legacy,{nombre:'Registro sintético',apellido_paterno:'',apellido_materno:''});
  assert.equal(await migrate(pool,migrations,options),0);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM empresas')).rows[0].n,1);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM roles')).rows[0].n,4);
  await assert.rejects(migrate(pool,[{...migrations[0],checksum:'alterado'}],options),/cambió/);
  await assert.rejects(migrate(pool,[{name:'04-fallo.sql',checksum:'test',sql:'CREATE TABLE temporal_prueba(id INT); SELECT * FROM no_existe;'}],options));
  assert.equal((await db.query("SELECT to_regclass('temporal_prueba') AS name")).rows[0].name,null);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM migraciones_node')).rows[0].n,12);
 } finally {await db.close();}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {fixture} from './fixture.js';

test('fichas odontológicas: registro atómico, historial y acceso clínico',async t=>{
  const f=await fixture();
  try{
    const {createApp}=await import('../src/app.js');const app=createApp();
    const login=async correo=>{const r=await request(app).post('/api/login').send({correo,contrasena:'Testing-only-123!'});assert.equal(r.status,200,JSON.stringify(r.body));return r.body.token;};
    const admin=await login('admin@example.test');
    const auth=(method,path,token=admin)=>request(app)[method](path).set('Authorization','Bearer '+token);
    const create=async(key,correo)=>{const r=await auth('post','/api/v1/'+key).send({nombre:'Registro sintético de prueba',correo,contrasena:'Testing-only-123!',estado:'1'});assert.equal(r.status,201,JSON.stringify(r.body));return r.body.id;};
    const doctor=await create('odontologos','dental-doctor@example.test'),other=await create('odontologos','dental-other@example.test');
    const token=await login('dental-doctor@example.test'),otherToken=await login('dental-other@example.test');
    const record={fecha_atencion:'2026-12-13',antecedentes_personales:'Antecedente sintético',antecedentes_familiares:'Registro familiar sintético',motivo_consulta:'Consulta sintética',labios:'Observación de prueba',vestibulos:'Observación de prueba',lengua:'Observación de prueba',encias:'Observación gingival sintética',paladar:'Observación de prueba',atm:'Observación de prueba',piso_boca:'Observación de prueba',carrillos:'Observación de prueba',oclusion:'Observación de prueba',pedido_radiografia:'Panorámica de prueba'};
    let patient,first;
    await t.test('el odontólogo registra paciente, ficha y solicitud en una transacción',async()=>{
      const r=await auth('post','/api/v1/pacientes',token).send({nombre:'Paciente dental sintético',correo:'dental-patient@example.test',estado:'1',ficha_odontologica:record});
      assert.equal(r.status,201,JSON.stringify(r.body));patient=r.body.id;first=r.body.ficha_id;assert(r.body.solicitud_id);
      const stored=(await f.query('SELECT * FROM fichas_odontologicas WHERE id=$1',[first])).rows[0];
      assert.equal(String(stored.paciente_id),String(patient));assert.equal(String(stored.odontologo_id),String(doctor));assert.equal(stored.encias,record.encias);
      const radiograph=(await f.query('SELECT ficha_id,odontologo_id,tipo,estado FROM solicitudes_radiografias WHERE id=$1',[r.body.solicitud_id])).rows[0];
      assert.equal(String(radiograph.ficha_id),String(first));assert.equal(radiograph.tipo,record.pedido_radiografia);assert.equal(radiograph.estado,'Pendiente');
      assert.equal((await f.query('SELECT 1 FROM pacientes_odontologos WHERE paciente_id=$1 AND odontologo_id=$2',[patient,doctor])).rowCount,1);
    });
    const path=()=>'/api/v1/pacientes/'+patient+'/fichas';
    await t.test('una segunda atención conserva la ficha anterior y editar el contacto no crea fichas',async()=>{
      const next=await auth('post',path(),token).send({fecha_atencion:'2026-12-14',motivo_consulta:'Segunda atención sintética'});assert.equal(next.status,201,JSON.stringify(next.body));
      const listing=await auth('get',path(),token);assert.equal(listing.status,200);assert.equal(listing.body.rows.length,2);
      assert.equal(listing.body.rows[0].fecha_atencion,'2026-12-14');assert.equal(listing.body.rows[1].fecha_atencion,'2026-12-13');
      assert.equal(listing.body.rows[0].motivo_consulta,'Segunda atención sintética');assert.equal(listing.body.rows[1].motivo_consulta,record.motivo_consulta);assert.equal(listing.body.rows[1].solicitudes[0].tipo,record.pedido_radiografia);
      assert.equal((await auth('put','/api/v1/pacientes/'+patient,token).send({telefono:'70000000'})).status,200);
      assert.equal((await f.query('SELECT count(*)::int AS n FROM fichas_odontologicas WHERE paciente_id=$1',[patient])).rows[0].n,2);
      await assert.rejects(f.query("UPDATE fichas_odontologicas SET motivo_consulta='sobrescrito' WHERE id=$1",[first]),/historial/);
    });
    await t.test('se rechazan datos inválidos y no queda un paciente guardado parcialmente',async()=>{
      for(const ficha of [{fecha_atencion:'2026-02-30',motivo_consulta:'Prueba'},{motivo_consulta:'x'.repeat(2001)},{motivo_consulta:'Prueba',odontologo_id:other},{}]){
        const r=await auth('post','/api/v1/pacientes',token).send({nombre:'No debe persistir',correo:'dental-invalid@example.test',ficha_odontologica:ficha});assert.equal(r.status,422,JSON.stringify(r.body));
      }
      assert.equal((await f.query("SELECT 1 FROM usuarios WHERE correo='dental-invalid@example.test'")).rowCount,0);
      const before=(await f.query('SELECT count(*)::int AS n FROM fichas_odontologicas')).rows[0].n;
      assert.equal((await auth('post',path(),token).send({motivo_consulta:'Rechazada',pedido_radiografia:'x'.repeat(151)})).status,422);
      assert.equal((await f.query('SELECT count(*)::int AS n FROM fichas_odontologicas')).rows[0].n,before);
    });
    await t.test('un fallo al insertar la ficha revierte también el paciente y su asignación',async()=>{
      await f.db.exec("CREATE FUNCTION fallo_ficha_prueba() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Fallo sintético de ficha'; END; $$; CREATE TRIGGER fallo_ficha_prueba BEFORE INSERT ON fichas_odontologicas FOR EACH ROW EXECUTE FUNCTION fallo_ficha_prueba();");
      try{
        const result=await auth('post','/api/v1/pacientes',token).send({nombre:'Paciente para rollback',correo:'dental-rollback@example.test',ficha_odontologica:{motivo_consulta:'Fallo sintético'}});
        assert.equal(result.status,500);assert.equal((await f.query("SELECT 1 FROM usuarios WHERE correo='dental-rollback@example.test'")).rowCount,0);
      }finally{await f.db.exec('DROP TRIGGER fallo_ficha_prueba ON fichas_odontologicas; DROP FUNCTION fallo_ficha_prueba();');}
    });
    await t.test('solo el personal autorizado accede a pacientes asignados y de su clínica',async()=>{
      assert.equal((await auth('get',path(),otherToken)).status,404);
      assert.equal((await auth('post',path(),otherToken).send({motivo_consulta:'No autorizado'})).status,404);
      assert.equal((await auth('get',path(),token).set('X-Company-ID','999')).status,403);
      assert.equal((await auth('get',path())).status,200);
      assert.equal((await auth('post',path()).send({motivo_consulta:'Administrador sin rol odontólogo'})).status,403);
      const receiver=await create('cuentas','dental-reception@example.test');
      await f.query("INSERT INTO roles_modelos(rol_id,tipo_modelo,modelo_id) SELECT id,'User',$1 FROM roles WHERE nombre='Receptionist'",[receiver]);
      const receiverToken=await login('dental-reception@example.test');assert.equal((await auth('get',path(),receiverToken)).status,403);
      await f.query('DELETE FROM pacientes_odontologos WHERE paciente_id=$1 AND odontologo_id=$2',[patient,doctor]);
      assert.equal((await auth('get',path(),token)).status,404);
      assert.equal((await auth('post',path(),token).send({motivo_consulta:'Acceso retirado'})).status,404);
    });
  }finally{await f.pool.end();}
});

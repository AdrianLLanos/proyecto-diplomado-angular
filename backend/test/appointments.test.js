import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {fixture} from './fixture.js';

test('citas: reserva, consulta propia, reprogramación, cancelación y conflictos',async t=>{
 const f=await fixture();
 try{
  const {createApp}=await import('../src/app.js');const app=createApp();
  const login=async correo=>{
   const r=await request(app).post('/api/v1/login').send({correo,contrasena:'Testing-only-123!'});assert.equal(r.status,200,JSON.stringify(r.body));return r.body.token;
  };
  const admin=await login('admin@example.test');
  const auth=(method,path,token=admin)=>request(app)[method]('/api/v1'+path).set('Authorization','Bearer '+token);
  const create=async(resource,correo)=>{
   const r=await auth('post','/'+resource).send({nombre:'Cuenta sintética de citas',correo,contrasena:'Testing-only-123!',estado:'1'});assert.equal(r.status,201,JSON.stringify(r.body));return r.body.id;
  };
  const doctor=await create('odontologos','appointments-doctor@example.test'),otherDoctor=await create('odontologos','appointments-other-doctor@example.test');
  const patient=await create('pacientes','appointments-patient@example.test'),other=await create('pacientes','appointments-other@example.test');
  for(const p of [patient,other])for(const d of [doctor,otherDoctor])assert.equal((await auth('post','/patient-assignments').send({paciente_id:p,odontologo_id:d})).status,201);
  const token=await login('appointments-patient@example.test'),otherToken=await login('appointments-other@example.test'),doctorToken=await login('appointments-doctor@example.test'),otherDoctorToken=await login('appointments-other-doctor@example.test');
  const base={odontologo_id:doctor,fecha_cita:'2031-05-20',hora_inicio:'09:00',hora_fin:'09:30',motivo_consulta:'Control sintético'};
  const book=(body={},who=token)=>auth('post','/appointments',who).send({...base,...body});
  let id,otherId;
  await t.test('el paciente reserva y consulta solo sus citas; opciones según perfil',async()=>{
   const options=await auth('get','/appointment-options',token);assert.equal(options.status,200);assert.deepEqual(options.body.patients.map(p=>p.id),[patient]);assert.equal(options.body.doctors.length,2);
   const doctorOptions=await auth('get','/appointment-options',doctorToken);assert.deepEqual(doctorOptions.body.doctors.map(d=>d.id),[doctor]);
   const created=await book();assert.equal(created.status,201,JSON.stringify(created.body));id=created.body.id;
   const record=await auth('get','/appointments/'+id,token);assert.equal(record.status,200);assert.equal(record.body.fecha_cita,base.fecha_cita);assert.equal(record.body.numero_turno,1);assert.equal(record.body.paciente_id,patient);
   assert.equal((await auth('get','/appointments',token)).body.total,1);
   assert.equal((await auth('get','/appointments',otherToken)).body.total,0);
   assert.equal((await auth('get','/appointments/'+id,otherToken)).status,404);
   assert.equal((await auth('get','/appointments/'+id,otherDoctorToken)).status,404);
   assert.equal((await auth('get','/appointments/'+id,doctorToken)).status,200);
   assert.equal((await book({paciente_id:other})).status,403);
   assert.equal((await auth('get','/appointments',token).set('X-Company-ID','999')).status,403);
  });
  await t.test('rechaza cruces por odontólogo y por paciente; permite horas consecutivas',async()=>{
   assert.equal((await book({hora_inicio:'09:15',hora_fin:'09:45'},otherToken)).status,409);
   assert.equal((await book({odontologo_id:otherDoctor,hora_inicio:'09:15',hora_fin:'09:45'})).status,409);
   const r=await book({hora_inicio:'09:30',hora_fin:'10:00'},otherToken);assert.equal(r.status,201,JSON.stringify(r.body));otherId=r.body.id;
   assert.equal((await auth('get','/appointments/'+otherId)).body.numero_turno,2);
   assert.equal((await auth('get','/appointments?fecha=2031-05-21',token)).body.total,0);
  });
  await t.test('reprograma con control de propiedad y conserva el turno',async()=>{
   assert.equal((await auth('put','/appointments/'+id,otherToken).send({...base,hora_inicio:'10:00',hora_fin:'10:30'})).status,404);
   assert.equal((await auth('put','/appointments/'+id,token).send({...base,hora_inicio:'09:45',hora_fin:'10:15'})).status,409);
   assert.equal((await auth('put','/appointments/'+id,token).send({...base,hora_inicio:'10:00',hora_fin:'10:30'})).status,200);
   const own=(await auth('get','/appointments/'+id,token)).body;assert.equal(own.hora_inicio,'10:00:00');assert.equal(own.numero_turno,1);
   assert.equal((await auth('put','/appointments/'+id,token).send({...base,paciente_id:other})).status,403);
   assert.equal((await auth('put','/appointments/'+id,doctorToken).send({...base,odontologo_id:otherDoctor})).status,403);
  });
  await t.test('cancelar libera el horario y conserva el registro',async()=>{
   assert.equal((await auth('post','/appointments/'+id+'/cancel',otherToken).send({})).status,404);
   assert.equal((await auth('post','/appointments/'+id+'/cancel',token).send({})).status,200);
   assert.equal((await auth('get','/appointments/'+id,token)).body.estado,'Cancelada');
   assert.equal((await auth('get','/appointments?estado=Cancelada',token)).body.total,1);
   assert.equal((await auth('put','/appointments/'+id,token).send(base)).status,409);
   const r=await book({hora_inicio:'10:00',hora_fin:'10:30'});assert.equal(r.status,201);assert.equal((await auth('get','/appointments/'+r.body.id,token)).body.numero_turno,3);
   assert.equal((await auth('delete','/appointments/'+id,token)).status,404);
   assert.equal((await auth('delete','/pacientes/'+patient,token)).status,403);
  });
  await t.test('valida fechas, horas, participantes y campos protegidos',async()=>{
   for(const body of [{fecha_cita:'2031-02-30'},{fecha_cita:'2020-01-01'},{hora_inicio:'25:00'},{hora_fin:'08:00'},{motivo_consulta:'a'.repeat(2001)},{estado:'Cancelada'},{empresa_id:999},{numero_turno:1}])assert.equal((await book(body)).status,422,JSON.stringify(body).slice(0,100));
   const unassigned=await create('odontologos','appointments-unassigned@example.test');assert.equal((await book({odontologo_id:unassigned})).status,403);
   assert.equal((await auth('post','/appointments',doctorToken).send({...base,paciente_id:patient,odontologo_id:otherDoctor})).status,403);
   assert.equal((await request(app).get('/api/v1/appointments')).status,401);
  });
  await t.test('peticiones simultáneas no producen reservas superpuestas',async()=>{
   const results=await Promise.all([book({fecha_cita:'2031-05-22'}),book({fecha_cita:'2031-05-22'},otherToken)]);
   assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
  });
  await t.test('el administrador y el odontólogo gestionan citas autorizadas',async()=>{
   assert.equal((await auth('put','/appointments/'+otherId,doctorToken).send({...base,paciente_id:other,hora_inicio:'11:00',hora_fin:'11:30'})).status,200);
   assert.equal((await auth('post','/appointments/'+otherId+'/cancel').send({})).status,200);
   const role=(await f.query("SELECT id FROM roles WHERE nombre='Patient'")).rows[0].id;
   const permissions=(await f.query("SELECT id FROM permisos WHERE nombre IN ('perfil.read','perfil.update','radiografias.read','citas.read','citas.create','citas.update')")).rows.map(p=>p.id);
   assert.equal((await auth('put','/roles/'+role).send({permisos:permissions})).status,200);
  });
 }finally{await f.pool.end();}
});

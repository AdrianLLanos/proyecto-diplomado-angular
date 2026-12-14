import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {fixture} from './fixture.js';

test('paciente: acceso personal, radiografías propias y límites de permisos',async t=>{
 const f=await fixture();
 try{
  const {createApp}=await import('../src/app.js');const app=createApp();
  const login=async(correo,contrasena='Testing-only-123!')=>{
   const r=await request(app).post('/api/v1/login').send({correo,contrasena});assert.equal(r.status,200,JSON.stringify(r.body));return r.body.token;
  };
  const admin=await login('admin@example.test');
  const auth=(method,path,token=admin)=>request(app)[method]('/api/v1'+path).set('Authorization','Bearer '+token);
  const create=async(resource,correo)=>{
   const r=await auth('post','/'+resource).send({nombre:'Registro sintético',correo,contrasena:'Testing-only-123!',estado:'1'});
   assert.equal(r.status,201,JSON.stringify(r.body));return r.body.id;
  };
  const doctor=await create('odontologos','patient-access-doctor@example.test');
  const patient=await create('pacientes','patient-access@example.test');
  const other=await create('pacientes','patient-other@example.test');
  const token=await login('patient-access@example.test'),otherToken=await login('patient-other@example.test');
  const doctorToken=await login('patient-access-doctor@example.test');
  let study,otherStudy;
  await t.test('el rol habilita inicio de sesión, perfil y catálogo sin módulos clínicos',async()=>{
   const session=await auth('get','/session',token);assert.equal(session.status,200);assert.deepEqual(session.body.user.roles,['Patient']);
   assert.deepEqual(session.body.user.permissions.sort(),['citas.create','citas.read','citas.update','perfil.read','perfil.update','radiografias.read']);
   assert.equal((await auth('get','/profile',token)).body.id,patient);
   assert.deepEqual((await auth('get','/catalog',token)).body,[]);
   assert.deepEqual((await auth('get','/dashboard',token)).body,{metrics:[]});
   for(const path of ['/pacientes','/pacientes/'+other,'/cuentas','/roles','/settings','/lookups/medicos','/pacientes/'+patient+'/fichas'])
    assert.equal((await auth('get',path,token)).status,403,path);
  });
  await t.test('puede modificar su perfil y no darse de baja ni asignarse roles',async()=>{
   const profile=(await auth('get','/profile',token)).body;
   assert.equal((await auth('put','/profile',token).send({...profile,apellido_paterno:'Personal',telefono:'70000000'})).status,200);
   assert.equal((await auth('get','/profile',token)).body.apellido_paterno,'Personal');
   for(const extra of [{estado:'0'},{roles:['Super Admin']},{empresa_id:999},{ficha_odontologica:{motivo_consulta:'Alterar'}}])
    assert.equal((await auth('put','/profile',token).send({...profile,...extra})).status,403);
   assert.equal((await auth('put','/pacientes/'+other,token).send({nombre:'Alterado'})).status,403);
   assert.equal((await auth('delete','/pacientes/'+patient,token)).status,403);
   assert.equal((await auth('put','/users/'+patient+'/access',token).send({roles:['1']})).status,403);
   assert.equal((await auth('get','/session',token).set('X-Company-ID','999')).status,403);
  });
  await t.test('solo el administrador establece la contraseña inicial del paciente',async()=>{
   assert.equal((await auth('post','/pacientes',doctorToken).send({nombre:'Sin acceso',correo:'doctor-password@example.test',contrasena:'Testing-only-123!'})).status,403);
   assert.equal((await auth('put','/pacientes/'+patient).send({contrasena:'Corta-123'})).status,422);
   const fields=(await auth('get','/catalog')).body.find(m=>m.key==='pacientes').fields;
   assert(fields.some(f=>f.name==='contrasena'));
   const doctorFields=(await auth('get','/catalog',doctorToken)).body.find(m=>m.key==='pacientes').fields;
   assert(!doctorFields.some(f=>f.name==='contrasena'));
  });
  await t.test('consulta exclusivamente sus solicitudes aunque filtre otro paciente',async()=>{
   for(const id of [patient,other]){
    assert.equal((await auth('post','/patient-assignments').send({paciente_id:id,odontologo_id:doctor})).status,201);
    const r=await auth('post','/radiographs',doctorToken).send({paciente_id:id,tipo:'Panorámica sintética'});assert.equal(r.status,201);if(id===patient)study=r.body.id;else otherStudy=r.body.id;
   }
   const rows=(await auth('get','/radiographs',token)).body.rows;assert.equal(rows.length,1);assert.equal(rows[0].id,study);
   assert.equal((await auth('get','/radiographs?paciente='+other,token)).body.total,0);
   assert.equal((await auth('get','/radiographs/'+otherStudy+'/file',token)).status,404);
   assert.equal((await auth('get','/radiographs/'+study+'/file',otherToken)).status,404);
   for(const action of ['access','cancel','revoke'])assert.equal((await auth('post','/radiographs/'+study+'/'+action,token).send({})).status,403);
   assert.equal((await auth('post','/radiographs',token).send({paciente_id:patient,tipo:'No autorizado'})).status,403);
   assert.equal((await auth('get','/radiography-audit',token)).status,403);
  });
  await t.test('recibe aviso y descarga su radiografía incluso si cambia la asignación',async()=>{
   const link=await auth('post','/radiographs/'+study+'/access',doctorToken).send({});assert.equal(link.status,201);
   const upload=await request(app).post('/api/v1/external/radiographs/upload').field('token',new URL(link.body.url).hash.slice(1)).attach('file',Buffer.from('%PDF-1.4\nprueba paciente\n%%EOF'),'estudio.pdf');assert.equal(upload.status,201,JSON.stringify(upload.body));
   const file=await auth('get','/radiographs/'+study+'/file?download=1',token);assert.equal(file.status,200);assert.match(file.headers['content-disposition'],/attachment/);
   const notifications=(await auth('get','/radiography-notifications',token)).body;assert.equal(notifications.length,1);assert.equal(notifications[0].solicitud_id,study);
   assert.equal((await auth('post','/radiography-notifications/'+notifications[0].id+'/read',otherToken).send({})).status,404);
   assert.equal((await auth('post','/radiography-notifications/'+notifications[0].id+'/read',token).send({})).status,200);
   assert.equal((await auth('delete','/patient-assignments/'+patient+'/'+doctor)).status,200);
   assert.equal((await auth('get','/radiographs/'+study+'/file',token)).status,200);
   assert.equal((await auth('get','/radiographs/'+study+'/file',doctorToken)).status,404);
  });
  await t.test('los permisos directos no elevan al paciente y el administrador conserva la asignación de roles',async()=>{
   await f.query("INSERT INTO permisos_modelos(permiso_id,tipo_modelo,modelo_id) SELECT id,'User',$1 FROM permisos WHERE nombre IN ('pacientes.delete','radiografias.update','usuarios.read')",[patient]);
   assert.equal((await auth('delete','/pacientes/'+patient,token)).status,403);
   assert.equal((await auth('get','/cuentas',token)).status,403);
   assert.equal((await auth('post','/radiographs/'+study+'/access',token).send({})).status,403);
   const roles=(await auth('get','/roles')).body.roles,patientRole=roles.find(r=>r.nombre==='Patient');
   assert.equal((await auth('put','/users/'+patient+'/access').send({roles:[patientRole.id]})).status,200);
   const forbidden=(await f.query("SELECT id FROM permisos WHERE nombre='pacientes.delete'")).rows[0].id;
   assert.equal((await auth('put','/roles/'+patientRole.id).send({permisos:[forbidden]})).status,422);
  });
  await t.test('la baja y la contraseña nueva invalidan la sesión anterior',async()=>{
   assert.equal((await auth('post','/profile/password',token).send({actual:'Testing-only-123!',nueva:'New-patient-test-123!'})).status,200);
   assert.equal((await auth('get','/session',token)).status,401);
   const fresh=await login('patient-access@example.test','New-patient-test-123!');
   assert.equal((await auth('put','/pacientes/'+patient).send({estado:'0'})).status,200);
   assert.equal((await auth('get','/session',fresh)).status,401);
  });
 }finally{await f.pool.end();}
});

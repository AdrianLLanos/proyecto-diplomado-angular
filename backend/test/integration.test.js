import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {fixture} from './fixture.js';
test('instalación nueva y funciones completas sin usar Supabase',async t=>{
 const f=await fixture();const {createApp}=await import('../src/app.js');const app=createApp();
 const login=await request(app).post('/api/login').send({correo:'admin@example.test',contrasena:'Testing-only-123!'});assert.equal(login.status,200,JSON.stringify(login.body));const token=login.body.token;
 const auth=r=>r.set('Authorization','Bearer '+token);
 let doctor,patient;
 await t.test('catálogo y CRUD clínico',async()=>{
  const c=await auth(request(app).get('/api/catalog'));assert.equal(c.status,200);assert.equal(c.body.length,6);assert.equal(c.body.find(m=>m.key==='medicos').label,'Odontólogos');assert.equal(c.body.some(m=>['departamentos','facturas','informes','citas','horarios','recetas','antecedentes'].includes(m.key)),false);
  const m=await auth(request(app).post('/api/records/medicos')).send({nombre:'Doctora Prueba',correo:'doctor@example.test',estado:'1'});assert.equal(m.status,201,JSON.stringify(m.body));doctor=m.body.id;
  const p=await auth(request(app).post('/api/records/pacientes')).send({nombre:'Paciente Prueba',correo:'paciente@example.test',estado:'1'});assert.equal(p.status,201,JSON.stringify(p.body));patient=p.body.id;
 });
 await t.test('exportación de pacientes y panel sin agenda',async()=>{
  const excel=await auth(request(app).get('/api/export/pacientes'));assert.equal(excel.status,200);assert.match(excel.headers['content-type'],/spreadsheetml/);
  const dashboard=await auth(request(app).get('/api/dashboard'));assert.equal(dashboard.status,200);assert.deepEqual(dashboard.body.metrics.map(m=>m.key),['pacientes','medicos']);assert.equal(dashboard.body.upcoming,undefined);
 });
 await t.test('perfil, empresas, ajustes y roles',async()=>{
  assert.equal((await auth(request(app).get('/api/profile'))).status,200);
  assert.equal((await auth(request(app).get('/api/companies'))).body.length,1);
  assert.equal((await auth(request(app).put('/api/settings')).send({'general.company_name':'Clínica Prueba'})).status,200);
  const roles=await auth(request(app).get('/api/roles'));assert.equal(roles.body.roles.length,4);assert.equal(roles.body.roles.some(r=>['Accountant','Laboratorist'].includes(r.nombre)),false);
  const rejected=await request(app).get('/api/records/pacientes');assert.equal(rejected.status,401);
  const wrongCompany=await auth(request(app).get('/api/records/pacientes')).set('X-Company-ID','999');assert.equal(wrongCompany.status,403);
 });
 await t.test('módulos retirados no permiten consultas ni escrituras',async()=>{
  for(const key of ['citas','horarios','antecedentes','recetas','facturas','informes']){
   assert.equal((await auth(request(app).get('/api/records/'+key))).status,404,key);
   assert.equal((await auth(request(app).post('/api/records/'+key)).send({})).status,404,key);
   assert.equal((await auth(request(app).get('/api/v1/'+key))).status,404,key);
  }
  for(const path of ['/api/public/pages/home','/api/public/slots','/api/slots','/api/campaigns/correo/1'])assert.equal((await auth(request(app).get(path))).status,404,path);
  for(const path of ['/api/public/contact','/api/public/book'])assert.equal((await auth(request(app).post(path)).send({})).status,404,path);
  assert.equal((await request(app).post('/api/forgot-password').send({correo:'unknown@example.test'})).status,200);
 });
 await t.test('administrador activo y restricciones de pacientes',async()=>{
  assert.equal((await auth(request(app).put('/api/records/usuarios/'+f.id)).send({estado:'0'})).status,409);
  await auth(request(app).put('/api/records/pacientes/'+patient)).send({contrasena:'Patient-test-123!'});
  const login=await request(app).post('/api/login').send({correo:'paciente@example.test',contrasena:'Patient-test-123!'});assert.equal(login.status,200);assert.ok(login.body.token);
  const self=r=>r.set('Authorization','Bearer '+login.body.token);
  assert.equal((await self(request(app).get('/api/profile'))).body.id,patient);
  assert.equal((await self(request(app).delete('/api/records/pacientes/'+patient))).status,403);
  assert.equal((await auth(request(app).delete('/api/records/pacientes/'+patient))).status,200);
  assert.equal((await auth(request(app).get('/api/records/pacientes/'+patient))).status,404);
 });
 await f.pool.end();
});

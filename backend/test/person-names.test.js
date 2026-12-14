import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {fixture} from './fixture.js';

test('nombres y apellidos: registro, búsqueda e identificación clínica',async t=>{
  const f=await fixture();
  try{
    const {createApp}=await import('../src/app.js');const app=createApp();
    const login=async correo=>{const r=await request(app).post('/api/v1/login').send({correo,contrasena:'Testing-only-123!'});assert.equal(r.status,200,JSON.stringify(r.body));return r.body.token;};
    const admin=await login('admin@example.test');
    const auth=(method,path,token=admin)=>request(app)[method](path).set('Authorization','Bearer '+token);
    const doctor=await auth('post','/api/v1/odontologos').send({nombre:'Doctora de prueba',apellido_paterno:'Prueba',apellido_materno:'Control',correo:'names-doctor@example.test',contrasena:'Testing-only-123!',estado:'1'});assert.equal(doctor.status,201,JSON.stringify(doctor.body));
    const token=await login('names-doctor@example.test');
    let patient;
    await t.test('guarda apellidos separados y muestra el nombre completo',async()=>{
      const r=await auth('post','/api/v1/pacientes',token).send({nombre:'  Juan Manuel  ',apellido_paterno:'  Pérez ',apellido_materno:' Gómez ',nombre_completo:'Valor no editable',correo:'names-patient@example.test',ficha_odontologica:{motivo_consulta:'Prueba de identificación',pedido_radiografia:'Estudio sintético'}});
      assert.equal(r.status,201,JSON.stringify(r.body));patient=r.body.id;
      const row=await auth('get','/api/v1/pacientes/'+patient,token);assert.equal(row.status,200);
      assert.equal(row.body.nombre,'Juan Manuel');assert.equal(row.body.apellido_paterno,'Pérez');assert.equal(row.body.apellido_materno,'Gómez');assert.equal(row.body.nombre_completo,'Juan Manuel Pérez Gómez');
      const catalog=await auth('get','/api/v1/catalog',token);const fields=catalog.body.find(m=>m.key==='pacientes').fields;
      assert.deepEqual(fields.slice(0,3).map(field=>field.name),['nombre','apellido_paterno','apellido_materno']);assert.equal(fields.some(field=>field.name==='nombre_completo'),false);
    });
    await t.test('busca el nombre compuesto y usa apellidos en fichas y radiografías',async()=>{
      const listing=await auth('get','/api/v1/pacientes?search='+encodeURIComponent('Juan Manuel Pérez'),token);assert.equal(listing.status,200);assert.equal(listing.body.rows.length,1);
      const lookup=await auth('get','/api/v1/lookups/pacientes?search='+encodeURIComponent('Pérez Gómez'),token);assert.equal(lookup.status,200);assert.equal(lookup.body.rows[0].label,'Juan Manuel Pérez Gómez');
      const history=await auth('get','/api/v1/pacientes/'+patient+'/fichas',token);assert.equal(history.status,200);assert.equal(history.body.rows[0].odontologo,'Doctora de prueba Prueba Control');
      const requests=await auth('get','/api/v1/radiographs',token);assert.equal(requests.status,200);assert.equal(requests.body.rows[0].paciente,'Juan Manuel Pérez Gómez');assert.equal(requests.body.rows[0].odontologo,'Doctora de prueba Prueba Control');
    });
    await t.test('permite corregir y vaciar apellidos sin cambiar los nombres',async()=>{
      assert.equal((await auth('put','/api/v1/pacientes/'+patient,token).send({apellido_materno:'Control'})).status,200);
      assert.equal((await auth('get','/api/v1/pacientes/'+patient,token)).body.nombre_completo,'Juan Manuel Pérez Control');
      assert.equal((await auth('put','/api/v1/pacientes/'+patient,token).send({apellido_materno:''})).status,200);
      assert.equal((await auth('get','/api/v1/pacientes/'+patient,token)).body.nombre_completo,'Juan Manuel Pérez');
      assert.equal((await auth('put','/api/v1/pacientes/'+patient,token).send({apellido_paterno:null})).status,200);
      const row=(await auth('get','/api/v1/pacientes/'+patient,token)).body;assert.equal(row.nombre,'Juan Manuel');assert.equal(row.nombre_completo,'Juan Manuel');
    });
    await t.test('rechaza apellidos inválidos y no sobrescribe el apellido al editar el perfil',async()=>{
      for(const apellido of [123,'x'.repeat(151)])assert.equal((await auth('put','/api/v1/pacientes/'+patient,token).send({apellido_paterno:apellido})).status,422);
      const profile=(await auth('get','/api/v1/profile',token)).body;assert.equal(profile.apellido_paterno,'Prueba');
      const update=await auth('put','/api/v1/profile',token).send({nombre:'Doctora actualizada',correo:'names-doctor@example.test'});assert.equal(update.status,200,JSON.stringify(update.body));
      const updated=(await auth('get','/api/v1/profile',token)).body;assert.equal(updated.nombre_completo,'Doctora actualizada Prueba Control');
    });
  }finally{await f.pool.end();}
});

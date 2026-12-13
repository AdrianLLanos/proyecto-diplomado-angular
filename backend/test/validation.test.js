import test from 'node:test';
import assert from 'node:assert/strict';
import {validate,validId,validateDates} from '../src/validation.js';
import {quote} from '../src/db.js';
test('rechaza fechas de nacimiento imposibles y admite años bisiestos',()=>{
  assert.throws(()=>validateDates({fecha_nacimiento:'2025-02-29'}));
  assert.throws(()=>validateDates({fecha_nacimiento:'2024-13-01'}));
  assert.doesNotThrow(()=>validateDates({fecha_nacimiento:'2024-02-29'}));
});
test('rechaza inyección en identificadores y conserva solo campos permitidos',()=>{
  assert.throws(()=>quote('usuarios; DROP TABLE usuarios'));assert.throws(()=>validId('1 OR 1=1'));
  assert.deepEqual(validate([{name:'nombre',label:'Nombre',required:true,type:'text'}],{nombre:'Paciente',empresa_id:999,contrasena:'injected'}),{nombre:'Paciente'});
});
test('secretos vacíos conservan su valor y nulos no sobrescriben defaults',()=>{
  assert.deepEqual(validate([{name:'contrasena',secret:true,required:true},{name:'estado',hasDefault:true}],{contrasena:'',estado:null},false),{});
});
test('valida correo, opciones y JSON',()=>{
  assert.throws(()=>validate([{name:'correo',label:'Correo'}],{correo:'no-es-correo'}));
  assert.throws(()=>validate([{name:'estado',options:['0','1']}],{estado:'admin'}));
  assert.throws(()=>validate([{name:'datos',type:'json'}],{datos:'{'}));
  assert.deepEqual(validate([{name:'datos',type:'json'}],{datos:'{"ok":true}'}),{datos:{ok:true}});
});

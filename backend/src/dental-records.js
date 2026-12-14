import {can} from './auth.js';
import {fail,dateOnly} from './validation.js';

export const dentalFields=['antecedentes_personales','antecedentes_familiares','motivo_consulta',
  'labios','vestibulos','lengua','encias','paladar','atm','piso_boca','carrillos','oclusion'];

export function requireDentalAccess(user,action){
  const roles=user?.roles||[];
  if(!can(user,'fichas',action)||!roles.some(role=>role==='Doctor'||(action==='read'&&role==='Super Admin')))
    fail('Esta ficha requiere acceso clínico autorizado',403);
}

export function validateDentalRecord(input,user){
  requireDentalAccess(user,'create');
  if(!input||typeof input!=='object'||Array.isArray(input))fail('Ficha odontológica inválida');
  const allowed=new Set([...dentalFields,'fecha_atencion','pedido_radiografia']);
  if(Object.keys(input).some(key=>!allowed.has(key)))fail('La ficha contiene campos no permitidos');
  const record={};
  for(const field of [...dentalFields,'pedido_radiografia']){
    const value=input[field]??'';
    if(typeof value!=='string')fail('Los datos de la ficha deben ser texto');
    const max=field==='pedido_radiografia'?150:field==='motivo_consulta'?2000:4000;
    if(value.length>max)fail(`El campo ${field} supera ${max} caracteres`);
    record[field]=value.trim();
  }
  if(!Object.values(record).some(Boolean))fail('Completa al menos un dato de la ficha odontológica');
  if(input.fecha_atencion!==undefined){
    if(typeof input.fecha_atencion!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(input.fecha_atencion))fail('Fecha de atención inválida');
    record.fecha_atencion=dateOnly(input.fecha_atencion);
  }
  if(record.pedido_radiografia&&!can(user,'radiografias','create'))fail('No tienes permiso para solicitar radiografías',403);
  return record;
}

export async function createDentalRecord(client,patientId,companyId,record,user){
  // La autoría procede de la sesión, nunca de un identificador enviado por el cliente.
  requireDentalAccess(user,'create');
  const assigned=await client.query('SELECT 1 FROM pacientes_odontologos WHERE empresa_id=$1 AND paciente_id=$2 AND odontologo_id=$3 FOR KEY SHARE',[companyId,patientId,user.id]);
  if(!assigned.rowCount)fail('El paciente no está asignado a este odontólogo',403);
  const fields=dentalFields.concat(record.fecha_atencion?['fecha_atencion']:[]);
  const values=[companyId,patientId,user.id,...fields.map(field=>record[field])];
  const {rows}=await client.query(`INSERT INTO fichas_odontologicas(empresa_id,paciente_id,odontologo_id,${fields.join(',')}) VALUES(${values.map((_,i)=>'$'+(i+1)).join(',')}) RETURNING id`,values);
  const result={ficha_id:rows[0].id};
  if(record.pedido_radiografia){
    const request=await client.query('INSERT INTO solicitudes_radiografias(empresa_id,paciente_id,odontologo_id,tipo,indicaciones,ficha_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[companyId,patientId,user.id,record.pedido_radiografia,record.motivo_consulta,result.ficha_id]);
    result.solicitud_id=request.rows[0].id;
    await client.query("INSERT INTO eventos_radiografias(empresa_id,solicitud_id,paciente_id,usuario_id,actor,evento) VALUES($1,$2,$3,$4,'Usuario interno','Solicitud creada desde ficha odontológica')",[companyId,result.solicitud_id,patientId,user.id]);
  }
  return result;
}

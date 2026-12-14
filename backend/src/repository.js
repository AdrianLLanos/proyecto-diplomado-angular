import { pool,quote as q,transaction } from './db.js';
import { schema,fieldsFor } from './schema.js';
import { moduleFor,isSecret } from './catalog.js';
import { validate,validId,fail,validateDates } from './validation.js';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import {actor} from './context.js';
import {visibleField} from './administrative-access.js';
import {validateDentalRecord,createDentalRecord} from './dental-records.js';
import {personNames,fullNameSql} from './person-names.js';
import {patientOnly} from './patient-access.js';

const clean=row=>Object.fromEntries(Object.entries(row).filter(([k])=>!isSecret(k)&&!['token_recordatorio','eliminado_en'].includes(k)));
export async function scope(m,companyId,alias='t'){
  const all=await schema(),cols=all[m.table].map(c=>c.column_name);const clauses=[],params=[];
  const bind=v=>{params.push(v);return '$'+params.length;};
  if(cols.includes('eliminado_en'))clauses.push(`${alias}.eliminado_en IS NULL`);
  if(cols.includes('empresa_id')) {
    if(m.table==='usuarios')clauses.push(`(${alias}.empresa_id=${bind(companyId)} OR EXISTS(SELECT 1 FROM usuarios_empresas ue WHERE ue.usuario_id=${alias}.id AND ue.empresa_id=$1 AND ue.tipo_usuario='User'))`);
    else clauses.push(`${alias}.empresa_id=${bind(companyId)}`);
  } else if(m.table==='empresas')clauses.push(`${alias}.id=${bind(companyId)}`);
  else if(cols.includes('usuario_id')||cols.includes('paciente_id')){
    const ref=cols.includes('usuario_id')?'usuario_id':'paciente_id';
    clauses.push(`EXISTS(SELECT 1 FROM usuarios u WHERE u.id=${alias}.${q(ref)} AND u.empresa_id=${bind(companyId)} AND u.eliminado_en IS NULL)`);
  }
  if(m.role)clauses.push(`EXISTS(SELECT 1 FROM roles_modelos mr JOIN roles r ON r.id=mr.rol_id WHERE mr.modelo_id=${alias}.id AND mr.tipo_modelo='User' AND r.nombre=${bind(m.role)})`);
  const user=actor()?.user;
  if(user&&!user.bypass&&!user.roles.includes('Super Admin')){
    if(patientOnly(user)){
      if(m.table==='usuarios'&&m.role!=='Doctor')clauses.push(`${alias}.id=${bind(user.id)}`);
      else if(cols.includes('paciente_id'))clauses.push(`${alias}.paciente_id=${bind(user.id)}`);
      else if(cols.includes('usuario_id'))clauses.push(`${alias}.usuario_id=${bind(user.id)}`);
    }else if(user.roles.includes('Doctor')){
      const patientColumn=m.table==='usuarios'&&m.role!=='Doctor'?`${alias}.id`:cols.includes('paciente_id')?`${alias}.paciente_id`:cols.includes('usuario_id')?`${alias}.usuario_id`:null;
      if(patientColumn)clauses.push(`EXISTS(SELECT 1 FROM pacientes_odontologos po WHERE po.empresa_id=${bind(companyId)} AND po.paciente_id=${patientColumn} AND po.odontologo_id=${bind(user.id)})`);
    }
  }
  return {where:clauses.length?clauses.join(' AND '):'TRUE',params};
}
export async function list(key,companyId,{page=0,size=15,search=''}={}){
  const m=moduleFor(key),all=await schema(),{where,params}=await scope(m,companyId);
  page=Math.max(0,Number(page)||0);size=Math.min(100,Math.max(1,Number(size)||15));
  let filter=where;
  const searchable=all[m.table].filter(c=>/text|character/.test(c.data_type)&&!isSecret(c.column_name)&&visibleField(m,c.column_name));
  if(search&&searchable.length){
    params.push('%'+String(search).slice(0,150)+'%');
    const expressions=searchable.map(c=>'t.'+q(c.column_name));
    if(m.table==='usuarios'&&visibleField(m,'nombre_completo'))expressions.push(fullNameSql('t'));
    filter+=` AND (${expressions.map(expression=>`${expression} ILIKE $${params.length}`).join(' OR ')})`;
  }
  let columns=all[m.table].filter(c=>!isSecret(c.column_name)&&!['token_recordatorio','eliminado_en'].includes(c.column_name)&&visibleField(m,c.column_name)).map(c=>'t.'+q(c.column_name)).join(',');
  if(m.table==='usuarios'&&visibleField(m,'nombre_completo'))columns+=`,${fullNameSql('t')} AS nombre_completo`;
  // Count and rows share one trip to the remote database, including empty pages.
  const sql=`WITH matching AS (SELECT ${columns} FROM ${q(m.table)} t WHERE ${filter}) SELECT (SELECT count(*)::int FROM matching) AS total, COALESCE((SELECT json_agg(p) FROM (SELECT * FROM matching ORDER BY id DESC LIMIT $${params.length+1} OFFSET $${params.length+2}) p),'[]'::json) AS rows`;
  const {rows}=await pool.query(sql,[...params,size,page*size]);return rows[0];
}
export async function get(key,id,companyId,client=pool){
  const m=moduleFor(key),s=await scope(m,companyId);s.params.push(validId(id));
  const name=m.table==='usuarios'?`,${fullNameSql('t')} AS nombre_completo`:'';
  const {rows}=await client.query(`SELECT t.*${name} FROM ${q(m.table)} t WHERE ${s.where} AND t.id=$${s.params.length}`,s.params);
  if(!rows[0])fail('Registro no encontrado',404);const row=clean(rows[0]);
  if(key==='medicos'){const d=await client.query('SELECT * FROM detalles_medicos WHERE usuario_id=$1',[id]);if(d.rows[0]){const {id:detailId,usuario_id,...detail}=d.rows[0];Object.assign(row,detail);}}
  return Object.fromEntries(Object.entries(row).filter(([name])=>visibleField(m,name)));
}
export async function insert(client,table,values){
  const columns=Object.keys(values);const {rows}=await client.query(`INSERT INTO ${q(table)} (${columns.map(q).join(',')}) VALUES (${columns.map((_,i)=>'$'+(i+1)).join(',')}) RETURNING *`,Object.values(values).map(v=>typeof v==='object'&&v!==null?JSON.stringify(v):v));return rows[0];
}
export async function update(client,table,id,values){const entries=Object.entries(values);if(!entries.length)return;await client.query(`UPDATE ${q(table)} SET ${entries.map(([k],i)=>`${q(k)}=$${i+1}`).join(',')} WHERE id=$${entries.length+1}`,[...entries.map(([,v])=>typeof v==='object'&&v!==null?JSON.stringify(v):v),id]);}
async function validateReferences(client,m,data,companyId){
  const fields=await fieldsFor(m);
  for(const f of fields.filter(f=>f.reference&&data[f.name]!=null))await get(f.reference,validId(data[f.name]),companyId,client);
}
async function preserveAdministrator(client,id){
  await client.query('SELECT pg_advisory_xact_lock(789456123)');
  const admins=await client.query("SELECT u.id FROM usuarios u JOIN roles_modelos rm ON rm.modelo_id=u.id AND rm.tipo_modelo='User' JOIN roles r ON r.id=rm.rol_id WHERE r.nombre='Super Admin' AND u.estado='1' AND u.eliminado_en IS NULL");
  if(admins.rows.length===1&&String(admins.rows[0].id)===String(id))fail('Debe quedar al menos un administrador activo',409);
}
export async function save(key,id,input,companyId){
  const m=moduleFor(key),all=await schema(),fields=await fieldsFor(m);
  if(Object.keys(input).some(name=>!visibleField(m,name)))fail('Recepción solo puede gestionar datos administrativos del paciente',403);
  const viewer=actor()?.user;
  if(key==='pacientes'&&input.contrasena){
    if(!viewer?.roles.includes('Super Admin'))fail('Solo el administrador puede establecer el acceso del paciente',403);
    if(typeof input.contrasena!=='string'||input.contrasena.length<12)fail('La contraseña del paciente debe tener al menos 12 caracteres');
  }
  const clinical=input.ficha_odontologica===undefined?null:validateDentalRecord(input.ficha_odontologica,viewer);
  if(clinical&&key!=='pacientes')fail('La ficha debe registrarse desde el paciente');
  return transaction(async client=>{
    const creating=!id;
    const existing=id?await get(key,id,companyId,client):{};
    const data=validate(fields,input,!id);
    validateDates({...existing,...data});
    await validateReferences(client,m,data,companyId);
    if(m.table==='usuarios'){
      Object.assign(data,personNames(input));
      if(id&&data.estado==='0')await preserveAdministrator(client,id);
      if(data.contrasena)data.contrasena=await bcrypt.hash(data.contrasena,12);
      else if(!id)data.contrasena=await bcrypt.hash(crypto.randomBytes(40).toString('hex'),12);
    }
    const cols=all[m.table].map(c=>c.column_name);const values=Object.fromEntries(Object.entries(data).filter(([k])=>cols.includes(k)));
    if(cols.includes('empresa_id'))values.empresa_id=companyId;
    if(cols.includes('actualizado_en'))values.actualizado_en=new Date().toISOString();
    if(id&&m.table==='usuarios'&&data.contrasena)values.version_sesion=Number(existing.version_sesion||0)+1;
    if(id)await update(client,m.table,id,values);
    else {if(cols.includes('creado_en'))values.creado_en=new Date().toISOString();const created=await insert(client,m.table,values);id=created.id;}
    if(m.table==='usuarios'){
      await client.query("INSERT INTO usuarios_empresas (empresa_id,usuario_id,tipo_usuario) SELECT $1,$2,'User' WHERE NOT EXISTS(SELECT 1 FROM usuarios_empresas WHERE empresa_id=$1 AND usuario_id=$2 AND tipo_usuario='User')",[companyId,id]);
      if(m.role)await client.query("INSERT INTO roles_modelos (rol_id,tipo_modelo,modelo_id) SELECT id,'User',$1 FROM roles WHERE nombre=$2 ON CONFLICT DO NOTHING",[id,m.role]);
      if(creating&&key==='pacientes'&&viewer?.roles.includes('Doctor')&&(clinical||(!viewer.bypass&&!viewer.roles.includes('Super Admin'))))await client.query('INSERT INTO pacientes_odontologos(empresa_id,paciente_id,odontologo_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[companyId,id,viewer.id]);
    }
    if(key==='medicos'){
      const detailFields=all.detalles_medicos.map(c=>c.column_name);
      const detail=Object.fromEntries(Object.entries(data).filter(([k])=>detailFields.includes(k)&&!['id','usuario_id'].includes(k)));
      const current=await client.query('SELECT id FROM detalles_medicos WHERE usuario_id=$1',[id]);
      if(current.rowCount)await update(client,'detalles_medicos',current.rows[0].id,detail);
      else await insert(client,'detalles_medicos',{...detail,usuario_id:id,creado_en:new Date().toISOString()});
    }
    if(m.table==='empresas'&&actor()?.user){await client.query("INSERT INTO usuarios_empresas(empresa_id,usuario_id,tipo_usuario) VALUES($1,$2,'User') ON CONFLICT DO NOTHING",[id,actor().user.id]);}
    const record=clinical?await createDentalRecord(client,id,companyId,clinical,viewer):{};
    return {id,...record};
  });
}
export async function remove(key,id,companyId){
  const m=moduleFor(key);if(['aplicacion','empresas'].includes(key))fail('Este registro de configuración no se puede eliminar');
  const all=await schema();return transaction(async client=>{
    await get(key,id,companyId,client);
    if(m.table==='usuarios'&&key!=='pacientes'){
      await preserveAdministrator(client,id);
    }
    if(all[m.table].some(c=>c.column_name==='eliminado_en'))await update(client,m.table,id,{eliminado_en:new Date().toISOString()});
    else await client.query(`DELETE FROM ${q(m.table)} WHERE id=$1`,[id]);
    return {ok:true};
  });
}
export async function dashboard(companyId){
  if(patientOnly(actor()?.user))return {metrics:[]};
  const metrics=[['pacientes','Pacientes'],['medicos','Odontólogos']];
  const parts=[],params=[];
  for(const [key,label] of metrics){const m=moduleFor(key),s=await scope(m,companyId);const where=s.where.replace(/\$(\d+)/g,(_,n)=>'$'+(Number(n)+params.length));params.push(...s.params);parts.push(`SELECT '${key}' AS key,'${label}' AS label,count(*)::int AS value FROM ${q(m.table)} t WHERE ${where}`);}
  const result=await pool.query(parts.join(' UNION ALL '),params);
  return {metrics:result.rows};
}

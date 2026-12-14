import {pool,transaction} from './db.js';
import {requirePermission} from './auth.js';
import {patientOnly} from './patient-access.js';
import {fullNameSql} from './person-names.js';
import {get} from './repository.js';
import {dateOnly,validId,fail} from './validation.js';

const administrator=req=>!patientOnly(req.user)&&(req.user.bypass||req.user.roles.includes('Super Admin'));
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/La_Paz'}).format(new Date());
const access=req=>({admin:!!administrator(req),patient:patientOnly(req.user),id:req.user.id});
const scope=`($2::boolean OR $3::boolean AND c.paciente_id=$4 OR NOT $3::boolean AND c.odontologo_id=$4)`;
const columns=`c.id,c.paciente_id,c.odontologo_id,c.fecha_cita::text,c.hora_inicio::text,c.hora_fin::text,c.numero_turno,c.motivo_consulta,c.estado,c.creado_en,${fullNameSql('p')} AS paciente,${fullNameSql('o')} AS odontologo`;
const joins='FROM citas_pacientes c JOIN usuarios p ON p.id=c.paciente_id JOIN usuarios o ON o.id=c.odontologo_id';
async function existing(req,client){
 const a=access(req);
 const {rows}=await client.query(`SELECT c.*,c.fecha_cita::text ${joins} WHERE c.empresa_id=$1 AND ${scope} AND c.id=$5 FOR UPDATE OF c`,[req.companyId,a.admin,a.patient,a.id,validId(req.params.id)]);
 if(!rows[0])fail('Cita no encontrada o no autorizada',404);return rows[0];
}
function values(input){
 if(!input||typeof input!=='object'||Array.isArray(input))fail('Datos de cita inválidos');
 const allowed=new Set(['paciente_id','odontologo_id','fecha_cita','hora_inicio','hora_fin','motivo_consulta']);
 if(Object.keys(input).some(key=>!allowed.has(key)))fail('La cita contiene campos no permitidos');
 if(typeof input.fecha_cita!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(input.fecha_cita))fail('Completa una fecha válida');
 const fecha=dateOnly(input.fecha_cita);if(fecha<today())fail('La cita debe ser para hoy o una fecha posterior');
 const time=value=>{if(typeof value!=='string'||!/^([01]\d|2[0-3]):[0-5]\d(?::00)?$/.test(value))fail('Completa una hora válida');return value.slice(0,5);};
 const start=time(input.hora_inicio),end=time(input.hora_fin);if(end<=start)fail('La hora de fin debe ser posterior al inicio');
 if(fecha===today()){
  const now=new Intl.DateTimeFormat('en-GB',{timeZone:'America/La_Paz',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date());
  if(start<=now)fail('La hora de inicio debe ser posterior a la hora actual');
 }
 const reason=input.motivo_consulta??'';if(typeof reason!=='string'||reason.length>2000)fail('El motivo de consulta admite hasta 2000 caracteres');
 return {fecha_cita:fecha,hora_inicio:start,hora_fin:end,motivo_consulta:reason.trim()};
}
async function participants(req,client,input,current){
 const patient=validId(input.paciente_id??current?.paciente_id??(patientOnly(req.user)?req.user.id:null));
 const doctor=validId(input.odontologo_id??current?.odontologo_id??(!administrator(req)&&!patientOnly(req.user)?req.user.id:null));
 if(patientOnly(req.user)&&String(patient)!==String(req.user.id))fail('Solo puedes reservar tus propias citas',403);
 if(!administrator(req)&&!patientOnly(req.user)&&String(doctor)!==String(req.user.id))fail('Solo puedes gestionar tu propia agenda',403);
 if(current&&String(patient)!==String(current.paciente_id))fail('La reprogramación debe conservar el paciente');
 const p=await get('pacientes',patient,req.companyId,client),d=await get('medicos',doctor,req.companyId,client);
 if(p.estado!=='1'||d.estado!=='1')fail('El paciente y el odontólogo deben estar activos');
 const assigned=await client.query('SELECT 1 FROM pacientes_odontologos WHERE empresa_id=$1 AND paciente_id=$2 AND odontologo_id=$3',[req.companyId,patient,doctor]);
 if(!assigned.rowCount)fail('El paciente debe estar asignado al odontólogo',403);
 return {paciente_id:patient,odontologo_id:doctor};
}
async function lock(client,company){
 // Serializa reservas y reprogramaciones para impedir cruces en peticiones simultáneas.
 await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',['citas:'+company]);
}
async function checkOverlap(client,company,record,id=null){
 const result=await client.query(`SELECT 1 FROM citas_pacientes WHERE empresa_id=$1 AND estado='Reservada' AND fecha_cita=$2 AND (odontologo_id=$3 OR paciente_id=$4) AND hora_inicio<$6::time AND hora_fin>$5::time AND ($7::bigint IS NULL OR id<>$7) LIMIT 1`,[company,record.fecha_cita,record.odontologo_id,record.paciente_id,record.hora_inicio,record.hora_fin,id]);
 if(result.rowCount)fail('El odontólogo o el paciente ya tiene una cita que se cruza con ese horario',409);
}
async function turn(client,company,record){
 return (await client.query('SELECT COALESCE(max(numero_turno),0)+1 AS numero FROM citas_pacientes WHERE empresa_id=$1 AND odontologo_id=$2 AND fecha_cita=$3',[company,record.odontologo_id,record.fecha_cita])).rows[0].numero;
}
export function registerAppointments(app){
 const read=requirePermission('citas','read'),create=requirePermission('citas','create'),update=requirePermission('citas','update');
 app.get('/api/appointment-options',read,async(req,res)=>{
  const a=access(req),search='%'+String(req.query.search||'').slice(0,150)+'%';
  const base=`u.estado='1' AND u.eliminado_en IS NULL AND (u.empresa_id=$1 OR EXISTS(SELECT 1 FROM usuarios_empresas ue WHERE ue.usuario_id=u.id AND ue.empresa_id=$1 AND ue.tipo_usuario='User'))`;
  const role=name=>`EXISTS(SELECT 1 FROM roles_modelos rm JOIN roles r ON r.id=rm.rol_id WHERE rm.modelo_id=u.id AND rm.tipo_modelo='User' AND r.nombre='${name}')`;
  const patients=await pool.query(`SELECT u.id,${fullNameSql('u')} AS label FROM usuarios u WHERE ${base} AND ${role('Patient')} AND ($2::boolean OR $3::boolean AND u.id=$4 OR NOT $3::boolean AND EXISTS(SELECT 1 FROM pacientes_odontologos po WHERE po.empresa_id=$1 AND po.paciente_id=u.id AND po.odontologo_id=$4)) AND ${fullNameSql('u')} ILIKE $5 ORDER BY label LIMIT 100`,[req.companyId,a.admin,a.patient,a.id,search]);
  const doctors=await pool.query(`SELECT u.id,${fullNameSql('u')} AS label FROM usuarios u WHERE ${base} AND ${role('Doctor')} AND ($2::boolean OR $3::boolean AND EXISTS(SELECT 1 FROM pacientes_odontologos po WHERE po.empresa_id=$1 AND po.paciente_id=$4 AND po.odontologo_id=u.id) OR NOT $3::boolean AND u.id=$4) ORDER BY label LIMIT 100`,[req.companyId,a.admin,a.patient,a.id]);
  res.json({patients:patients.rows,doctors:doctors.rows,today:today()});
 });
 app.get('/api/appointments',read,async(req,res)=>{
  const a=access(req),state=req.query.estado||null;if(state&&!['Reservada','Cancelada'].includes(state))fail('Estado de cita inválido');
  const date=req.query.fecha?dateOnly(req.query.fecha):null,page=Math.max(0,parseInt(req.query.page)||0);
  const {rows}=await pool.query(`SELECT ${columns},count(*) OVER()::int AS total ${joins} WHERE c.empresa_id=$1 AND ${scope} AND ($5::date IS NULL OR c.fecha_cita=$5) AND ($6::text IS NULL OR c.estado=$6) ORDER BY c.fecha_cita DESC,c.hora_inicio DESC,c.id DESC LIMIT 25 OFFSET $7`,[req.companyId,a.admin,a.patient,a.id,date,state,page*25]);
  res.json({rows,total:rows[0]?.total||0});
 });
 app.get('/api/appointments/:id',read,async(req,res)=>{
  const a=access(req);
  const {rows}=await pool.query(`SELECT ${columns} ${joins} WHERE c.empresa_id=$1 AND ${scope} AND c.id=$5`,[req.companyId,a.admin,a.patient,a.id,validId(req.params.id)]);
  if(!rows[0])fail('Cita no encontrada o no autorizada',404);res.json(rows[0]);
 });
 app.post('/api/appointments',create,async(req,res)=>{
  const record=values(req.body);
  const saved=await transaction(async client=>{
   await lock(client,req.companyId);Object.assign(record,await participants(req,client,req.body));await checkOverlap(client,req.companyId,record);
   const {rows}=await client.query('INSERT INTO citas_pacientes(empresa_id,paciente_id,odontologo_id,fecha_cita,hora_inicio,hora_fin,numero_turno,motivo_consulta) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',[req.companyId,record.paciente_id,record.odontologo_id,record.fecha_cita,record.hora_inicio,record.hora_fin,await turn(client,req.companyId,record),record.motivo_consulta]);return rows[0];
  });res.status(201).json(saved);
 });
 app.put('/api/appointments/:id',update,async(req,res)=>{
  const record=values(req.body);
  await transaction(async client=>{
   await lock(client,req.companyId);const current=await existing(req,client);if(current.estado!=='Reservada')fail('Una cita cancelada no se puede reprogramar',409);
   Object.assign(record,await participants(req,client,req.body,current));await checkOverlap(client,req.companyId,record,current.id);
   const number=String(current.odontologo_id)===record.odontologo_id&&current.fecha_cita===record.fecha_cita?current.numero_turno:await turn(client,req.companyId,record);
   await client.query('UPDATE citas_pacientes SET odontologo_id=$1,fecha_cita=$2,hora_inicio=$3,hora_fin=$4,numero_turno=$5,motivo_consulta=$6,actualizado_en=now() WHERE id=$7',[record.odontologo_id,record.fecha_cita,record.hora_inicio,record.hora_fin,number,record.motivo_consulta,current.id]);
  });res.json({ok:true});
 });
 app.post('/api/appointments/:id/cancel',update,async(req,res)=>{
  await transaction(async client=>{
   await lock(client,req.companyId);const current=await existing(req,client);if(current.estado!=='Reservada')fail('La cita ya está cancelada',409);
   await client.query("UPDATE citas_pacientes SET estado='Cancelada',cancelado_en=now(),actualizado_en=now() WHERE id=$1",[current.id]);
  });res.json({ok:true});
 });
}

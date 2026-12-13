import bcrypt from 'bcryptjs';
import {pool} from '../src/db.js';

const companyId=1;
const patients=[
 ['María Fernanda Rojas','maria.rojas.demo@example.test','76510001','1994-05-12','female'],
 ['José Luis Vargas','jose.vargas.demo@example.test','76510002','1987-11-03','male'],
 ['Carla Mendoza Flores','carla.mendoza.demo@example.test','76510003','2001-02-18','female'],
 ['Diego Ramírez Soto','diego.ramirez.demo@example.test','76510004','1979-07-25','male'],
 ['Lucía Herrera Paz','lucia.herrera.demo@example.test','76510005','1998-09-14','female'],
];
const doctors=[
 ['Dra. Valeria Quiroga','valeria.quiroga.demo@example.test','Ortodoncia'],
 ['Dr. Marco Salinas','marco.salinas.demo@example.test','Odontología general'],
];
const demoAdmin=['Administrador de demostración','admin.demo@example.test','76500000',null,null];
async function user(client,[nombre,correo,telefono,fecha_nacimiento,genero],role){
 const found=await client.query('SELECT id FROM usuarios WHERE correo=$1',[correo]);
 if(found.rowCount)return found.rows[0].id;
 const password=await bcrypt.hash('Demo-only-2026!',12);
 const {rows}=await client.query("INSERT INTO usuarios(empresa_id,nombre,correo,contrasena,telefono,fecha_nacimiento,genero,estado,creado_en) VALUES($1,$2,$3,$4,$5,$6,$7,'1',now()) RETURNING id",[companyId,nombre,correo,password,telefono,fecha_nacimiento,genero]);
 const id=rows[0].id;
 await client.query("INSERT INTO usuarios_empresas(usuario_id,empresa_id,tipo_usuario) VALUES($1,$2,'User') ON CONFLICT DO NOTHING",[id,companyId]);
 await client.query("INSERT INTO roles_modelos(rol_id,tipo_modelo,modelo_id) SELECT id,'User',$1 FROM roles WHERE nombre=$2 ON CONFLICT DO NOTHING",[id,role]);
 return id;
}
try {
 const client=await pool.connect();
 try {
  await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(551026)');
  await user(client,demoAdmin,'Super Admin');
  const doctorIds=[];
  for(const [nombre,correo,especialidad] of doctors){
   const id=await user(client,[nombre,correo,'76520000',null,null],'Doctor');doctorIds.push(id);
   await client.query("INSERT INTO detalles_medicos(usuario_id,especialidad,cargo,biografia,creado_en) SELECT $1,$2,'Odontólogo','Perfil de demostración',now() WHERE NOT EXISTS(SELECT 1 FROM detalles_medicos WHERE usuario_id=$1)",[id,especialidad]);
  }
  for(const [index,patient] of patients.entries()){
   const patientId=await user(client,patient,'Patient');const doctorId=doctorIds[index%doctorIds.length];
   await client.query('INSERT INTO pacientes_odontologos(empresa_id,paciente_id,odontologo_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[companyId,patientId,doctorId]);
   const request=await client.query("SELECT id FROM solicitudes_radiografias WHERE paciente_id=$1 AND odontologo_id=$2 AND tipo='Radiografía panorámica demo'",[patientId,doctorId]);
   if(!request.rowCount){const {rows}=await client.query("INSERT INTO solicitudes_radiografias(empresa_id,paciente_id,odontologo_id,tipo,indicaciones) VALUES($1,$2,$3,'Radiografía panorámica demo','Evaluación inicial de demostración') RETURNING id",[companyId,patientId,doctorId]);await client.query("INSERT INTO eventos_radiografias(empresa_id,solicitud_id,paciente_id,usuario_id,actor,evento) VALUES($1,$2,$3,$4,'Datos de demostración','Solicitud de radiografía creada por datos demo')",[companyId,rows[0].id,patientId,doctorId]);}
  }
  await client.query('COMMIT');
  console.log(`Datos demo disponibles: ${patients.length} pacientes, ${doctors.length} odontólogos y solicitudes de radiografía.`);
 } catch(error){await client.query('ROLLBACK');throw error;} finally {client.release();}
} catch(error){console.error(`No se cargaron los datos demo: ${error.code||error.message}`);process.exitCode=1;} finally {await pool.end();}

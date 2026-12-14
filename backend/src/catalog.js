export const modules = [
  ['medicos','usuarios','Odontólogos','medical_services','Clínica','Doctor'],
  ['pacientes','usuarios','Pacientes','groups','Clínica','Patient'],
  ['smtp','configuraciones_smtp','Servidor de correo','outgoing_mail','Configuración'],
  ['usuarios','usuarios','Usuarios','manage_accounts','Configuración'],
  ['ajustes','configuraciones','Ajustes de empresa','tune','Configuración'],
  ['aplicacion','configuracion_aplicacion','Aplicación','settings','Configuración'],
].map(([key,table,label,icon,group,role])=>({key,table,label,icon,group,role}));
export const moduleMap = Object.fromEntries(modules.map(m=>[m.key,m]));
export const labels = {
  usuario_id:'Paciente',medico_id:'Odontólogo',paciente_id:'Paciente',
  nombre:'Nombre',correo:'Correo electrónico',contrasena:'Contraseña',estado:'Estado',
  apellido_paterno:'Apellido paterno',apellido_materno:'Apellido materno',
  fecha_nacimiento:'Fecha de nacimiento',
};
export const references = {usuario_id:'pacientes',medico_id:'medicos',paciente_id:'pacientes'};
export const internal = new Set(['id','empresa_id','creado_en','actualizado_en','eliminado_en','token_recordatorio','correo_verificado_en','version_sesion','iniciado_en','nombre_completo']);
export const isSecret = name => /contrasena|token|clave_secreta|auth_|autenticacion_id|api_id|usuario_smtp/.test(name);
export const humanize = name => labels[name] || name.replaceAll('_',' ').replace(/^./,s=>s.toUpperCase());
export function moduleFor(key) { const m=moduleMap[key]; if(!m) throw Object.assign(new Error('Módulo no encontrado'),{status:404}); return m; }

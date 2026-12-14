// A patient account is limited to its own profile, appointments and radiographs.
export const patientOnly=user=>!!user?.roles?.length&&user.roles.every(role=>role==='Patient');
const patientPermissions=new Set(['perfil.read','perfil.update','radiografias.read','citas.read','citas.create','citas.update']);
export const patientPermission=name=>patientPermissions.has(name);

-- El paciente puede ingresar con sus credenciales sin acceder al panel clínico.
-- No se cambian contraseñas, roles asignados ni datos de pacientes existentes.
INSERT INTO permisos(nombre,nombre_visible) VALUES
 ('perfil.read','Mi perfil · consultar datos personales'),
 ('perfil.update','Mi perfil · modificar datos personales')
ON CONFLICT(nombre) DO NOTHING;

DELETE FROM permisos_roles
WHERE rol_id IN (SELECT id FROM roles WHERE nombre='Patient');

INSERT INTO permisos_roles(rol_id,permiso_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permisos p
WHERE r.nombre='Patient' AND p.nombre IN ('perfil.read','perfil.update','radiografias.read')
ON CONFLICT DO NOTHING;

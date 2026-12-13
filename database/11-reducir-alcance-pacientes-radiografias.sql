-- Alcance actual: pacientes, odontólogos, roles y entrega de radiografías CERPAX.
-- Los módulos retirados se podrán incorporar mediante nuevas migraciones.
-- Ejecutar con el migrador transaccional y respaldar antes de aplicar en una base existente.
-- No se utiliza CASCADE: una dependencia imprevista debe cancelar la migración.

DELETE FROM permisos
WHERE nombre ~ '^(horarios|citas|antecedentes|recetas|departamentos|informes|plantillas-laboratorio|seguros|facturas|pagos|cuentas|monedas|impuestos|reportes|campanas-correo|campanas-sms|plantillas-correo|plantillas-sms|proveedores-sms|paginas|contactos)\.';

-- El perfil del odontólogo se conserva, sin depender de departamentos hospitalarios.
ALTER TABLE detalles_medicos DROP COLUMN IF EXISTS departamento_hospitalario_id;

DROP TABLE IF EXISTS
  entregas_campanas,
  registros_campanas_correo,
  registros_campanas_sms,
  campanas_correo,
  campanas_sms,
  plantillas_correo,
  plantillas_sms,
  proveedores_sms,
  detalles_facturas,
  facturas,
  pagos,
  cuentas_contables,
  seguros,
  monedas,
  impuestos,
  informes_laboratorio,
  plantillas_informes_laboratorio,
  antecedentes_pacientes,
  recetas,
  citas_pacientes,
  horarios_medicos,
  departamentos_hospitalarios,
  paginas_publicas,
  mensajes_contacto;

DELETE FROM configuraciones
WHERE clave LIKE 'invoice.%'
   OR clave IN ('general.company_tax_number','general.financial_start',
                'general.default_currency','general.default_payment_method',
                'default.currency','default.payment_method');

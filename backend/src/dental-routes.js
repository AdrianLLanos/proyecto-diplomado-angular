import {pool,transaction} from './db.js';
import {get} from './repository.js';
import {requirePermission} from './auth.js';
import {dentalFields,requireDentalAccess,validateDentalRecord,createDentalRecord} from './dental-records.js';
import {fullNameSql} from './person-names.js';

export function registerDentalRecords(app){
  const route='/api/records/pacientes/:id/fichas';
  app.get(route,requirePermission('pacientes','read'),async(req,res)=>{
    requireDentalAccess(req.user,'read');
    await get('pacientes',req.params.id,req.companyId);
    const page=Math.max(0,parseInt(req.query.page)||0);
    const {rows}=await pool.query(`SELECT f.id,f.empresa_id,f.paciente_id,f.odontologo_id,
      f.fecha_atencion::text AS fecha_atencion,${dentalFields.map(field=>'f.'+field).join(',')},f.creado_en,${fullNameSql('o')} AS odontologo,
      COALESCE((SELECT json_agg(json_build_object('id',s.id,'tipo',s.tipo,'estado',s.estado) ORDER BY s.id)
        FROM solicitudes_radiografias s WHERE s.ficha_id=f.id AND s.empresa_id=f.empresa_id),'[]'::json) AS solicitudes
      FROM fichas_odontologicas f JOIN usuarios o ON o.id=f.odontologo_id
      WHERE f.empresa_id=$1 AND f.paciente_id=$2 ORDER BY f.fecha_atencion DESC,f.id DESC LIMIT 20 OFFSET $3`,[req.companyId,req.params.id,page*20]);
    res.json({rows});
  });
  app.post(route,requirePermission('pacientes','read'),async(req,res)=>{
    const record=validateDentalRecord(req.body,req.user);
    const result=await transaction(async client=>{
      await get('pacientes',req.params.id,req.companyId,client);
      return createDentalRecord(client,req.params.id,req.companyId,record,req.user);
    });
    res.status(201).json(result);
  });
}

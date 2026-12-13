import {pool,transaction} from './db.js';
import {config} from './config.js';
import {fail} from './validation.js';
import {sendEmail} from './email.js';
import {rateLimit} from 'express-rate-limit';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

export function registerPasswordRecovery(app){
  const limiter=rateLimit({windowMs:60000,limit:8,standardHeaders:true,legacyHeaders:false});
  app.post('/api/forgot-password',limiter,async(req,res)=>{
    const correo=String(req.body?.correo||'').toLowerCase();
    if(!/^\S+@\S+\.\S+$/.test(correo))fail('Correo no válido');
    const user=(await pool.query("SELECT id FROM usuarios WHERE correo=$1 AND estado='1' AND eliminado_en IS NULL",[correo])).rows[0];
    if(user&&process.env.MESSAGING_ENABLED==='true'){
      const settings=(await pool.query("SELECT * FROM configuraciones_smtp WHERE empresa_id=$1 AND estado='1' ORDER BY id DESC LIMIT 1",[config.publicCompanyId])).rows[0];
      if(settings){
        const token=crypto.randomBytes(32).toString('hex'),hash=crypto.createHash('sha256').update(token).digest('hex');
        await pool.query('INSERT INTO restablecimientos_contrasena(correo,token,creado_en) VALUES($1,$2,now()) ON CONFLICT(correo) DO UPDATE SET token=EXCLUDED.token,creado_en=now()',[correo,hash]);
        try{await sendEmail(settings,correo,'Restablecer contraseña',`${config.appUrl}/restablecer?correo=${encodeURIComponent(correo)}&token=${token}`);}
        catch{console.error('No se pudo enviar el correo de recuperación');}
      }
    }
    res.json({message:'Si el correo está registrado, recibirás un enlace de recuperación cuando el servicio de correo esté configurado.'});
  });
  app.post('/api/reset-password',limiter,async(req,res)=>{
    const {correo,token,nueva}=req.body||{};
    if(typeof token!=='string'||typeof nueva!=='string'||nueva.length<12)fail('Enlace o contraseña inválidos');
    const hash=crypto.createHash('sha256').update(token).digest('hex');
    await transaction(async client=>{
      const result=await client.query("DELETE FROM restablecimientos_contrasena WHERE correo=$1 AND token=$2 AND creado_en>now()-interval '1 hour' RETURNING correo",[correo,hash]);
      if(!result.rowCount)fail('El enlace expiró o ya fue utilizado');
      await client.query('UPDATE usuarios SET contrasena=$1,version_sesion=version_sesion+1 WHERE correo=$2',[await bcrypt.hash(nueva,12),correo]);
    });
    res.json({ok:true});
  });
}

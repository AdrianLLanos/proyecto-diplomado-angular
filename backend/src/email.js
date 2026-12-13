import nodemailer from 'nodemailer';

// Correo transaccional para recuperar cuentas; independiente de campañas.
export async function sendEmail(settings,to,subject,text){
  const transport=nodemailer.createTransport({host:settings.servidor_smtp,port:Number(settings.puerto_smtp),secure:settings.tipo_smtp==='ssl',requireTLS:settings.tipo_smtp==='tls',auth:{user:settings.usuario_smtp,pass:settings.contrasena_smtp},connectionTimeout:15000,socketTimeout:30000});
  try{
    const result=await transport.sendMail({from:{name:settings.nombre_remitente,address:settings.correo_remitente},to,subject,text});
    if(!result.accepted?.length)throw new Error('El servidor no aceptó al destinatario');
    return result.messageId;
  }finally{transport.close();}
}

import {test,expect} from '@playwright/test';

test('administrador habilita credenciales y paciente entra a su propio espacio',async({page,request})=>{
 test.setTimeout(60000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const login=await request.post('/api/v1/login',{data:{correo:'admin@example.test',contrasena:'Testing-only-123!'}});
 const admin=(await login.json()).token;expect(admin).toBeTruthy();const headers={Authorization:'Bearer '+admin};
 const create=async(resource,data)=>{
  const r=await request.post('/api/v1/'+resource,{headers,data});expect(r.status(),await r.text()).toBe(201);return (await r.json()).id;
 };
 const doctor=await create('odontologos',{nombre:'Odontólogo del portal',correo:'portal-doctor@example.test',estado:'1'});
 const patient=await create('pacientes',{nombre:'Paciente del portal',apellido_paterno:'Prueba',correo:'portal-patient@example.test',estado:'1'});
 const other=await create('pacientes',{nombre:'Paciente ajeno',correo:'portal-other@example.test',estado:'1'});
 let study;
 for(const id of [patient,other]){
  expect((await request.post('/api/v1/patient-assignments',{headers,data:{paciente_id:id,odontologo_id:doctor}})).status()).toBe(201);
  const r=await request.post('/api/v1/radiographs',{headers,data:{paciente_id:id,odontologo_id:doctor,tipo:id===patient?'Estudio propio del portal':'Estudio ajeno'}});
  expect(r.status()).toBe(201);if(id===patient)study=(await r.json()).id;
 }
 const link=await request.post('/api/v1/radiographs/'+study+'/access',{headers,data:{}});
 const upload=await request.post('/api/v1/external/radiographs/upload',{multipart:{token:new URL((await link.json()).url).hash.slice(1),file:{name:'estudio-paciente.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nprueba portal\n%%EOF')}}});expect(upload.status(),await upload.text()).toBe(201);
 await page.goto('/login');await page.evaluate(token=>sessionStorage.setItem('clinica-token',token),admin);await page.goto('/modulos/pacientes');
 const row=page.locator('tr.mat-mdc-row').filter({hasText:'Paciente del portal'});await row.getByRole('button',{name:'Editar registro',exact:true}).click();
 const dialog=page.getByRole('dialog');await dialog.getByLabel('Contraseña',{exact:true}).fill('Patient-browser-123!');
 await dialog.getByRole('button',{name:'Guardar cambios',exact:true}).click();await expect(dialog).toHaveCount(0);
 await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await expect(page).toHaveURL(/login/);
 await page.getByLabel('Correo electrónico',{exact:true}).fill('portal-patient@example.test');await page.getByLabel('Contraseña',{exact:true}).fill('Patient-browser-123!');await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Mi espacio de paciente',exact:true})).toBeVisible();
 await expect(page.locator('.topbar')).toContainText('Portal del paciente');await expect(page.locator('.profile')).toContainText('Paciente');
 await expect(page.locator('.sidebar').getByRole('link',{name:'Roles y permisos'})).toHaveCount(0);
 await expect(page.locator('.sidebar').getByRole('link',{name:'Pacientes',exact:true})).toHaveCount(0);
 await page.screenshot({path:'test-results/portal-paciente.png',fullPage:true});
 await page.locator('.sidebar').getByRole('link',{name:'Mis radiografías'}).click();
 await expect(page.getByRole('heading',{name:'Mis radiografías',exact:true})).toBeVisible();await expect(page.locator('.radio-record')).toContainText('Estudio propio del portal');
 await expect(page.locator('main')).not.toContainText('Estudio ajeno');await expect(page.getByLabel('Filtrar paciente')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Crear solicitud',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Generar enlace / QR',exact:true})).toHaveCount(0);
 const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'Descargar',exact:true}).click();const download=await downloadPromise;expect(download.suggestedFilename()).toBe('estudio-paciente.pdf');
 await page.getByRole('button',{name:/Notificaciones/}).click();await expect(page.locator('.radio-record')).toContainText('Radiografía recibida');
 await page.locator('.sidebar').getByRole('link',{name:'Mi perfil',exact:true}).click();await expect(page.getByRole('heading',{name:'Mi acceso',exact:true})).toBeVisible();await expect(page.locator('main')).toContainText('Roles asignados: Paciente');
 await page.getByLabel('Apellido materno',{exact:true}).fill('Propio');await page.getByRole('button',{name:'Guardar perfil',exact:true}).click();await expect(page.locator('main')).toContainText('Perfil actualizado');await page.reload();await expect(page.getByLabel('Apellido materno',{exact:true})).toHaveValue('Propio');
 await expect(page.getByRole('button',{name:/baja|Eliminar|Desactivar/i})).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});await expect(page.locator('mat-sidenav')).toBeHidden();await expect(page.getByLabel('Apellido materno',{exact:true})).toBeVisible();await page.screenshot({path:'test-results/perfil-paciente-movil.png',fullPage:true});
 expect(errors).toEqual([]);
});

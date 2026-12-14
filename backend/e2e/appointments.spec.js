import {test,expect} from '@playwright/test';

test('paciente reserva, reprograma y cancela sus citas según el modelo',async({page,request})=>{
 test.setTimeout(60000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const login=async correo=>{const r=await request.post('/api/v1/login',{data:{correo,contrasena:'Testing-only-123!'}});expect(r.ok()).toBeTruthy();return (await r.json()).token;};
 const admin=await login('admin@example.test'),headers={Authorization:'Bearer '+admin};
 const create=async(resource,correo,nombre)=>{const r=await request.post('/api/v1/'+resource,{headers,data:{nombre,correo,contrasena:'Testing-only-123!',estado:'1'}});expect(r.status(),await r.text()).toBe(201);return (await r.json()).id;};
 const doctor=await create('odontologos','citas-browser-doctor@example.test','Odontólogo citas navegador');
 const patient=await create('pacientes','citas-browser-patient@example.test','Paciente citas propias');
 const other=await create('pacientes','citas-browser-other@example.test','Paciente citas ajenas');
 for(const id of [patient,other])expect((await request.post('/api/v1/patient-assignments',{headers,data:{paciente_id:id,odontologo_id:doctor}})).status()).toBe(201);
 expect((await request.post('/api/v1/appointments',{headers,data:{paciente_id:other,odontologo_id:doctor,fecha_cita:'2031-06-10',hora_inicio:'09:00',hora_fin:'09:30',motivo_consulta:'Consulta del paciente ajeno'}})).status()).toBe(201);
 const patientToken=await login('citas-browser-patient@example.test');await page.goto('/login');await page.evaluate(token=>sessionStorage.setItem('clinica-token',token),patientToken);await page.goto('/dashboard');
 await page.locator('.sidebar').getByRole('link',{name:'Mis citas',exact:true}).click();await expect(page.getByRole('heading',{name:'Mis citas',exact:true})).toBeVisible();
 await expect(page.locator('.appointment-record')).toHaveCount(0);await page.getByRole('button',{name:'Reservar cita',exact:true}).click();
 await expect(page.getByLabel('Paciente',{exact:true})).toHaveCount(0);await expect(page.getByLabel('Odontólogo',{exact:true})).toContainText('Odontólogo citas navegador');
 await page.getByLabel('Fecha de la cita',{exact:true}).fill('2031-06-10');await page.getByLabel('Hora de inicio',{exact:true}).fill('09:15');await page.getByLabel('Hora de fin',{exact:true}).fill('09:45');await page.getByLabel('Motivo de consulta',{exact:true}).fill('Consulta propia de prueba');
 await page.getByRole('button',{name:'Confirmar reserva',exact:true}).click();await expect(page.locator('[role="alert"]')).toContainText('se cruza');
 await page.getByLabel('Hora de inicio',{exact:true}).fill('09:30');await page.getByLabel('Hora de fin',{exact:true}).fill('10:00');await page.getByRole('button',{name:'Confirmar reserva',exact:true}).click();
 await expect(page.locator('[role="status"]')).toContainText('Cita reservada');await expect(page.locator('.appointment-record')).toHaveCount(1);await expect(page.locator('.appointment-record')).toContainText('10/06/2031');await expect(page.locator('.appointment-record')).toContainText('09:30–10:00');await expect(page.locator('main')).not.toContainText('Consulta del paciente ajeno');
 await page.getByRole('button',{name:'Reprogramar',exact:true}).click();await page.getByLabel('Hora de inicio',{exact:true}).fill('10:30');await page.getByLabel('Hora de fin',{exact:true}).fill('11:00');await page.getByRole('button',{name:'Guardar reprogramación',exact:true}).click();await expect(page.locator('.appointment-record')).toContainText('10:30–11:00');
 await page.getByRole('button',{name:'Cancelar cita',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByRole('button',{name:'Cancelar cita',exact:true}).click();await expect(dialog).toHaveCount(0);await expect(page.locator('.appointment-record')).toContainText('Cancelada');
 await page.getByRole('button',{name:'Reservar cita',exact:true}).click();await page.getByLabel('Fecha de la cita',{exact:true}).fill('2031-06-10');await page.getByLabel('Hora de inicio',{exact:true}).fill('10:30');await page.getByLabel('Hora de fin',{exact:true}).fill('11:00');await page.getByLabel('Motivo de consulta',{exact:true}).fill('Horario recuperado');await page.getByRole('button',{name:'Confirmar reserva',exact:true}).click();await expect(page.locator('.appointment-record')).toHaveCount(2);
 await page.screenshot({path:'test-results/paciente-mis-citas.png',fullPage:true});await page.setViewportSize({width:390,height:844});await expect(page.locator('mat-sidenav')).toBeHidden();await expect(page.getByRole('heading',{name:'Mis citas',exact:true})).toBeVisible();await page.screenshot({path:'test-results/paciente-mis-citas-movil.png',fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
 await page.setViewportSize({width:1280,height:720});await page.evaluate(token=>sessionStorage.setItem('clinica-token',token),admin);await page.goto('/citas');await expect(page.getByRole('heading',{name:'Citas',exact:true})).toBeVisible();await expect(page.locator('main')).toContainText('Consulta del paciente ajeno');
 expect(errors).toEqual([]);
});

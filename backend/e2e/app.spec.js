import {test,expect} from '@playwright/test';
test('acceso y pantallas de pacientes y radiografías',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto('/');await expect(page).toHaveURL(/login/);await expect(page.getByRole('button',{name:'Iniciar sesión',exact:true})).toBeVisible();
 await page.goto('/login');await page.getByLabel('Correo electrónico').fill('admin@example.test');await page.getByLabel('Contraseña',{exact:true}).fill('Testing-only-123!');await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();await expect(page).toHaveURL(/dashboard/);
 for(const route of ['modulos/medicos','modulos/pacientes','perfil','configuracion','roles','radiografias']){
  await page.goto('/'+route);await expect(page.locator('h1').first()).toBeVisible();await expect(page.locator('.error-banner')).toHaveCount(0);
 }
 await expect(page.locator('.nav-item').first()).toHaveCSS('display','flex');
 for(const key of ['citas','horarios','antecedentes','recetas'])await expect(page.locator(`a[href="/modulos/${key}"]`)).toHaveCount(0);
 await expect(page.getByRole('link',{name:'Ver sitio público',exact:true})).toHaveCount(0);
 await page.screenshot({path:'test-results/administracion.png',fullPage:true});expect(errors).toEqual([]);
});

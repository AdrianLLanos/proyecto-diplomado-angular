import {test,expect} from '@playwright/test';
test('acceso y pantallas de pacientes y radiografías',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 const publicRequests=[];const publicRequest=r=>{if(r.url().includes('/api/'))publicRequests.push(r.url());};page.on('request',publicRequest);
 await page.goto('/');await expect(page).toHaveURL(/sitio\/home/);await expect(page.getByRole('heading',{name:'Cuidamos de tu sonrisa'})).toBeVisible();
 const image=page.getByAltText('Atención odontológica en un consultorio dental');await expect(image).toBeVisible();await expect(image).toHaveJSProperty('naturalWidth',1680);expect(publicRequests).toEqual([]);page.off('request',publicRequest);
 await page.screenshot({path:'test-results/portada-escritorio.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();await page.screenshot({path:'test-results/portada-movil.png',fullPage:true});await page.setViewportSize({width:1280,height:720});
 await page.getByRole('link',{name:'Ingresar al sistema'}).click();await expect(page).toHaveURL(/login/);await expect(page.getByRole('link',{name:'Volver a la portada'})).toBeVisible();await page.getByLabel('Correo electrónico').fill('admin@example.test');await page.getByLabel('Contraseña',{exact:true}).fill('Testing-only-123!');await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();await expect(page).toHaveURL(/dashboard/);
 for(const route of ['modulos/medicos','modulos/pacientes','perfil','configuracion','roles','radiografias']){
  await page.goto('/'+route);await expect(page.locator('h1').first()).toBeVisible();await expect(page.locator('.error-banner')).toHaveCount(0);
 }
 await expect(page.locator('.nav-item').first()).toHaveCSS('display','flex');
 for(const key of ['citas','horarios','antecedentes','recetas'])await expect(page.locator(`a[href="/modulos/${key}"]`)).toHaveCount(0);
 await expect(page.getByRole('link',{name:'Ver sitio público',exact:true})).toHaveCount(0);
 await page.screenshot({path:'test-results/administracion.png',fullPage:true});expect(errors).toEqual([]);
});

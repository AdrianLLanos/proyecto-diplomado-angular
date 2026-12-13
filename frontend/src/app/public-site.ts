import {Component} from '@angular/core';
import {RouterLink} from '@angular/router';
import {MATERIAL} from './material';

@Component({standalone:true,imports:[RouterLink,...MATERIAL],template:`
  <div class="public-site">
    <header class="public-nav">
      <a routerLink="/sitio/home" class="brand" aria-label="Clínica Odontológica San Martín, inicio">
        <span class="brand-mark"><mat-icon>health_and_safety</mat-icon></span>
        <span>Clínica Odontológica<small>San Martín</small></span>
      </a>
      <nav aria-label="Navegación principal">
        <a routerLink="/sitio/home">Inicio</a>
        <a href="#como-funciona">Cómo funciona</a>
        <a mat-stroked-button routerLink="/login">Ingresar</a>
      </nav>
    </header>

    <section class="public-hero" aria-labelledby="portada-titulo">
      <div>
        <p class="eyebrow">CLÍNICA ODONTOLÓGICA SAN MARTÍN</p>
        <h1 id="portada-titulo">Cuidamos de tu sonrisa</h1>
        <p>Un espacio para gestionar pacientes y recibir las radiografías de CERPAX directamente, para que el odontólogo pueda consultarlas sin que el paciente tenga que recogerlas y transportarlas.</p>
        <a mat-flat-button routerLink="/login">Ingresar al sistema <mat-icon iconPositionEnd>arrow_forward</mat-icon></a>
      </div>
      <img src="/assets/images/banner3.jpg" alt="Atención odontológica en un consultorio dental" width="1680" height="900" fetchpriority="high">
    </section>

    <section class="public-section" id="como-funciona" aria-labelledby="flujo-titulo">
      <p class="eyebrow">PACIENTES Y RADIOGRAFÍAS</p>
      <h2 id="flujo-titulo">La radiografía llega directamente a tu odontólogo</h2>
      <p>El paciente acude a CERPAX para realizarse el estudio. La entrega del archivo se gestiona desde el sistema.</p>
      <div class="public-cards">
        <article class="panel settings-panel"><mat-icon>assignment</mat-icon><h3>1. Solicitud del estudio</h3><p>El odontólogo registra la solicitud y la relaciona con su paciente.</p></article>
        <article class="panel settings-panel"><mat-icon>upload_file</mat-icon><h3>2. Entrega desde CERPAX</h3><p>CERPAX recibe un enlace autorizado para cargar la radiografía correspondiente.</p></article>
        <article class="panel settings-panel"><mat-icon>medical_information</mat-icon><h3>3. Consulta del resultado</h3><p>El odontólogo recibe una notificación y puede consultar el archivo desde el sistema.</p></article>
      </div>
    </section>

    <footer class="public-footer">Clínica Odontológica San Martín · Gestión de pacientes y radiografías dentales</footer>
  </div>
`,styles:`
  .public-hero img{height:auto;aspect-ratio:1.6;object-fit:cover}
  .public-cards .settings-panel{margin-bottom:0}
  .public-cards mat-icon{color:#087e89;margin-bottom:14px}
  .public-cards h3{font-size:17px;line-height:1.4}
  .public-cards p{margin-bottom:0}
  #como-funciona{scroll-margin-top:24px}
  @media(max-width:700px){.public-nav{justify-content:center}.public-nav nav{width:100%;justify-content:center}.public-nav .brand{padding-bottom:8px}.public-hero{gap:28px}.public-hero img{max-height:280px}}
`})
export class PublicSite {}

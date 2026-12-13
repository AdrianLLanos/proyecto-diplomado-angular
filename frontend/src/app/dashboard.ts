import {Component,inject,signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {RouterLink} from '@angular/router';
import {MATERIAL} from './material';
import {Api,errorText} from './api';
@Component({standalone:true,imports:[CommonModule,RouterLink,...MATERIAL],template:`
  <div class="page-heading"><div><p class="eyebrow">PACIENTES Y RADIOGRAFÍAS</p><h1>Resumen de actividad</h1><p>Gestiona los pacientes y consulta los estudios recibidos desde CERPAX.</p></div>@if(api.can('radiografias')){<a mat-flat-button routerLink="/radiografias"><mat-icon>medical_information</mat-icon> Radiografías / CERPAX</a>}</div>
  @if(loading()){<mat-progress-bar mode="indeterminate"/>}@if(error()){<div class="error-banner">{{error()}} <button mat-button (click)="load()">Reintentar</button></div>}
  <section class="metrics">@for(m of data()?.metrics;track m.key){<a class="metric-card" [routerLink]="['/modulos',m.key]"><div class="metric-icon"><mat-icon>{{icons[m.key]}}</mat-icon></div><span>{{m.label}}</span><strong>{{m.value}}</strong><small>Ver registros <mat-icon>arrow_forward</mat-icon></small></a>}</section>
  <section class="panel quick-panel"><h2>Accesos rápidos</h2><p>Continúa con las tareas de tu clínica.</p>@if(api.can('pacientes')){<a routerLink="/modulos/pacientes"><mat-icon>person_add</mat-icon><span>Pacientes<small>Registro y datos de contacto</small></span><mat-icon>chevron_right</mat-icon></a>}@if(api.can('radiografias')||api.can('asignaciones','manage')){<a routerLink="/radiografias"><mat-icon>medical_information</mat-icon><span>{{api.can('radiografias')?'Radiografías / CERPAX':'Asignar pacientes'}}<small>Solicitudes, entrega y seguimiento</small></span><mat-icon>chevron_right</mat-icon></a>}@if(api.can('roles')){<a routerLink="/roles"><mat-icon>admin_panel_settings</mat-icon><span>Roles y permisos<small>Acceso autorizado al sistema</small></span><mat-icon>chevron_right</mat-icon></a>}<div class="care-note"><mat-icon>favorite</mat-icon><h3>Radiografías disponibles para la atención</h3><p>Relaciona cada estudio recibido con su paciente y odontólogo responsable.</p></div></section>
`})
export class Dashboard {
  api=inject(Api);data=signal<any>(null);loading=signal(true);error=signal('');icons:Record<string,string>={pacientes:'groups',medicos:'medical_services'};
  constructor(){this.load();}load(){this.loading.set(true);this.error.set('');this.api.get('/dashboard').subscribe({next:d=>{this.data.set(d);this.loading.set(false);},error:e=>{this.error.set(errorText(e));this.loading.set(false);}});}
}

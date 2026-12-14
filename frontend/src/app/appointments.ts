import {Component,inject,signal,effect} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule,NgForm} from '@angular/forms';
import {MatDialog,MAT_DIALOG_DATA} from '@angular/material/dialog';
import {Api,errorText} from './api';
import {MATERIAL} from './material';

@Component({standalone:true,imports:[...MATERIAL],template:`<h2 mat-dialog-title>Cancelar cita</h2><mat-dialog-content><p>¿Quieres cancelar la cita de {{data.paciente}} del {{data.fecha_cita}} a las {{data.hora_inicio.slice(0,5)}}?</p><p>El horario quedará disponible para una nueva reserva.</p></mat-dialog-content><mat-dialog-actions align="end"><button mat-button [mat-dialog-close]="false">Volver</button><button mat-flat-button [mat-dialog-close]="true">Cancelar cita</button></mat-dialog-actions>`})
export class CancelAppointment {data=inject<any>(MAT_DIALOG_DATA);}

@Component({standalone:true,imports:[CommonModule,FormsModule,...MATERIAL],template:`
 <div class="page-heading"><div><p class="eyebrow">AGENDA ODONTOLÓGICA</p><h1>{{api.isPatient()?'Mis citas':'Citas'}}</h1><p>{{api.isPatient()?'Reserva, consulta, reprograma o cancela tus propias citas.':'Gestiona las citas de los pacientes autorizados.'}}</p></div>@if(api.can('citas','create')){<button mat-flat-button (click)="start()"><mat-icon>add</mat-icon>{{api.isPatient()?'Reservar cita':'Nueva cita'}}</button>}</div>
 @if(error()){<p class="error-banner" role="alert">{{error()}}</p>}@if(message()){<p class="info-banner" role="status">{{message()}}</p>}
 @if(showForm){<section class="panel settings-panel"><h2>{{editing?'Reprogramar cita':'Nueva reserva'}}</h2><form #form="ngForm" (ngSubmit)="save(form)"><div class="form-grid">
 @if(!api.isPatient()){
  @if(!editing){<mat-form-field appearance="outline"><mat-label>Buscar paciente</mat-label><input matInput name="search" [(ngModel)]="search" (ngModelChange)="options()"></mat-form-field>}
  <mat-form-field appearance="outline"><mat-label>Paciente</mat-label><mat-select name="paciente" [(ngModel)]="draft.paciente_id" required [disabled]="!!editing">@for(p of patients();track p.id){<mat-option [value]="''+p.id">{{p.label}}</mat-option>}</mat-select></mat-form-field>
 }
 <mat-form-field appearance="outline"><mat-label>Odontólogo</mat-label><mat-select name="odontologo" [(ngModel)]="draft.odontologo_id" required>@for(d of doctors();track d.id){<mat-option [value]="''+d.id">{{d.label}}</mat-option>}</mat-select></mat-form-field>
 <mat-form-field appearance="outline"><mat-label>Fecha de la cita</mat-label><input matInput type="date" name="fecha" [(ngModel)]="draft.fecha_cita" [min]="today" required></mat-form-field>
 <mat-form-field appearance="outline"><mat-label>Hora de inicio</mat-label><input matInput type="time" name="inicio" [(ngModel)]="draft.hora_inicio" required></mat-form-field>
 <mat-form-field appearance="outline"><mat-label>Hora de fin</mat-label><input matInput type="time" name="fin" [(ngModel)]="draft.hora_fin" required></mat-form-field>
 <mat-form-field appearance="outline" class="full-width"><mat-label>Motivo de consulta</mat-label><textarea matInput name="motivo" [(ngModel)]="draft.motivo_consulta" maxlength="2000" rows="3"></textarea></mat-form-field>
 </div><p>La reserva requiere un odontólogo asignado al paciente. El sistema comprueba que el horario esté disponible.</p><div class="radio-actions"><button mat-button type="button" (click)="showForm=false" [disabled]="busy()">Volver</button><button mat-flat-button type="submit" [disabled]="busy()">{{busy()?'Guardando…':editing?'Guardar reprogramación':'Confirmar reserva'}}</button></div></form></section>}
 <section class="panel settings-panel"><h2>{{api.isPatient()?'Mis citas registradas':'Citas registradas'}}</h2><div class="radio-form">
 <mat-form-field appearance="outline"><mat-label>Filtrar por fecha</mat-label><input matInput type="date" [(ngModel)]="date" (ngModelChange)="page=0;load()"></mat-form-field>
 <mat-form-field appearance="outline"><mat-label>Estado</mat-label><mat-select [(ngModel)]="state" (selectionChange)="page=0;load()"><mat-option value="">Todos</mat-option><mat-option value="Reservada">Reservada</mat-option><mat-option value="Cancelada">Cancelada</mat-option></mat-select></mat-form-field><button mat-stroked-button (click)="load()">Actualizar</button></div>
 @if(loading()){<mat-progress-bar mode="indeterminate"/>}
 @for(c of rows();track c.id){<article class="radio-record appointment-record"><div><strong>{{c.fecha_cita|date:'dd/MM/yyyy'}} · {{c.hora_inicio.slice(0,5)}}–{{c.hora_fin.slice(0,5)}}</strong><p>{{c.paciente}} · {{c.odontologo}}</p><p>{{c.motivo_consulta}}</p><small>Turno {{c.numero_turno}} · </small><span class="status-chip" [class.inactive]="c.estado==='Cancelada'">{{c.estado}}</span></div>@if(c.estado==='Reservada'&&api.can('citas','update')){<div class="radio-actions"><button mat-stroked-button [disabled]="busy()" (click)="start(c)">Reprogramar</button><button mat-button [disabled]="busy()" (click)="cancel(c)">Cancelar cita</button></div>}</article>}@empty{@if(!loading()){<p>{{api.isPatient()?'No tienes citas con estos filtros.':'No hay citas con estos filtros.'}}</p>}}
 <div class="radio-actions"><button mat-button [disabled]="page===0" (click)="page=page-1;load()">Anterior</button><span>Página {{page+1}}</span><button mat-button [disabled]="rows().length<25" (click)="page=page+1;load()">Siguiente</button></div></section>
`})
export class Appointments {
 api=inject(Api);dialog=inject(MatDialog);error=signal('');message=signal('');busy=signal(false);loading=signal(false);rows=signal<any[]>([]);patients=signal<any[]>([]);doctors=signal<any[]>([]);
 today='';state='';date='';page=0;search='';showForm=false;editing='';draft:any={};
 constructor(){effect(()=>{if(!this.api.session())return;if(this.api.can('citas')){this.options();this.load();}else this.error.set('No tienes permiso para consultar citas.');});}
 options(){this.api.get<any>('/appointment-options',{search:this.search}).subscribe({next:r=>{this.patients.set(r.patients);this.doctors.set(r.doctors);this.today=r.today;},error:e=>this.error.set(errorText(e))});}
 start(c?:any){this.error.set('');this.message.set('');this.editing=c?String(c.id):'';this.draft=c?{paciente_id:String(c.paciente_id),odontologo_id:String(c.odontologo_id),fecha_cita:c.fecha_cita,hora_inicio:c.hora_inicio.slice(0,5),hora_fin:c.hora_fin.slice(0,5),motivo_consulta:c.motivo_consulta}:{paciente_id:this.api.isPatient()?this.api.session()?.user.id:'',odontologo_id:this.doctors().length===1?String(this.doctors()[0].id):'',fecha_cita:'',hora_inicio:'',hora_fin:'',motivo_consulta:''};this.showForm=true;}
 load(){if(!this.api.can('citas'))return;this.loading.set(true);this.api.get<any>('/appointments',{page:this.page,fecha:this.date,estado:this.state}).subscribe({next:r=>{this.rows.set(r.rows);this.loading.set(false);},error:e=>{this.error.set(errorText(e));this.loading.set(false);}});}
 save(form:NgForm){if(form.invalid){form.control.markAllAsTouched();return;}this.busy.set(true);this.error.set('');const call=this.editing?this.api.put('/appointments/'+this.editing,this.draft):this.api.post('/appointments',this.draft);call.subscribe({next:()=>{this.busy.set(false);this.showForm=false;this.message.set(this.editing?'Cita reprogramada.':'Cita reservada.');this.page=0;this.load();},error:e=>{this.busy.set(false);this.error.set(errorText(e));}});}
 cancel(c:any){this.dialog.open(CancelAppointment,{data:c,width:'450px',maxWidth:'92vw'}).afterClosed().subscribe(ok=>{if(!ok)return;this.busy.set(true);this.error.set('');this.api.post('/appointments/'+c.id+'/cancel',{}).subscribe({next:()=>{this.busy.set(false);this.message.set('Cita cancelada.');this.load();},error:e=>{this.busy.set(false);this.error.set(errorText(e));}});});}
}

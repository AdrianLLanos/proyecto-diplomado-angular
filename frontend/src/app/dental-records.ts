import {Component,inject,signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule,NgForm} from '@angular/forms';
import {Router} from '@angular/router';
import {MAT_DIALOG_DATA,MatDialogRef} from '@angular/material/dialog';
import {Api,Row,errorText} from './api';
import {MATERIAL} from './material';
import {DentalFields,dentalGroups,emptyDentalRecord} from './dental-fields';

@Component({standalone:true,imports:[CommonModule,FormsModule,DentalFields,...MATERIAL],template:`
  <h2 mat-dialog-title>Ficha odontológica · {{data.patient.nombre_completo||data.patient.nombre}}</h2>
  <mat-dialog-content>
    @if(error()){<p class="error-banner" role="alert">{{error()}}</p>}
    @if(message()){<p class="info-banner" role="status">{{message()}}</p>}
    @if(loading()){<mat-progress-bar mode="indeterminate"/>}
    @if(canCreate()&&!editing()){<button mat-stroked-button (click)="start()"><mat-icon>add</mat-icon>Nueva ficha</button>}
    @if(editing()){
      <form #form="ngForm" (ngSubmit)="save(form)" class="new-dental-record">
        <h3>Nueva atención</h3><p>Se guardará una nueva ficha con tu nombre y la fecha de atención. Las fichas anteriores se conservan.</p>
        <app-dental-fields [model]="draft"/>
        <div class="form-actions"><button mat-button type="button" [disabled]="saving()" (click)="editing.set(false)">Cancelar nueva ficha</button><button mat-flat-button type="submit" [disabled]="saving()">{{saving()?'Guardando…':'Guardar ficha'}}</button></div>
      </form>
    }
    <h3 class="history-heading">Historial de atenciones</h3>
    @for(record of rows();track record.id;let first=$first){
      <details class="clinical-record" [open]="first"><summary>{{record.fecha_atencion|date:'dd/MM/yyyy'}} · {{record.odontologo}}</summary>
        @for(group of groups;track group.title){
          @if(hasGroup(record,group)){<h4>{{group.title}}</h4><dl class="clinical-values">@for(field of group.fields;track field.name){@if(record[field.name]){<div><dt>{{field.label}}</dt><dd>{{record[field.name]}}</dd></div>}}</dl>}
        }
        @if(record.solicitudes?.length){<h4>Radiografías solicitadas</h4>@for(request of record.solicitudes;track request.id){<p>{{request.tipo}} · {{request.estado}}</p>}}
      </details>
    }@empty{@if(!loading()){<p>Todavía no hay fichas odontológicas registradas para este paciente.</p>}}
    <div class="history-paging"><button mat-button [disabled]="page===0||loading()" (click)="page=page-1;load()">Anterior</button><span>Página {{page+1}}</span><button mat-button [disabled]="rows().length<20||loading()" (click)="page=page+1;load()">Siguiente</button></div>
  </mat-dialog-content>
  <mat-dialog-actions align="end">@if(api.can('radiografias')){<button mat-button (click)="radiographs()">Ir a radiografías</button>}<button mat-flat-button mat-dialog-close [disabled]="saving()">Cerrar</button></mat-dialog-actions>
`,styles:`.new-dental-record{margin:20px 0;padding:18px;border:1px solid #d6e8e9;border-radius:12px}.form-actions,.history-paging{display:flex;align-items:center;justify-content:flex-end;gap:12px;margin:20px 0}.history-heading{margin-top:24px}.clinical-record{border:1px solid #dce7ec;border-radius:10px;padding:16px;margin:14px 0}.clinical-record summary{cursor:pointer;font-weight:600;line-height:1.5}.clinical-record h4{margin:20px 0 10px;color:#235361}.clinical-values{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:0}.clinical-values dt{color:#697f8b;font-size:12px;margin-bottom:5px}.clinical-values dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}@media(max-width:600px){.clinical-values{grid-template-columns:1fr}.new-dental-record{padding:12px}.form-actions{flex-wrap:wrap}}`})
export class DentalRecords {
  data=inject<{patient:Row}>(MAT_DIALOG_DATA);api=inject(Api);dialog=inject(MatDialogRef<DentalRecords>);router=inject(Router);
  rows=signal<any[]>([]);loading=signal(false);saving=signal(false);editing=signal(false);error=signal('');message=signal('');page=0;
  groups=dentalGroups;draft=emptyDentalRecord();
  constructor(){this.load();}
  canCreate(){return !!this.api.session()?.user.roles.includes('Doctor')&&this.api.can('fichas','create');}
  hasGroup(record:any,group:{fields:{name:string}[]}){return group.fields.some(field=>record[field.name]);}
  start(){this.draft=emptyDentalRecord();this.error.set('');this.message.set('');this.editing.set(true);}
  path(){return '/records/pacientes/'+this.data.patient.id+'/fichas';}
  load(){this.loading.set(true);this.error.set('');this.api.get<{rows:any[]}>(this.path(),{page:this.page}).subscribe({next:d=>{this.rows.set(d.rows);this.loading.set(false);},error:e=>{this.error.set(errorText(e));this.loading.set(false);}});}
  save(form:NgForm){if(form.invalid){form.control.markAllAsTouched();return;}this.saving.set(true);this.error.set('');this.api.post<{solicitud_id?:string}>(this.path(),this.draft).subscribe({next:d=>{this.saving.set(false);this.editing.set(false);this.page=0;this.message.set(d.solicitud_id?'Ficha guardada y solicitud de radiografía creada.':'Ficha guardada en el historial.');this.load();},error:e=>{this.saving.set(false);this.error.set(errorText(e));}});}
  radiographs(){this.dialog.close();this.router.navigateByUrl('/radiografias');}
}

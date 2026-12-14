import {Component,inject,signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule,NgForm} from '@angular/forms';
import {MAT_DIALOG_DATA,MatDialogRef} from '@angular/material/dialog';
import {Api,Module,Row,Field,errorText} from './api';
import {MATERIAL} from './material';
import {FileInput} from './file-input';
import {MatCheckboxModule} from '@angular/material/checkbox';
import {DentalFields,emptyDentalRecord,hasDentalData} from './dental-fields';
@Component({standalone:true,imports:[CommonModule,FormsModule,FileInput,MatCheckboxModule,DentalFields,...MATERIAL],template:`
  <h2 mat-dialog-title>{{original.id?'Editar':'Nuevo registro'}} · {{module.label}}</h2>
  <form #form="ngForm" (ngSubmit)="save(form)"><mat-dialog-content>
    @if(error()){<p class="error-banner">{{error()}}</p>}
    @if(module.key==='pacientes'){<h3>Datos personales</h3>}
    <div class="form-grid">@for(f of module.fields;track f.name){@if(!skip(f)){<div [class.full-width]="f.type==='textarea'||f.type==='json'">
      @if(f.reference){<div class="lookup-search"><input [attr.aria-label]="'Buscar '+f.label" [placeholder]="'Buscar '+f.label.toLowerCase()+'…'" (input)="searchLookup(f,$any($event.target).value)"></div>}
      @if(isFile(f)){<app-file-input [label]="f.label" [(value)]="model[f.name]" [multiple]="f.type==='json'" [publish]="module.key==='aplicacion'" [module]="module.key" [record]="original.id||''"/>}@else{<mat-form-field appearance="outline"><mat-label>{{f.label}}</mat-label>
        @if(f.type==='boolean'){<mat-select [name]="f.name" [(ngModel)]="model[f.name]"><mat-option [value]="true">Sí</mat-option><mat-option [value]="false">No</mat-option></mat-select>}@else if(f.options||f.reference){<mat-select [name]="f.name" [(ngModel)]="model[f.name]" [required]="f.required"><mat-option [value]="null">Sin seleccionar</mat-option>@if(f.options){@for(option of f.options;track option){<mat-option [value]="option">{{optionLabel(option)}}</mat-option>}}@else{@for(option of lookups()[f.name]||[];track option.id){<mat-option [value]="option.id">{{option.label}}</mat-option>}}</mat-select>}
        @else if(f.type==='textarea'||f.type==='json'){<textarea matInput [name]="f.name" [(ngModel)]="model[f.name]" [required]="f.required" rows="4"></textarea>}
        @else{<input matInput [name]="f.name" [(ngModel)]="model[f.name]" [type]="f.type" [required]="f.required&&!f.secret" [attr.maxlength]="f.maxLength||null" [step]="f.type==='number'?'any':null" [autocomplete]="f.secret?'new-password':'off'">}
        @if(f.secret){<mat-hint>{{module.key==='pacientes'?'Acceso del paciente: mínimo 12 caracteres. Deja vacío para conservar su contraseña.':original.id?'Deja vacío para conservar el valor actual':'Opcional para usuarios que no inician sesión'}}</mat-hint>}
      </mat-form-field>}</div>}}</div>
    @if(canRegisterDental()){
      <section class="dental-registration"><h3>Ficha odontológica</h3>
        @if(original.id){<mat-checkbox name="registrar_ficha" [(ngModel)]="addDental">Registrar una nueva ficha en esta atención</mat-checkbox>}
        @if(!original.id||addDental){<p>Registra los antecedentes y la exploración bucal de esta atención. La ficha se guardará con tu nombre y conservará el historial.</p><app-dental-fields [model]="dental"/>}
      </section>
    }
    </mat-dialog-content><mat-dialog-actions align="end"><button mat-button type="button" [disabled]="saving()" (click)="dialog.close()">Cancelar</button><button mat-flat-button type="submit" [disabled]="saving()">{{saving()?'Guardando…':'Guardar cambios'}}</button></mat-dialog-actions></form>
`,styles:`.dental-registration{border-top:1px solid #dce7ec;margin-top:20px;padding-top:24px}.dental-registration>p{font-size:13px;margin:12px 0}.dental-registration>h3{font-size:19px;color:#235361}`})
export class Editor {
  dental=emptyDentalRecord();addDental=false;
  canRegisterDental(){return this.module.key==='pacientes'&&!!this.api.session()?.user.roles.includes('Doctor')&&this.api.can('fichas','create');}
  isFile(f:Field){return ['foto','archivo','logotipo','icono_sitio'].includes(f.name);}
  specialJson(f:Field){return this.isFile(f);}
  skip(f:Field){return f.readOnly;}
  data=inject<{module:Module;row?:Row}>(MAT_DIALOG_DATA);dialog=inject(MatDialogRef<Editor>);api=inject(Api);module=this.data.module;original:Partial<Row>=this.data.row||{};model:Record<string,any>={};saving=signal(false);error=signal('');lookups=signal<Record<string,{id:string;label:string}[]>>({});timers:Record<string,ReturnType<typeof setTimeout>>={};
  constructor(){for(const f of this.module.fields){let v=this.original[f.name];if(f.secret)v='';else if(v!=null&&f.type==='json'&&!this.specialJson(f))v=typeof v==='string'?v:JSON.stringify(v,null,2);else if(v!=null&&f.reference)v=String(v);else if(v!=null&&f.options)v=String(v);else if(v&&f.type==='date')v=String(v).slice(0,10);else if(v&&f.type==='datetime-local')v=String(v).slice(0,16);this.model[f.name]=v??(f.name==='estado'&&f.options?.includes('1')?'1':null);if(f.reference)this.lookup(f,'');}}
  searchLookup(f:Field,text:string){clearTimeout(this.timers[f.name]);this.timers[f.name]=setTimeout(()=>this.lookup(f,text),300);}
  lookup(f:Field,search:string){this.api.get<{rows:{id:string;label:string}[]}>('/lookups/'+f.reference,{search}).subscribe({next:d=>{const rows=d.rows.map(r=>({...r,id:String(r.id)}));const selected=this.model[f.name];if(selected&&!rows.some(r=>r.id===String(selected)))rows.unshift({id:String(selected),label:'Registro '+selected});this.lookups.update(v=>({...v,[f.name]:rows}));},error:e=>this.error.set(errorText(e))});}
  optionLabel(v:string){return ({'0':'Inactivo','1':'Activo',male:'Masculino',female:'Femenino'} as Record<string,string>)[v]||v;}
  save(form:NgForm){
    if(form.invalid){form.control.markAllAsTouched();return;}
    const registerDental=this.canRegisterDental()&&(!this.original.id||this.addDental);
    if(registerDental&&this.addDental&&!hasDentalData(this.dental)){this.error.set('Completa al menos un dato para registrar la nueva ficha.');return;}
    this.saving.set(true);this.error.set('');const body={...this.model};
    if(registerDental&&hasDentalData(this.dental))body['ficha_odontologica']={...this.dental};
    const path='/records/'+this.module.key;
    const request=this.original.id?this.api.put(path+'/'+this.original.id,body):this.api.post(path,body);
    request.subscribe({next:r=>this.dialog.close(r),error:e=>{this.error.set(errorText(e));this.saving.set(false);}});
  }
}

import {Component,Input} from '@angular/core';
import {ControlContainer,FormsModule,NgForm} from '@angular/forms';
import {MATERIAL} from './material';

export interface DentalField {name:string;label:string;maxLength?:number;}
export const dentalGroups:{title:string;fields:DentalField[]}[]=[
  {title:'Antecedentes',fields:[{name:'antecedentes_personales',label:'Antecedentes personales'},{name:'antecedentes_familiares',label:'Antecedentes familiares'}]},
  {title:'Consulta',fields:[{name:'motivo_consulta',label:'Motivo de consulta',maxLength:2000}]},
  {title:'Exploración bucal',fields:[{name:'labios',label:'Labios'},{name:'vestibulos',label:'Vestíbulos'},{name:'lengua',label:'Lengua'},{name:'encias',label:'Encías'},{name:'paladar',label:'Paladar'},{name:'atm',label:'ATM (articulación temporomandibular)'},{name:'piso_boca',label:'Piso de boca'},{name:'carrillos',label:'Carrillos'},{name:'oclusion',label:'Oclusión'}]},
];
export function emptyDentalRecord():Record<string,string>{
  const now=new Date(),fecha=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  return {fecha_atencion:fecha,...Object.fromEntries(dentalGroups.flatMap(group=>group.fields.map(field=>[field.name,'']))),pedido_radiografia:''};
}
export function hasDentalData(record:Record<string,string>){return Object.entries(record).some(([key,value])=>key!=='fecha_atencion'&&String(value||'').trim());}

@Component({selector:'app-dental-fields',standalone:true,imports:[FormsModule,...MATERIAL],
viewProviders:[{provide:ControlContainer,useExisting:NgForm}],template:`
  <section class="dental-form" aria-label="Datos de la ficha odontológica">
    <mat-form-field appearance="outline"><mat-label>Fecha de atención</mat-label><input matInput type="date" name="ficha_fecha_atencion" [(ngModel)]="model['fecha_atencion']" required></mat-form-field>
    @for(group of groups;track group.title){
      <h4>{{group.title}}</h4><div class="form-grid">
        @for(field of group.fields;track field.name){<mat-form-field appearance="outline" [class.full-width]="group.fields.length===1"><mat-label>{{field.label}}</mat-label><textarea matInput [name]="'ficha_'+field.name" [(ngModel)]="model[field.name]" [maxlength]="limit(field)" rows="2"></textarea></mat-form-field>}
      </div>
    }
    <h4>Pedido de exámenes</h4>
    <mat-form-field appearance="outline" class="study-field"><mat-label>Pedido de radiografía</mat-label><input matInput name="ficha_pedido_radiografia" [(ngModel)]="model['pedido_radiografia']" maxlength="150" placeholder="Tipo de estudio solicitado"><mat-hint>Si completas este campo, al guardar se crea la solicitud para CERPAX.</mat-hint></mat-form-field>
  </section>
`,styles:`.dental-form{padding-top:12px}.dental-form>h4{font-size:15px;margin:20px 0 0;color:#235361}.dental-form .form-grid{gap:0 16px}.study-field{width:100%;margin-top:12px}.dental-form>mat-form-field:first-child{width:100%;max-width:320px}`})
export class DentalFields {
  @Input({required:true}) model!:Record<string,string>;
  groups=dentalGroups;
  limit(field:{maxLength?:number}){return field.maxLength||4000;}
}

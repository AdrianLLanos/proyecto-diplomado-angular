import {fail} from './validation.js';

// Los alias proceden únicamente del código de las consultas, nunca de una petición.
export const fullNameSql=alias=>`concat_ws(' ',NULLIF(btrim(${alias}.nombre),''),NULLIF(btrim(${alias}.apellido_paterno),''),NULLIF(btrim(${alias}.apellido_materno),''))`;

export function personNames(input){
  const result={};
  for(const key of ['nombre','apellido_paterno','apellido_materno']){
    if(!Object.hasOwn(input,key))continue;
    const value=input[key]??'';
    if(typeof value!=='string')fail('Los nombres y apellidos deben ser texto');
    const trimmed=value.trim(),max=key==='nombre'?255:150;
    if((key==='nombre'&&!trimmed)||trimmed.length>max)fail(key==='nombre'?'Escribe un nombre válido':'El apellido no puede superar 150 caracteres');
    result[key]=trimmed;
  }
  return result;
}

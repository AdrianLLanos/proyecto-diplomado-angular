export function fail(message,status=422){throw Object.assign(new Error(message),{status});}
export function validId(value){if(!/^[1-9]\d*$/.test(String(value)))fail('Identificador inválido');return String(value);}
export function validate(fields,input,creating=true){
  const result={};
  for(const f of fields){
    if(f.readOnly)continue;
    let value=input[f.name];
    if(f.secret && (value===''||value===undefined)) {if(creating&&f.required&&f.name!=='contrasena')fail(`${f.label} es obligatorio`);continue;}
    if(value===undefined){if(creating&&f.required)fail(`${f.label} es obligatorio`);continue;}
    if(value==='')value=null;
    if(value===null){if(f.required)fail(`${f.label} es obligatorio`);if(!f.hasDefault)result[f.name]=null;continue;}
    if(f.type==='number'){value=Number(value);if(!Number.isFinite(value))fail(`${f.label} debe ser un número`);}
    if(f.options&&!f.options.map(String).includes(String(value)))fail(`${f.label}: opción inválida`);
    if(f.maxLength&&String(value).length>f.maxLength)fail(`${f.label} supera ${f.maxLength} caracteres`);
    if(f.name==='correo'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))fail('Correo electrónico inválido');
    if(f.name==='contrasena'&&String(value).length<8)fail('La contraseña debe tener al menos 8 caracteres');
    if(f.type==='json'&&typeof value==='string'){try{value=JSON.parse(value);}catch{fail(`${f.label}: JSON inválido`);}}
    result[f.name]=value;
  }
  return result;
}
export function validateDates(data){
  for(const [name,value] of Object.entries(data)){
    if(!name.startsWith('fecha')||!value)continue;
    dateOnly(value);
  }
}
export function dateOnly(value){
  const text=String(value||'').slice(0,10),date=new Date(text+'T12:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(text)||Number.isNaN(+date)||date.toISOString().slice(0,10)!==text)fail('Fecha inválida');
  return text;
}

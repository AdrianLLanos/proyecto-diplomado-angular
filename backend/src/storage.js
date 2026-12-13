import {createClient} from '@supabase/supabase-js';
import {config} from './config.js';
import {fail} from './validation.js';

let client;
let testStorage;
export function useTestStorage(storage){
 if(process.env.NODE_ENV!=='test')throw new Error('Solo disponible en pruebas');
 testStorage=storage;
}
export function radiographyStorage(){
 if(process.env.NODE_ENV==='test'&&testStorage)return testStorage;
 if(!config.supabaseUrl||!config.supabaseSecretKey) fail('El almacenamiento de radiografías aún no está configurado',503);
 client ||= createClient(config.supabaseUrl,config.supabaseSecretKey,{auth:{autoRefreshToken:false,persistSession:false}});
 return client.storage.from(config.storageBucket);
}

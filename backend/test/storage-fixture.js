import express from 'express';
import {useTestStorage} from '../src/storage.js';

// El navegador prueba la carga firmada sin escribir en Supabase ni usar sus claves.
export async function storageFixture(){
  const files=new Map(),uploads=new Set(),app=express();
  app.put('/test-storage/upload/:key',express.raw({type:()=>true,limit:'50mb'}),(req,res)=>{
    const key=req.params.key;
    if(!uploads.delete(key))return res.sendStatus(410);
    files.set(key,{bytes:Buffer.from(req.body),type:req.get('content-type')});
    res.json({ok:true});
  });
  app.get('/test-storage/file/:key',(req,res)=>{
    const file=files.get(req.params.key);
    if(!file)return res.sendStatus(404);
    res.writeHead(200,{'Content-Type':file.type,'Content-Length':file.bytes.length,'Content-Disposition':'attachment; filename="radiografia.pdf"'});
    res.end(file.bytes);
  });
  const base='http://127.0.0.1:3002/test-storage';
  useTestStorage({
    async createSignedUploadUrl(path){uploads.add(path);return {data:{path,signedUrl:`${base}/upload/${encodeURIComponent(path)}`},error:null};},
    async list(folder,{search}={}){
      const data=[...files].filter(([path])=>path.startsWith(folder+'/')&&(!search||path.endsWith(search))).map(([path,file])=>({name:path.split('/').pop(),metadata:{size:file.bytes.length}}));
      return {data,error:null};
    },
    async createSignedUrl(path){return {data:{signedUrl:`${base}/file/${encodeURIComponent(path)}`},error:files.has(path)?null:new Error('Archivo de prueba no encontrado')};},
  });
  return {handle:app};
}

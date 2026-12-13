import {fixture} from '../test/fixture.js';
import {createServer} from 'node:http';
const db=await fixture();
const {storageFixture}=await import('../test/storage-fixture.js');
const storage=await storageFixture();
const {createApp}=await import('../src/app.js');
const app=createApp();
const server=createServer((req,res)=>req.url.startsWith('/test-storage/')?storage.handle(req,res):app(req,res)).listen(3002,'127.0.0.1',()=>console.log('Servidor de prueba listo'));
async function stop(){server.close();await db.pool.end();process.exit(0);}
process.on('SIGTERM',stop);process.on('SIGINT',stop);

// Single-instance Render preview only. Prefer external PostgreSQL for durable storage.
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {openDatabase} from './database.js';

export async function previewDatabase() {
    const {initdb,pg_ctl}=await import('@embedded-postgres/linux-x64');
    const dir=join(import.meta.dirname,'../.preview');
    mkdirSync(dir,{recursive:true,mode:0o700});
    // Loopback only. Generate credentials per instance, outside the cluster directory.
    const secret=join(dir,'password');
    if(!existsSync(secret)) writeFileSync(secret,randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'});
    const data=join(dir,'cluster');
    if (!existsSync(join(data,'PG_VERSION'))) {
        execFileSync(initdb,['-D',data,'-U','postgres','--auth=scram-sha-256','--pwfile='+secret,
            '--no-locale','-E','UTF8','--no-sync']);
    }
    const ctl=(...args)=>execFileSync(pg_ctl,['-D',data,'-w',...args],{cwd:dir,stdio:'inherit'});
    const options="-h 127.0.0.1 -p 55431 -c unix_socket_directories= "+
        " -c shared_buffers=16MB -c max_connections=16 -c work_mem=1MB -c jit=off";
    ctl('-l',join(dir,'postgres.log'),'-o',options,'start');
    const stop=()=>ctl('-m','fast','stop');
    try {
        const db=await openDatabase({host:'127.0.0.1',port:55431,password:readFileSync(secret,'utf8'),user:'postgres',database:'postgres'});
        const close=db.close;
        db.close=async()=>{try {await close()} finally {stop()}};
        return db;
    } catch(err) {
        stop();
        throw err;
    }
}

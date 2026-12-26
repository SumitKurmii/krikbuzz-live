import {isIP} from 'node:net';

// Nginx on loopback is the only trusted proxy. It must append its actual
// client address ($proxy_add_x_forwarded_for) or overwrite the header.
// Never trust the leftmost, client-supplied forwarded address.
function canonical(ip) {
    if (typeof ip!=='string') return null;
    ip=ip.trim().toLowerCase();
    if(ip.includes('%'))return null;
    if (ip.startsWith('::ffff:') && isIP(ip.slice(7))===4) return ip.slice(7);
    if (isIP(ip)===4) return ip;
    if (isIP(ip)!==6) return null;
    const normalized=new URL('http://['+ip+']/').hostname.slice(1,-1);
    const [left,right]=normalized.split('::');
    const a=left?left.split(':'):[], b=right?right.split(':'):[];
    const full=right===undefined?a:[...a,...Array(8-a.length-b.length).fill('0'),...b];
    if(full.slice(0,5).every(h=>parseInt(h,16)===0)&&parseInt(full[5],16)===65535){
        const [hi,lo]=full.slice(6).map(h=>parseInt(h,16));
        return [hi>>8,hi&255,lo>>8,lo&255].join('.');
    }
    // Aggregate adjacent IPv6 addresses in a normal client prefix.
    return full.slice(0,4).map(h=>parseInt(h,16).toString(16)).join(':')+'::/64';
}
export function clientKey(req) {
    const remote=req.socket.remoteAddress || '';
    const isLoopback=remote==='::1'||remote==='127.0.0.1'||remote==='::ffff:127.0.0.1';
    if(isLoopback){
        const forwarded=req.headers['x-forwarded-for'];
        if(typeof forwarded==='string'&&forwarded.length<=1024){
            const last=forwarded.split(',').at(-1);
            const ip=canonical(last);
            if(ip)return ip;
        }
    }
    return canonical(remote)||'unknown';
}

// Fixed window per key plus an overall budget; maps never grow without
// bound, and a full table rejects unknown keys until expired keys can be freed.
// Local process rate limits, not shared between replicas.
export function makeLimiter({perKey,global,maxKeys=2048,windowMs=60000,now=Date.now}){
    const keys=new Map();
    let total={n:0,end:0};
    return function allow(key){
        const t=now();
        if(t>=total.end)total={n:0,end:t+windowMs};
        if(total.n>=global)return false;
        let entry=keys.get(key);
        if(!entry||t>=entry.end){
            if(!entry&&keys.size>=maxKeys){
                for(const [k,v] of keys)if(t>=v.end)keys.delete(k);
                if(keys.size>=maxKeys)return false;
            }
            entry={n:0,end:t+windowMs};keys.set(key,entry);
        }
        if(entry.n>=perKey)return false;
        total.n++;entry.n++;
        return true;
    };
}

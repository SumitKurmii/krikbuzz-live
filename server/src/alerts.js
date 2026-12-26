import {generateVAPIDKeys,sendNotification} from 'web-push';
import {requireUser} from './auth.js';
import {names} from '../web/players.js';

const hosts = new Set(['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com']);
export function validSubscription({endpoint,keys}={}) {
    try {
        const url = new URL(endpoint);
        return typeof endpoint==='string' && endpoint.length<=1500 && endpoint===url.href &&
            url.protocol==='https:' && hosts.has(url.hostname) && !url.port && !url.username &&
            !url.password && !url.hash && !url.search && url.pathname.length>1 &&
            typeof keys?.p256dh==='string' && /^[\w-]{87}$/.test(keys.p256dh) &&
            typeof keys.auth==='string' && /^[\w-]{22}$/.test(keys.auth);
    } catch { return false; }
}

// Keep a single identity across restarts. Only the public key reaches the client.
async function identity(db) {
    const query=()=>db.query('SELECT credentials FROM push_identity WHERE id=1');
    const stored=(await query()).rows[0];
    if(stored)return stored.credentials;
    await db.query('INSERT INTO push_identity VALUES (1,$1) ON CONFLICT DO NOTHING',
        [JSON.stringify(generateVAPIDKeys())]);
    return (await query()).rows[0].credentials;
}

export function mountAlerts(app,send=sendNotification) {
    const db=app.locals.db;
    const route='/api/matches/demo/alerts';
    app.get(route,requireUser,async (_req,res)=>{
        res.json({publicKey:(await identity(db)).publicKey});
    });
    app.post(route,requireUser,async (req,res)=>{
        const id=req.user.id;
        if(req.body?.disable===true){
            await db.query('DELETE FROM wicket_alerts WHERE user_id=$1',[id]);
            return res.json({enabled:false});
        }
        if(!validSubscription(req.body??{}))return res.status(400).json({error:'Unsupported push subscription'});
        const {endpoint,keys}=req.body;
        try {
            const {rows}=await db.query(`INSERT INTO wicket_alerts VALUES ($1,$2,$3,now()+interval '10 minutes')
                ON CONFLICT (user_id) DO UPDATE SET endpoint=excluded.endpoint, keys=excluded.keys,
                expires_at=excluded.expires_at RETURNING expires_at`,
                [id,endpoint,JSON.stringify({auth:keys.auth,p256dh:keys.p256dh})]);
            res.json({enabled:true,expiresAt:rows[0].expires_at});
        } catch(err) {
            if(err.code==='23505')return res.status(409).json({error:'Device already subscribed'});
            throw err;
        }
    });
    return async event=>{
        await db.query('DELETE FROM wicket_alerts WHERE expires_at<=now()');
        const {rows}=await db.query('SELECT endpoint,keys FROM wicket_alerts WHERE expires_at>now()');
        if(!rows.length)return;
        const vapidDetails={subject:'https://github.com/SumitKurmii/krikbuzz-live',...await identity(db)};
        const data=JSON.stringify({title:'Wicket! '+names(event.batter,event.score?.roster),seq:event.seq,
            body:event.score.team+' '+event.score.runs+'/'+event.score.wickets+' after '+event.score.overs+' overs'});
        for(let i=0;i<rows.length;i+=8){
            await Promise.all(rows.slice(i,i+8).map(async subscription=>{
                if(!validSubscription(subscription))return;
                try {await send(subscription,data,{vapidDetails,TTL:25,timeout:5000})}
                catch(err) {
                    if([404,410].includes(err.statusCode))
                        await db.query('DELETE FROM wicket_alerts WHERE endpoint=$1',[subscription.endpoint]);
                    else console.warn('Push failed',err.statusCode??'network');
                }
            }));
        }
    };
}

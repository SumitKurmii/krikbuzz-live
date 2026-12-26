import {highlights} from '../web/stats.js';

// A model may rank facts but cannot add new figures or change their wording.
export async function recap(events,ai) {
    const facts=highlights(events);
    if (ai) {
        try {
            const reply=await ai('Choose three distinct interesting highlights of this simulated cricket innings. '+
                'Return only a JSON array of three zero-based indices from the supplied facts.',{facts});
            const selected=JSON.parse(reply);
            if (Array.isArray(selected) && selected.length===3 && new Set(selected).size===3 &&
                selected.every(i=>Number.isInteger(i)&&i>=0&&i<facts.length))
                return {source:'gemini',highlights:selected.map(i=>facts[i])};
        } catch { /* Keep the deterministic highlights. */ }
    }
    return {source:'rules',highlights:facts.slice(0,3)};
}

export function mountSummary(app,ai,broadcast) {
    const db=app.locals.db;
    // Automatic innings recaps must not consume the entire provider budget.
    // Beyond this process-local rolling cap, factual summaries still work.
    const raw=process.env.GEMINI_RECAP_MAX_RPD;
    const parsed=raw===undefined||raw.trim()===''?12:Number(raw);
    const limit=Number.isSafeInteger(parsed)&&parsed>=0?parsed:12;
    const attempts=[];
    const budgeted=()=>{
        if(!ai||!limit)return null;
        const now=Date.now();
        while(attempts.length&&attempts[0]<=now-86400000)attempts.shift();
        if(attempts.length>=limit)return null;
        attempts.push(now);
        return ai;
    };
    app.get('/api/matches/demo/summary',async (_req,res)=>{
        const {rows}=await db.query('SELECT data FROM summaries ORDER BY seq DESC LIMIT 1');
        res.json({summary:rows[0]?.data??null});
    });
    return async event=>{
        const {gameId,innings,seq}=event;
        const {rows}=await db.query(`SELECT event FROM balls WHERE match_id='demo' AND game_id=$1
            AND innings=$2 AND seq<=$3 ORDER BY seq`,[gameId,innings,seq]);
        const summary={gameId,innings,seq,team:event.score.team,...await recap(rows.map(r=>r.event),budgeted())};
        await db.query('INSERT INTO summaries(seq,data) VALUES ($1,$2) ON CONFLICT DO NOTHING',[seq,JSON.stringify(summary)]);
        broadcast({type:'summary',summary});
    };
}

import {examples,keyFor,renderCall} from '../shared/studio.js';
import {channels} from '../shared/calls.js';

const prompt = [
    'Compose four short cricket commentary scripts per channel using ONLY the supplied phrase IDs.',
    'B and P stand for batter and bowler. Do not add facts, quotes or player names.',
    'Return JSON only. For each channel output four pairs [opener,focus].',
    'Use each opener index 0,1,2,3 exactly once in an order that varies the rhythm.',
    'Focus 0 inserts the provided colour line, 1 requests extras, 2 requests run rate.',
    'Use colour most for humour and drama. Prefer figures for analysis and radio.',
    'The engine inserts the verified score and ending. Example for one channel:',
    '{"stadium":[[2,0],[0,2],[3,0],[1,1]]}. Include stadium, desi, analyst, gully and radio.'
].join(' ');

function decode(text){
    const parsed=JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g,''));
    const batch={};
    for(const mode of Object.keys(channels)){
        const rows=parsed?.[mode];
        if(!Array.isArray(rows)||rows.length!==4||
            !rows.every(pair=>Array.isArray(pair)&&pair.length===2&&
                [0,1,2,3].includes(pair[0])&&[0,1,2].includes(pair[1]))||
            new Set(rows.map(pair=>pair[0])).size!==4)throw Error('Invalid script');
        batch[mode]=rows;
    }
    return batch;
}

export function commentary(ai){
    // One in-flight request per outcome. The plan is persisted with each ball
    // so a late response can never rewrite a call a fan has already seen.
    const cache=new Map();
    return event=>{
        const key=keyFor(event);
        delete event.studio;
        let entry=cache.get(key);
        if(ai&&(!entry||entry.retry<=Date.now())){
            entry={retry:Infinity,cursor:0};
            cache.set(key,entry);
            const request={outcome:event.outcome,runs:event.runs,examples:examples(key)};
            Promise.resolve().then(()=>ai(prompt,request)).then(text=>{
                entry.batch=decode(text);
            }).catch(()=>{entry.retry=Date.now()+300000});
        }
        if(entry?.batch){
            const row=entry.cursor++%4;
            event.studio=Object.fromEntries(Object.keys(channels).map(mode=>[mode,entry.batch[mode][row]]));
        }
        event.commentary=renderCall(event);
        event.commentarySource=event.studio?'gemini':'rules';
    };
}

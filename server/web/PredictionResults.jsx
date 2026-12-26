import React,{useEffect,useRef,useState} from 'react';
import {CheckCircle2,Trophy} from 'lucide-react';
import {api} from './live';
const idOf=r=>[r.matchId,r.gameId,r.innings,r.over].join(':');
const tone=r=>r.voided?'voided':r.points===10?'exact':r.points===3?'adjacent':'miss';
const caption=r=>r.voided?'Voided':r.points===10?'Exact prediction':r.points===3?'Close prediction':'Missed prediction';
export function PredictionResults({matchBase,user}){
    const [results,setResults]=useState([]),[fresh,setFresh]=useState(null);
    const seen=useRef(null);
    useEffect(()=>{
        setResults([]);setFresh(null);seen.current=null;
        if(!user?.id)return;
        let stopped=false,timer;
        const load=async()=>{
            try{
                const data=await api(matchBase+'predictions/results');
                if(stopped)return;
                const next=data.results??[];
                if(seen.current){const win=next.find(r=>!seen.current.has(idOf(r))&&!r.voided&&r.points>0);if(win)setFresh(win)}
                seen.current=new Set(next.map(idOf));setResults(next);
            }catch{/* no speculative results on a failed request */}
            finally{if(!stopped)timer=setTimeout(load,5000)}
        };
        load();return()=>{stopped=true;clearTimeout(timer)};
    },[matchBase,user?.id]);
    useEffect(()=>{if(!fresh)return;const t=setTimeout(()=>setFresh(null),9000);return()=>clearTimeout(t)},[fresh]);
    if(!user?.id||!results.length)return null;
    return <section className="panel prediction-results">
        {fresh&&<div className="points-toast" role="status"><Trophy/><div><b>+{fresh.points} points earned!</b><small>Match #{fresh.gameId} · Innings {fresh.innings} · Over {fresh.over}</small></div><button type="button" aria-label="Dismiss points notification" onClick={()=>setFresh(null)}>×</button></div>}
        <h2><CheckCircle2/>Your prediction results</h2>
        <p>Resolved picks · {matchBase.includes('odi-demo')?'ODI':'T10'}</p>
        {results.slice(0,3).map(r=><Result key={idOf(r)} r={r}/>)}
        {results.length>3&&<details><summary>Earlier results</summary>{results.slice(3).map(r=><Result key={idOf(r)} r={r}/>)}</details>}
    </section>
}
function Result({r}){
    return <div className={'prediction-result '+tone(r)}>
        <div><b>{caption(r)}</b><small>Game {r.gameId} · Inn. {r.innings} · Over {r.over}</small><small>Picked {r.bucket} · Actual {r.actual??'–'} runs</small></div>
        <strong>{r.voided?'–':r.points>0?'+'+r.points+' pts':'0 pts'}</strong>
    </div>
}

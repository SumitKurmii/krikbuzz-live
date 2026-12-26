import React,{useEffect,useState} from 'react';
import {api} from './live';
import {Card} from './Card';
import {names,rosters} from './players';

export function useOdi(selected){
    const [snapshot,setSnapshot]=useState(null),[error,setError]=useState('');
    useEffect(()=>{
        let stopped=false, timer, previous;
        async function load(){
            try{const data=await api('/api/matches/odi-demo/balls'+(previous?'?gameId='+previous.gameId+'&since='+previous.balls.at(-1).seq:''));if(!stopped){if(previous?.gameId===data.gameId)data.balls=[...previous.balls.filter(b=>!data.balls.some(n=>n.seq===b.seq)),...data.balls];previous=data;setSnapshot(data);setError('');}}
            catch(e){if(!stopped)setError(e.message);}
            finally{if(!stopped)timer=setTimeout(load,selected?2500:5000);}
        }
        load();return()=>{stopped=true;clearTimeout(timer);};
    },[selected]);
    return {snapshot,error};
}
export function Odi({snapshot,error}){
    const balls=snapshot?.balls??[],last=balls.at(-1),s=last?.score;
    if(!s)return <section className="panel" role="status">{error?'ODI unavailable. Retrying…':'Loading ODI simulation…'}</section>;
    return <div className="layout">
        <section className="panel hero" style={{background:'#173b36',color:'#fff',padding:'2rem',minHeight:'12rem'}}>
            <b>{error?'Reconnecting · saved score':'● '+(s.result?'Completed':'Live simulation')} · ODI · 50 overs</b>
            <h2>{s.team} vs {s.innings===1?'India':'Sri Lanka'}</h2>
            <div className="figures">{s.runs}/{s.wickets} <small>({s.overs} ov)</small></div>
            <p>{s.result??(s.target===null?'Run rate '+s.runRate:Math.max(0,s.target-s.runs)+' needed from '+(300-s.legalBalls)+' balls')}</p>
            <p>2011 final playing XIs · fictional simulated scores, not the historical result.</p>
        </section>
        <Card balls={balls} teams={['Sri Lanka','India']}/>
        <aside>
            <section className="panel"><h2>2011 final playing XIs</h2>
                {Object.entries(rosters['odi-2011']).map(([team,players])=><details key={team} open><summary>{team}</summary><p>{players.join(' · ')}</p></details>)}
                <small><a href="https://www.bcci.tv/news/article/toss-report-ind-v-sl-2011-cwc-final" target="_blank" rel="noreferrer">Squad source: BCCI</a>. Simulation only; fan chat, AI and predictions belong to the T10 match.</small>
            </section>
        </aside>
        <section className="panel feed"><h2>Ball by ball</h2>
            {balls.slice(-45).reverse().map(b=><article className="delivery" key={b.seq}><b>{b.over-1}.{(b.score.legalBalls-Number(b.legal))%6+1}</b><span>{b.outcome}</span>
                <span>{names(b.bowler,'odi-2011')} to {names(b.batter,'odi-2011')} · {b.runs} run(s)</span><strong>{b.score.runs}/{b.score.wickets}</strong></article>)}
        </section>
    </div>
}

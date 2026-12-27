import React,{useEffect,useRef,useState} from 'react';
import {Trophy} from 'lucide-react';
import {names} from './players';
import './completion.css';

// Persistent per-match component: observing a transition, not loading an
// already-ended game, triggers confetti. No animation on archives or replay.
export function MatchCompletion({score,active=true,live=true,clockOffset=0}){
    const prior=useRef(null),celebrated=useRef(null);
    const [celebrate,setCelebrate]=useState(false),[now,setNow]=useState(Date.now()),[recent,setRecent]=useState(null);
    const game=score?.gameId,ended=!!score?.result,match=score?.matchId;
    const key=match+':'+game;
    useEffect(()=>{
        if(!active||!live||!score){prior.current=null;setCelebrate(false);setRecent(null);return;}
        const fresh=prior.current?.key===key&&!prior.current.ended&&ended&&celebrated.current!==key;
        prior.current={key,ended};
        if(fresh){celebrated.current=key;setRecent(score);setCelebrate(score.result!=='Tie');}
    },[key,ended,active,live,!!score]);
    useEffect(()=>{
        if(!celebrate)return;
        const t=setTimeout(()=>setCelebrate(false),4500);return()=>clearTimeout(t);
    },[celebrate]);
    // The result card can remain visible as a previous-game result while the
    // simulator and the scoreboard continue into the new game independently.
    useEffect(()=>{
        if(!recent)return;
        const t=setTimeout(()=>setRecent(null),30000);return()=>clearTimeout(t);
    },[recent]);
    useEffect(()=>{
        if(!ended||!active)return;
        setNow(Date.now());
        const t=setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(t);
    },[ended,key,active]);
    const display=ended?score:active&&live&&recent?.matchId===match?recent:null;
    if(!display)return null;
    const player=display.playerOfMatch;
    const seconds=Math.max(0,Math.ceil((display.nextGameAtMs-now-clockOffset)/1000));
    return <section className="panel match-completion">
        {celebrate&&active&&live&&<div className="match-confetti" aria-hidden="true">
            {Array.from({length:28},(_,i)=><i key={i} style={{'--x':(i*37%100)+'%','--delay':(i%7)*.12+'s','--hue':(i*67%360),'--drift':(i%2?1:-1)*(20+i%5*8)+'px'}}/>)}
        </div>}
        <h2><Trophy/> {ended?'Match complete':'Previous match result'}</h2>
        <strong className="match-result">{display.result}</strong>
        {player&&<div className="player-award"><small>PLAYER OF THE MATCH</small>
            <b>{names(player.player,display.roster)}</b>
            <span>{player.runs} batting runs · {player.wickets} wickets · {player.points} award points</span>
            <small>Award formula: batting runs + 20 × wickets. Simulated performance.</small></div>}
        {ended&&active&&Number.isFinite(display.nextGameAtMs)&&<p role="status">{!live?'Reconnecting for the next match…':seconds>0?'Next match in '+seconds+'s':'Waiting for the next match…'}</p>}
    </section>;
}

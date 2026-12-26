import React,{useEffect,useState} from 'react';
import {api,base} from './live';

import {mergeGameBalls} from './stats';

// Keep live subscriptions and fan actions attached to demo. Historical tabs
// read the same database without starting a second simulator or fake fixtures.
export function useMatchView(balls,snapshotVersion=0){
    const liveGame=balls.at(-1)?.gameId;
    const [games,setGames]=useState([]);
    const [selectedGame,selectGame]=useState(null);
    const [history,setHistory]=useState({gameId:null,version:0,balls:[],ready:false,error:''});
    const [retry,setRetry]=useState(0);
    const isLive=selectedGame===null;
    const gameId=selectedGame??liveGame;
    const version=isLive?snapshotVersion:0;
    useEffect(()=>{
        let active=true;
        api(base+'games').then(data=>{if(active)setGames(data.games)}).catch(()=>{});
        return ()=>{active=false};
    },[liveGame,retry,snapshotVersion]);
    useEffect(()=>{
        if(!gameId)return;
        let active=true;
        setHistory({gameId,version,balls:[],ready:false,error:''});
        api(base+'games/'+gameId+'/balls').then(data=>{
            if(active)setHistory(old=>({gameId,version,balls:mergeGameBalls(gameId,data.balls,old.balls),ready:true,error:''}));
        }).catch(err=>{
            if(active)setHistory(old=>({...old,error:err.message}));
        });
        return ()=>{active=false};
    },[gameId,retry,version]);
    // Accumulate every delivery even when a long game exceeds the live cache.
    useEffect(()=>{
        if(!gameId||!isLive)return;
        setHistory(old=>old.gameId===gameId&&old.version===version?{...old,balls:mergeGameBalls(gameId,old.balls,balls)}:old);
    },[balls,gameId,isLive,version]);
    const matching=history.gameId===gameId&&history.version===version;
    const viewBalls=mergeGameBalls(gameId,matching?history.balls:[],isLive?balls:[])
        .filter(ball=>!isLive||ball.seq<=balls.at(-1)?.seq);
    return {games,selectedGame,selectGame,viewBalls,historyReady:matching&&history.ready,
        historyError:matching?history.error:'',retryHistory:()=>setRetry(n=>n+1),isLive};
}

export function MatchTabs({games,selectedGame,selectGame,match,setMatch,liveScore,odiScore}){
    const archive=games.filter(game=>game.archived);
    const choices=selectedGame!==null&&!archive.some(game=>game.gameId===selectedGame)?
        [...archive,{gameId:selectedGame,score:null}]:archive;
    const activate=id=>{setMatch(id);selectGame(null)};
    const brief=s=>s?.team?s.team+' '+s.runs+'/'+s.wickets+' ('+s.overs+' ov)':'Simulation';
    return <nav className="match-tabs unified-matches" aria-label="Choose a live match or a completed T10 match">
        <button type="button" aria-pressed={match==='demo'&&selectedGame===null} className="match-tab"
            onClick={()=>activate('demo')}><b>IND vs AUS · T10</b><small>{brief(liveScore)}</small></button>
        <button type="button" aria-pressed={match==='odi-demo'} className="match-tab"
            onClick={()=>activate('odi-demo')}><b>IND vs SL · ODI</b><small>{brief(odiScore)}</small></button>
        {choices.map(({gameId,score})=><button type="button" key={gameId} className="match-tab"
            aria-pressed={match==='demo'&&selectedGame===gameId} onClick={()=>{setMatch('demo');selectGame(gameId)}}>
            <b>T10 #{gameId} · Completed</b><small>{score?.result||'Completed game'}</small>
        </button>)}

    </nav>
}

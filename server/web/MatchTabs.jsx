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

export function MatchTabs({games,selectedGame,selectGame}){
    const archive=games.filter(game=>game.archived);
    // Keep a selected old match represented if it moves off recent list.
    const choices=selectedGame!==null&&!archive.some(game=>game.gameId===selectedGame)?
        [...archive,{gameId:selectedGame,score:null}]:archive;
    return <nav className="match-tabs" aria-label="Simulated matches">
        <button type="button" aria-pressed={selectedGame===null} className={'match-tab '+(selectedGame===null?'match-tab-active':'')}
            onClick={()=>selectGame(null)}>
            <b>● Live match</b><small>India vs Australia · T10</small>
        </button>
        {choices.map(({gameId,score})=><button type="button" key={gameId} aria-pressed={selectedGame===gameId}
            className={'match-tab '+(selectedGame===gameId?'match-tab-active':'')} onClick={()=>selectGame(gameId)}>
            <b>Match {gameId} · Completed</b><small>{score?.result||'India vs Australia · T10'}</small>
        </button>)}
    </nav>
}

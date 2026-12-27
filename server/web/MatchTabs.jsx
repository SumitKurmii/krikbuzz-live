import React,{useEffect,useState} from 'react';
import {api,base,read,save} from './live';
import {HISTORY_CACHE_KEY,historySnapshot,restoreHistory} from './historyCache';

import {mergeGameBalls} from './stats';

// Keep live subscriptions and fan actions attached to demo. Historical tabs
// read the same database without starting a second simulator or fake fixtures.
export function useMatchView(balls,snapshotVersion=0){
    const liveGame=balls.at(-1)?.gameId;
    const [games,setGames]=useState([]);
    const [selectedGame,selectGame]=useState(null);
    const [history,setHistory]=useState({gameId:null,version:0,balls:[],ready:false,error:''});
    const [retry,setRetry]=useState(0);
    useEffect(()=>{
        const online=()=>setRetry(n=>n+1);
        window.addEventListener('online',online);
        return ()=>window.removeEventListener('online',online);
    },[]);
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
        const cached=isLive?restoreHistory(read(HISTORY_CACHE_KEY),gameId):null;
        setHistory({gameId,version,balls:cached?.balls??[],ready:!!cached,error:'',cachedAt:cached?.savedAt??null});
        api(base+'games/'+gameId+'/balls').then(data=>{
            if(active)setHistory(old=>({gameId,version,balls:mergeGameBalls(gameId,data.balls,old.balls),ready:true,error:'',cachedAt:null}));
        }).catch(err=>{
            if(active)setHistory(old=>({...old,error:err.message}));
        });
        return ()=>{active=false};
    },[gameId,retry,version,isLive]);
    // Accumulate every delivery even when a long game exceeds the live cache.
    useEffect(()=>{
        if(!gameId||!isLive)return;
        setHistory(old=>old.gameId===gameId&&old.version===version?{...old,balls:mergeGameBalls(gameId,old.balls,balls)}:old);
    },[balls,gameId,isLive,version]);
    const matching=history.gameId===gameId&&history.version===version;
    // Only cache an authoritative full-history response (and subsequent
    // contiguous live deliveries), not a recent-window or an offline fallback.
    useEffect(()=>{
        if(!isLive||!matching||!history.ready||history.cachedAt!==null)return;
        const snapshot=historySnapshot(gameId,history.balls);
        if(snapshot)save(HISTORY_CACHE_KEY,snapshot);
    },[history,isLive,matching,gameId]);
    const viewBalls=mergeGameBalls(gameId,matching?history.balls:[],isLive?balls:[])
        .filter(ball=>!isLive||ball.seq<=balls.at(-1)?.seq);
    return {games,selectedGame,selectGame,viewBalls,historyReady:matching&&history.ready,
        historyError:matching?history.error:'',historyCachedAt:matching?history.cachedAt:null,retryHistory:()=>setRetry(n=>n+1),isLive};
}

export function MatchTabs({match,setMatch,selectGame,liveScore,odiScore}){
    const activate=id=>{setMatch(id);selectGame(null)};
    const brief=s=>s?.team?s.team+' '+s.runs+'/'+s.wickets+' ('+s.overs+' ov)':'Simulation';
    return <nav className="match-tabs unified-matches" aria-label="Choose a match">
        <button type="button" aria-pressed={match==='demo'} className="match-tab"
            onClick={()=>activate('demo')}><b>IND vs AUS</b><small>T10 · {brief(liveScore)}</small></button>
        <button type="button" aria-pressed={match==='odi-demo'} className="match-tab"
            onClick={()=>activate('odi-demo')}><b>IND vs SL</b><small>ODI · {brief(odiScore)}</small></button>
        <button type="button" aria-pressed={match==='finished'} className="match-tab"
            onClick={()=>activate('finished')}><b>Finished games</b><small>Match archive</small></button>
    </nav>
}

export function FinishedGames({games,selectedGame,selectGame}){
    const archive=games.filter(game=>game.archived);
    const choices=selectedGame!==null&&!archive.some(game=>game.gameId===selectedGame)?
        [...archive,{gameId:selectedGame,score:null}]:archive;
    return <section className="panel finished-games" aria-label="Completed T10 games">
        <div className="finished-head"><h2>Finished games</h2><small>Recent T10 simulations</small></div>
        {!choices.length?<p>Completed matches will appear here as they finish.</p>:
            <div className="finished-list">{choices.map(({gameId,score})=><button type="button" key={gameId}
                aria-pressed={selectedGame===gameId} onClick={()=>selectGame(gameId)}>
                <span>IND vs AUS · T10 #{gameId}</span><b>{score?.result||'Completed game'}</b>
            </button>)}</div>}
        <small>ODI currently shows the active game only.</small>
    </section>
}

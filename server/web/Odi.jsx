import React,{useEffect,useState} from 'react';
import {Activity,MessagesSquare,Trophy} from 'lucide-react';
import {api} from './live';
import {Card} from './Card';
import {Studio} from './Studio';
import {MatchInsights} from './MatchInsights';
import {Ask} from './Ask';
import {PredictionResults} from './PredictionResults';
import {FanPanel} from './FanPanel';
import {MatchCompletion} from './MatchCompletion';
const matchBase='/api/matches/odi-demo/';
export function useOdi(selected){
    const [snapshot,setSnapshot]=useState(null),[error,setError]=useState('');
    useEffect(()=>{
        let stopped=false,timer,previous;
        async function load(){
            try{
                const data=await api(matchBase+'balls'+(previous?'?gameId='+previous.gameId+'&since='+previous.balls.at(-1).seq:''));
                data.receivedAtMs=Date.now();
                if(!stopped){
                    if(previous?.gameId===data.gameId)data.balls=[...new Map([...previous.balls,...data.balls].map(b=>[b.seq,b])).values()].sort((a,b)=>a.seq-b.seq);
                    previous=data;setSnapshot(data);setError('');
                }
            }catch(e){if(!stopped)setError(e.message);}
            finally{if(!stopped)timer=setTimeout(load,selected?2500:5000);}
        }
        load();return()=>{stopped=true;clearTimeout(timer);};
    },[selected]);
    return {snapshot,error};
}
export function Odi({snapshot,error,Hero,Chip,Predict,Chat,user,login}){
    const balls=snapshot?.balls??[],s=balls.at(-1)?.score;
    const [tab,setTab]=useState(0),[chat,setChat]=useState([]),[board,setBoard]=useState([]),[notice,setNotice]=useState('');
    const [refresh,setRefresh]=useState(0);
    useEffect(()=>{
        if(!tab)return;
        let stopped=false,timer;
        const load=async()=>{
            try{const data=await api(matchBase+(tab===1?'chat':'leaderboard'));if(!stopped){tab===1?setChat(data.messages):setBoard(data.leaderboard);setNotice('');}}
            catch(e){if(!stopped)setNotice(e.message);}
            finally{if(!stopped)timer=setTimeout(load,3500);}
        };
        load();return()=>{stopped=true;clearTimeout(timer);};
    },[tab,refresh]);
    if(!s)return <section className="panel" role="status">{error?'ODI unavailable. Retrying…':'Loading ODI simulation…'}</section>;
    const status=error?'Reconnecting':s.result?'Completed':'Live',pick=snapshot.nextPrediction;
    return <>
        <div className="layout">
            <Hero balls={balls} status={status}/>
            <MatchCompletion score={s} active={true} live={!error} clockOffset={snapshot.serverTimeMs-(snapshot.receivedAtMs??snapshot.serverTimeMs)}/>
            <Card balls={balls} teams={['Sri Lanka','India']}/>
            <MatchInsights balls={balls} historyReady={true} Chip={Chip} isLive={true} status={status}/>
            <FanPanel
                predict={<><Predict key={[pick?.gameId,pick?.innings,pick?.over,user?.id].join('-')} window={pick} matchBase={matchBase} user={user} login={login} enabled={!error&&!s.result}/><small className="practice-note">Practice points only · simulated match.</small></>}
                results={<PredictionResults user={user} matchBase={matchBase} gameId={s.gameId}/>}
                ask={<Ask key={s.gameId} gameId={s.gameId} matchBase={matchBase}/>}/>

            <section className="panel feed">
                <nav>{[Activity,MessagesSquare,Trophy].map((Icon,i)=><button key={i} aria-pressed={tab===i} onClick={()=>setTab(i)}><Icon/>{['Ball by ball','Fan chat','Leaderboard'][i]}</button>)}</nav>
                {notice&&<p role="alert">{notice}</p>}
                {tab===0&&<Studio balls={balls.slice(-150)} Chip={Chip}/>}
                {tab===1&&<Chat chat={chat} user={user} login={login} matchBase={matchBase} onSent={()=>setRefresh(n=>n+1)}/>}
                {tab===2&&(!board.length?<p>Rankings appear after the first predicted over ends.</p>:board.map(row=><article className="rank" key={row.userId}><b>{row.name}</b><strong>{row.points} pts</strong></article>))}
            </section>
        </div>
    </>
}

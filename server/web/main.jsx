import {useOdi,Odi} from './Odi';
import {Studio} from './Studio';
import {MatchInsights} from './MatchInsights';
import {names,rosters} from './players';
import {chaseChance} from './chase';
import {Alerts} from './Alerts';
import {Card} from './Card';
import {Ask} from './Ask';
import {MatchTabs,useMatchView} from './MatchTabs';
import {Loading} from './Loading';
import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Activity,Send,Trophy,MessagesSquare,Target,LogIn,X,LogOut,Check,Moon,Sun} from 'lucide-react';
import './style.css';
import {useLive,api,base,read,save} from './live';
import Stadium from './Stadium';

if('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});

const label=b=>({WIDE:'Wd',NO_BALL:'Nb',WICKET:'W',DOT:'•'}[b.outcome]??b.runs);
function Chip({ball}){return <span className={'chip '+ball.outcome} title={ball.outcome}>{label(ball)}</span>}
function Hero({balls,status}){
    const last=balls.at(-1), s=last?.score;
    const chance=React.useMemo(()=>chaseChance(s),[s]);
    const moment={SIX:'SIX',FOUR:'FOUR',WICKET:'WICKET'}[last?.outcome];
    const over=balls.filter(b=>b.gameId===last.gameId&&b.innings===last.innings&&b.over===last.over);
    return <section className="hero">
        <Stadium/>
        <div className="shade"/>
        {moment&&status==='Live'&&<span aria-hidden="true" key={last.seq} className={'moment '+last.outcome}>{moment}</span>}
        <div className="score">
            <div className="eyebrow"><span className={status==='Live'?'live':status==='Completed'?'completed':'waiting'}>● {status}</span> T10 &nbsp; / &nbsp; INNINGS {s?.innings??'–'}</div>
            {s?<><div className="team">{s.team} <span>vs {s.innings===1?'Australia':'India'}</span></div>
                <div className="figures" aria-live="polite">{s.runs}/{s.wickets} <small>({s.overs} ov)</small></div>
                <div className="detail">{s.result || (s.inningsEnded?'Innings complete':s.target?
                    (s.target-s.runs)+' needed from '+(60-s.legalBalls)+' balls':'Run rate  '+s.runRate+'   ·   Extras  '+s.extras)}
                    {s.freeHit&&!s.inningsEnded?'   ·   Free hit':''}</div></>:<h2>Waiting for the first ball</h2>}
        </div>
        <div className="strip"><b>Over {last?.over??'–'}</b>{over.map(b=><Chip key={b.seq} ball={b}/>)}
            {Array.from({length:6-over.filter(b=>b.legal).length},(_,i)=><span className="blank" key={i}/>)}
            <strong>{over.reduce((n,b)=>n+b.runs,0)} runs</strong></div>
        {chance!==null&&!s.inningsEnded&&<details className="chance">
            <summary>Chase win estimate <b>{chance===100?'>99':chance===0?'<1':chance}%</b>
                <progress max="100" value={chance} aria-label="Chase win estimate"/></summary>
            <p>Estimated from 2,000 simulated finishes with the same target, wickets, balls left and free hit. Ties count as unsuccessful chases.</p>
        </details>}
    </section>
}

function Login({close,success}){
    const dialog=useRef();
    const [signup,toggle]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
    useEffect(()=>{dialog.current.showModal()},[]);
    async function submit(e){
        e.preventDefault();setBusy(true);
        try{success(await api('/api/auth/'+(signup?'signup':'login'),Object.fromEntries(new FormData(e.target))))}
        catch(err){setError(err.message)}finally{setBusy(false)}
    }
    return <dialog ref={dialog} onCancel={close}>
        <button className="close" aria-label="Close" onClick={close}><X/></button>
        <h2>{signup?'Create account':'Sign in'}</h2>
        <form onSubmit={submit}>
            {signup&&<label>Name<input name="name" required maxLength="60" autoComplete="name"/></label>}
            <p>Demo data may reset. Use a test email and a unique demo password.</p><label>Email<input name="email" type="email" required autoComplete="email"/></label>
            <label>Password<input name="password" type="password" required minLength="8" placeholder="8 or more characters" autoComplete={signup?'new-password':'current-password'}/></label>
            <p role="alert">{error}</p><button className="action" disabled={busy}>{signup?'Create account':'Sign in'}</button>
        </form>
        <button className="link" onClick={()=>{toggle(!signup);setError('')}}>{signup?'Already a fan? Sign in':'New here? Create account'}</button>
    </dialog>
}

function Predict({window:pick,login,user,enabled}){
    const [choice,choose]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
    const key=[user?.id,pick?.gameId,pick?.innings,pick?.over].join('-');
    const submitted=read('pick');
    const locked=submitted?.key===key?submitted.bucket:null;
    async function send(){
        if(!user)return login();
        setBusy(true);
        try{
            await api(base+'predictions',{...pick,bucket:choice});
            save('pick',{key,bucket:choice});setNotice('Prediction saved');
        }catch(err){setNotice(err.message)}finally{setBusy(false)}
    }
    return <section className="panel predict">
        <h2><Target/>Predict the over</h2>
        {pick?<><p>How many runs in over <b>{pick.over}</b> of innings {pick.innings}?</p>
        <div className="options">{['0-5','6-10','11+'].map(bucket=><button key={bucket} disabled={!!locked||busy}
            aria-pressed={(locked||choice)===bucket} onClick={()=>choose(bucket)}>{bucket}</button>)}</div>
        <button className="action" disabled={!!locked||busy||!enabled||(!choice&&!!user)} onClick={send}>
            {locked?<><Check/>Prediction locked</>:!user?'Sign in to predict':busy?'Saving…':'Lock prediction'}</button>
        <small role="status">{notice||'Exact +10 pts   ·   Adjacent +3 pts'}</small></>:<p>Predictions reopen with the next innings.</p>}
    </section>
}

function Chat({chat,user,login}){
    const [text,set]=useState(''),[busy,wait]=useState(false),[error,warn]=useState('');
    async function send(e){
        e.preventDefault();wait(true);
        try{await api(base+'chat',{text});set('');warn('')}catch(err){warn(err.message)}finally{wait(false)}
    }
    return <div className="chat">
        {user?<form className="compose" onSubmit={send}>
            <input aria-label="Message" placeholder="Join the conversation…" required maxLength={280} value={text} onChange={e=>set(e.target.value)}/>
            <button aria-label="Send message" disabled={busy}><Send/></button>
        </form>:<button className="link" onClick={login}>Sign in to chat</button>}
        <p role="alert">{error}</p>
        {!chat.length&&<p>Start the conversation about this match.</p>}
        {[...chat].reverse().map(m=><article key={m.id}><b>{m.name}</b> {m.text}</article>)}
    </div>
}

function App(){
    const {balls,chat,board,status,summary,snapshotVersion}=useLive();
    const [match,setMatch]=useState('demo');
    const {snapshot:odi,error:odiError}=useOdi(match==='odi-demo');
    const {games,selectedGame,selectGame,viewBalls,historyReady,historyError,retryHistory,isLive}=useMatchView(balls,snapshotVersion);
    const last=balls.at(-1);
    const viewed=viewBalls.at(-1);
    const [tab,setTab]=useState(0),[user,setUser]=useState(read('session')?.user),[modal,show]=useState(false);
    const [night,setNight]=useState(()=>read('dark')??window.matchMedia('(prefers-color-scheme: dark)').matches);
    useEffect(()=>{document.documentElement.dataset.theme=night?'dark':'light';save('dark',night)},[night]);
    const login=()=>show(true);
    useEffect(()=>{if(!isLive)setTab(0)},[isLive]);
    useEffect(()=>{
        const expire=()=>{setUser(null);login()};
        window.addEventListener('expired',expire);
        return ()=>window.removeEventListener('expired',expire);
    },[]);
    return <>
        <header><div className="wrap"><div className="brand"><img src="/ball.svg" alt=""/>Krikbuzz <em>Live</em></div>
        <button className="theme" aria-label="Dark mode" aria-pressed={night} onClick={()=>setNight(!night)}>{night?<Sun/>:<Moon/>}</button>
        <Alerts user={user} login={login}/><button className="auth" onClick={()=>{if(!user)return login();save('session',null);setUser(null)}}>
            {user?<><LogOut/><span>{user.name} · Sign out</span></>:<><LogIn/>Sign in</>}
        </button></div></header>
        <main className="wrap">
            <div className="heading"><h1>Match centre</h1><span>{match==='odi-demo'?'ODI simulation · Game '+(odi?.gameId??'–'):!isLive?'Completed match · Game '+selectedGame:status==='Offline'||status==='Reconnecting'?
                (last?'Saved '+new Date(last.createdAtMs).toLocaleTimeString():'Waiting for network'):
                'Simulated match · Game '+(last?.gameId??'–')}</span></div>
            <nav className="match-tabs" aria-label="Live simulations">
                <button className={'match-tab '+(match==='demo'?'match-tab-active':'')} aria-pressed={match==='demo'} onClick={()=>setMatch('demo')}><b>India vs Australia · T10</b><small>{last?.score.team} {last?.score.runs??'–'}/{last?.score.wickets??'–'} · Simulation</small></button>
                <button className={'match-tab '+(match==='odi-demo'?'match-tab-active':'')} aria-pressed={match==='odi-demo'} onClick={()=>setMatch('odi-demo')}><b>India vs Sri Lanka · ODI</b><small>{odi?.balls.at(-1)?.score.team} {odi?.balls.at(-1)?.score.runs??'–'}/{odi?.balls.at(-1)?.score.wickets??'–'} · Simulation</small></button>
            </nav>
            {match==='odi-demo'?<Odi snapshot={odi} error={odiError}/>:<>
            <MatchTabs games={games} selectedGame={selectedGame} selectGame={selectGame}/>
            {viewed?.score.roster==='t10-2025'&&<p><small>Simulated match with 6 Nov 2025 playing XIs · <a href="https://www.cricket.com.au/news/4397141/australia-v-india-fourth-t20i-gold-coast-stadium-carrara-toss-team-news-playing-xi-glenn-maxwell-mitch-marsh-suryakumar-yadav" target="_blank" rel="noreferrer">Squad source</a></small></p>}
            {viewed?.score.roster==='t10-2025'&&<details className="panel"><summary>Playing XIs</summary>{Object.entries(rosters['t10-2025']).map(([team,players])=><p key={team}><b>{team}</b> · {players.join(' · ')}</p>)}</details>}
            {!viewed ? <Loading status={status} historical={!isLive} error={!isLive?historyError:null} retry={isLive?undefined:retryHistory}/> :
            <div className="layout">
                <Hero balls={viewBalls} status={isLive?status:'Completed'}/>
                <Card balls={viewBalls} summary={isLive?summary:null} historyReady={historyReady} historyError={historyError} retryHistory={retryHistory}/>
                <MatchInsights balls={viewBalls} historyReady={historyReady} historyError={historyError} retryHistory={retryHistory} Chip={Chip} isLive={isLive} status={status}/>
                <aside>
                    {isLive?<Predict key={[last?.nextPrediction?.gameId,last?.nextPrediction?.innings,last?.nextPrediction?.over,user?.id].join('-')} window={last?.nextPrediction} user={user} login={login} enabled={status==='Live'}/>:
                    <section className="panel archive-notice"><h2><Target/>Match completed</h2><p>Browse the scorecards, commentary and AI insights. Predictions and chat are available on the live match.</p><button className="action" onClick={()=>selectGame(null)}>Back to live match</button></section>}
                    <Ask key={isLive?'live':selectedGame} gameId={isLive?undefined:selectedGame}/>
                </aside>
                <section className="panel feed">
                    <nav>{(isLive?[Activity,MessagesSquare,Trophy]:[Activity]).map((Icon,i)=><button key={i} aria-pressed={tab===i||!isLive} onClick={()=>setTab(i)}><Icon/>{['Ball by ball','Fan chat','Leaderboard'][i]}</button>)}</nav>
                    {(tab===0||!isLive)&&<Studio balls={viewBalls} Chip={Chip}/>}
                    {isLive&&tab===1&&<Chat chat={chat} user={user} login={login}/>}
                    {isLive&&tab===2&&(!board.length?<p>Rankings appear after the first predicted over ends.</p>:board.map((row,i)=>
                        <article className="rank" key={row.userId}><b>#{i+1}</b> {row.name} {row.userId===user?.id?'(you)':''}<strong>{row.points} pts</strong></article>))}
                </section>
            </div>}</>}
        </main>
        {modal&&<Login close={()=>show(false)} success={session=>{save('session',session);setUser(session.user);show(false)}}/>}
    </>
}
createRoot(document.getElementById('root')).render(<App/>);

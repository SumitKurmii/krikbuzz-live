import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ChartNoAxesCombined,Play,Pause,ChevronLeft,ChevronRight,RotateCcw} from 'lucide-react';
import {inningsProgress,chanceSamples,estimatedChance,deliveryIndex} from './analytics';
import {renderCall} from '../shared/studio';

const seriesColors=['#168b6e','#d08136'];
const overLabel=n=>Number.isInteger(n)?String(n):Math.floor(n)+'.'+Math.round((n%1)*6);
function Graph({series,maxY,yLabel,title,maxOvers=10}){
    const w=400,h=188,left=38,right=12,top=12,bottom=35;
    const x=v=>left+v/maxOvers*(w-left-right);
    const y=v=>h-bottom-v/maxY*(h-bottom-top);
    return <svg className="insight-graph" viewBox={'0 0 '+w+' '+h} role="img" aria-label={title}>
        {[0,.25,.5,.75,1].map(f=><g key={f}><line x1={left} y1={y(f*maxY)} x2={w-right} y2={y(f*maxY)} stroke="currentColor" strokeOpacity=".14"/><text x={left-5} y={y(f*maxY)+4} textAnchor="end">{Math.round(f*maxY)}{yLabel==='%'?'%':''}</text></g>)}
        {[0,1,2,3,4,5].map(i=>i*maxOvers/5).map(v=><text key={v} x={x(v)} y={h-bottom+19} textAnchor="middle">{v}</text>)}
        <text x={w/2} y={h-1} textAnchor="middle">Legal overs</text>
        {series.map(({points,color,label,dash})=><g key={label}>
            {points.length>1&&<polyline fill="none" stroke={color} strokeWidth="2.5" strokeDasharray={dash?'6 4':undefined} strokeLinejoin="round" strokeLinecap="round" points={points.map(p=>x(p.x)+','+y(p.y)).join(' ')}/>}
            {points.length>0&&<circle cx={x(points.at(-1).x)} cy={y(points.at(-1).y)} r="3.5" fill={color}/>}
        </g>)}
    </svg>
}
function Worm({balls}){
    const progress=useMemo(()=>inningsProgress(balls),[balls]);
    const series=progress.filter(p=>p.score).map(p=>({label:p.team,points:p.points,color:seriesColors[p.innings-1],dash:p.innings===2}));
    const max=Math.max(20,Math.ceil(Math.max(0,...progress.map(p=>p.score?.runs??0))/20)*20);
    return <section className="insight-box"><h3>Innings comparison</h3><p>Accumulated runs by legal over. Extras add runs without moving the over.</p>
        <Graph series={series} maxY={max} title="Cumulative scores for both innings" yLabel="runs" maxOvers={(balls.at(-1)?.score.ballLimit??60)/6}/>
        <div className="insight-legend">{progress.map(p=><span key={p.innings}><i style={{background:seriesColors[p.innings-1]}}/>{p.team||(balls.at(-1)?.matchId==='odi-demo'?(p.innings===1?'Sri Lanka':'India'):(p.innings===1?'India':'Australia'))} <b>{p.score?p.score.runs+'/'+p.score.wickets:'Yet to bat'}</b></span>)}</div>
        <details><summary>Read scores by over</summary>{progress.map(p=>p.score&&<div key={p.innings}><b>{p.team}</b><ul>{p.points.filter((point,i)=>i===p.points.length-1||(Number.isInteger(point.x)&&p.points[i+1]?.x!==point.x)).map((point,i)=><li key={i}>{overLabel(point.x)} ov: {point.y} runs</li>)}</ul></div>)}</details>
    </section>
}
function Chance({balls}){
    const cache=useRef(new Map());
    const samples=useMemo(()=>chanceSamples(balls),[balls]);
    const points=useMemo(()=>{
        const active=new Map();
        const result=samples.map(b=>{
            const key=[b.gameId,b.seq,b.score.target,b.score.runs,b.score.wickets,b.score.legalBalls,b.score.freeHit,b.score.inningsEnded].join(':');
            const previous=cache.current.get(key);
            const value=previous??estimatedChance(b);
            active.set(key,value);
            return {x:b.score.legalBalls/6,y:value,seq:b.seq};
        });
        cache.current=active;
        return result;
    },[samples]);
    const latest=points.at(-1);
    return <section className="insight-box"><h3>Win probability</h3><p>{balls.at(-1)?.matchId==='odi-demo'?'India':'Australia'}’s simulated chance of successfully chasing the target; ties count as unsuccessful chases.</p>
        {!latest?<div className="insight-empty">Available when the second innings starts.</div>:<>
            <div className="chance-number">{latest.y}% <small>at {overLabel(latest.x)} overs</small></div>
            <Graph series={[{label:'Chase success',points,color:seriesColors[0]}]} maxY={100} title="Estimated chance of successful chase through completed overs and latest delivery" yLabel="%" maxOvers={(balls.at(-1)?.score.ballLimit??60)/6}/>
            <small>2,000 deterministic simulated finishes per point, rather than a live betting price. Sampled at {balls.at(-1)?.score.ballLimit===300?'five-over intervals':'completed overs'} and the latest delivery.</small>
            <details><summary>Read probability data</summary><ul>{points.map(p=><li key={p.seq}>{overLabel(p.x)} ov: {p.y}%</li>)}</ul></details>
        </>}
    </section>
}
function Replay({balls,Chip,isLive,status}){
    const [seq,setSeq]=useState(null);
    const [playing,setPlaying]=useState(false);
    const index=deliveryIndex(balls,seq);
    const ball=balls[index];
    const reduced=typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    useEffect(()=>{
        if(!playing)return;
        const timer=setTimeout(()=>{
            if(index>=balls.length-1){setPlaying(false);return;}
            setSeq(balls[index+1].seq);
        },reduced?1500:900);
        return ()=>clearTimeout(timer);
    },[playing,index,balls,reduced]);
    const go=i=>{setPlaying(false);setSeq(balls[Math.max(0,Math.min(balls.length-1,i))].seq)};
    if(!ball)return null;
    const s=ball.score;
    return <section className="insight-box replay-box">
        <div className="insight-title"><h3>Ball-by-ball replay</h3><span className="replay-tag">{seq===null?(isLive?(status==='Live'?'Following live':'Latest available'):'Final delivery'):'Replay'}</span></div>
        <div className="replay-score"><div><small>{s.team} · Innings {ball.innings}</small><strong>{s.runs}/{s.wickets} <small>({s.overs} ov)</small></strong></div><Chip ball={ball}/></div>
        <p>{renderCall(ball,'analyst','detailed')}</p>
        <label className="replay-seek">Delivery {index+1} of {balls.length}<input type="range" min="0" max={Math.max(0,balls.length-1)} value={index} onChange={e=>go(Number(e.target.value))} aria-label="Select delivery" aria-valuetext={s.team+' '+s.overs+' overs, '+s.runs+' for '+s.wickets}/></label>
        <div className="replay-controls">
            <button type="button" onClick={()=>go(0)} aria-label="First delivery"><RotateCcw/>Start</button>
            <button type="button" disabled={index===0} onClick={()=>go(index-1)} aria-label="Previous delivery"><ChevronLeft/></button>
            <button type="button" disabled={balls.length<2} onClick={()=>{if(playing){setPlaying(false);return;} if(index===balls.length-1)setSeq(balls[0].seq);else setSeq(ball.seq);setPlaying(true)}} aria-label={playing?'Pause replay':'Play replay'}>{playing?<Pause/>:<Play/>}{playing?'Pause':'Play'}</button>
            <button type="button" disabled={index===balls.length-1} onClick={()=>go(index+1)} aria-label="Next delivery"><ChevronRight/></button>
            <button type="button" onClick={()=>{setPlaying(false);setSeq(null)}}>{isLive?(status==='Live'?'Go live':'Latest ball'):'Final ball'}</button>
        </div>
        <small>Replay does not change the live score, fan predictions or chat.</small>
    </section>
}
export function MatchInsights({balls,historyReady,historyError,retryHistory,Chip,isLive,status}){
    const gameId=balls.at(-1)?.gameId;
    const [tab,setTab]=useState('replay');
    const tabs=[['replay','Replay'],['worm','Innings'],['chance','Win chance']];
    return <section className="panel match-insights">
        <h2><ChartNoAxesCombined/>Match insights</h2>
        {!historyReady?<p role="status">{historyError?'Complete match history unavailable.':'Loading full match insights…'} {historyError&&<button className="link" onClick={retryHistory}>Retry</button>}</p>:<>
            <div className="insight-tabs" role="group" aria-label="Match insights views">
                {tabs.map(([key,label])=><button key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}>{label}</button>)}
            </div>
            <div className="insight-stack" key={gameId}>
                {tab==='replay'&&<Replay balls={balls} Chip={Chip} isLive={isLive} status={status}/>}
                {tab==='worm'&&<Worm balls={balls}/>}
                {tab==='chance'&&<Chance balls={balls}/>}
            </div>
        </>}
    </section>
}

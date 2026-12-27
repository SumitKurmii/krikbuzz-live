import React,{useState} from 'react';
import {ChevronDown} from 'lucide-react';
import {names,rosters} from './players';
import {inningsScorecards} from './stats';

function PlayingXI({roster,teams,innings}){
    const actual=rosters[roster];
    if(!actual)return null;
    return <details className="playing-xi">
        <summary><b>Playing XI</b><span>{teams[innings-1]} batting</span><ChevronDown/></summary>
        <div className="xi-grid">{[teams[innings-1],teams[2-innings]].map((team,i)=><section key={team}>
            <h3>{team}<small>{i===0?'Batting':'Bowling'}</small></h3>
            <ol>{actual[team]?.map((player,j)=><li key={player}><span>{String(j+1).padStart(2,'0')}</span>{player}</li>)}</ol>
        </section>)}</div>
        <small>Historical line-ups · simulated performances.</small>
    </details>
}
function InningsCard({innings,score:s,card,roster,teams}){
    const max=Math.max(...(card?.overs??[]).map(o=>o.runs),1);
    const team=teams[innings-1];
    if(!s)return <><p className="inside">{team} has not started batting.</p><PlayingXI roster={roster} teams={teams} innings={innings}/></>;
    return <section className="innings-body">
        <div className="inside">
            <p>{s.team} · {s.runs}/{s.wickets} · CRR {s.runRate} · Extras {s.extras}</p>
            {s.target&&<p>Target {s.target}{card.required&&' · RRR '+card.required}</p>}
            {!s.inningsEnded&&<p>Partnership {card.partnership} ({card.partnershipBalls})</p>}
            <table><thead><tr>{['Batting','R','B','4s','6s','SR'].map(x=><th key={x}>{x}</th>)}</tr></thead>
            <tbody>{card.bat.map(b=><tr key={b.name}>
                <td>{names(b.name,roster)}{b.out?' †':!s.inningsEnded&&b.name===s.team+' #'+s.striker?' *':''}</td>
                <td>{b.runs}</td><td>{b.balls}</td><td>{b.fours}</td><td>{b.sixes}</td>
                <td>{b.balls?(100*b.runs/b.balls).toFixed(1):'–'}</td>
            </tr>)}</tbody></table>
            <small>{roster?'Simulated performances · real XI':'Fictional players'} · * On strike &nbsp; † Out</small>
            <table><thead><tr>{['Bowling','O','R','W','Econ'].map(x=><th key={x}>{x}</th>)}</tr></thead>
            <tbody>{card.bowl.map(b=><tr key={b.name}>
                <td>{names(b.name,roster)}</td><td>{Math.floor(b.balls/6)}.{b.balls%6}</td>
                <td>{b.runs}</td><td>{b.wickets}</td><td>{b.balls?(6*b.runs/b.balls).toFixed(2):'–'}</td>
            </tr>)}</tbody></table>
            <b>Runs by over</b>
            <div className="bars">{card.overs.slice(-5).map(o=><div key={o.over} aria-label={'Over '+o.over+', '+o.runs+' runs, '+o.wickets+' wickets'}>
                {o.runs}<i style={{height:3+50*o.runs/max,background:o.wickets?'#bc6046':'#118662'}}/>{o.over}
            </div>)}</div>
            <small>Orange marks a wicket · {card.overs.length===1?'Current over':'Last '+Math.min(5,card.overs.length)+' overs'}</small>
            <p>{card.overs.slice(-5).map(o=>o.runs+'/'+o.wickets).join('  ·  ')}</p>
        </div>
        <PlayingXI roster={roster} teams={teams} innings={innings}/>
    </section>
}

export function Card({balls,summary,historyReady=true,historyError='',historyCachedAt=null,retryHistory,teams=['India','Australia']}){
    const last=balls.at(-1);
    const [choice,setChoice]=useState(null);
    if(!historyReady)return <section className="panel card history-state">
        <h2>Scorecard</h2><p role="status">{historyError?'Complete scorecard unavailable.':'Loading complete innings scorecards…'}</p>
        {historyError&&<button type="button" className="link" onClick={retryHistory}>Retry</button>}
    </section>;
    if(!last)return null;
    const current=balls.filter(b=>b.gameId===last.gameId);
    const innings=inningsScorecards(current);
    const selected=choice?.gameId===last.gameId?choice.innings:last.innings;
    return <section className="panel card">
        <h2>Scorecards · Match {last.gameId}</h2>
        {historyCachedAt!==null&&<p className="inside" role="status">Saved scorecard · {new Date(historyCachedAt).toLocaleString()} {historyError&&<button type="button" className="link" onClick={retryHistory}>Retry</button>}</p>}
        <div className="innings-tabs" role="group" aria-label="Select an innings">
            {innings.map(({innings:number,score})=><button type="button" key={number} aria-pressed={selected===number}
                onClick={()=>setChoice({gameId:last.gameId,innings:number})}>
                <span>Innings {number} · {teams[number-1]}</span>
                <b>{score?score.runs+'/'+score.wickets:'Yet to bat'} {score&&<small>({score.overs} ov)</small>}</b>
                <small>{score?.inningsEnded?'Completed':score?'Batting':'Not started'}</small>
            </button>)}
        </div>
        <InningsCard key={last.gameId+'-'+selected} {...innings[selected-1]} roster={last.score.roster} teams={teams}/>

        {summary?.gameId===last.gameId&&<details>
            <summary><b>{summary.team} highlights</b><span>Game {summary.gameId} · Inn. {summary.innings}</span><ChevronDown/></summary>
            <ol>{summary.highlights.map(line=><li key={line}>{names(line,last.score.roster)}</li>)}</ol>
        </details>}
    </section>
}

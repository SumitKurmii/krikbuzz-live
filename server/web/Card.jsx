import React from 'react';
import {ChevronDown} from 'lucide-react';
import {names} from './players';
import {inningsScorecards} from './stats';

function InningsCard({innings,score:s,card,roster,teams}){
    const max=Math.max(...(card?.overs??[]).map(o=>o.runs),1);
    const team=teams[innings-1];
    if(!s)return <details>
        <summary><b>{team} · {innings===1?'1st':'2nd'} innings</b><span>Yet to bat</span><ChevronDown/></summary>
        <p className="inside">The innings has not started.</p>
    </details>;
    return <details open key={innings}>
        <summary><b>{s.team} · {innings===1?'1st':'2nd'} innings</b>
            <span>{s.runs}/{s.wickets} ({s.overs}) · {s.inningsEnded?'Complete':'Live'}</span><ChevronDown/></summary>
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
            <div className="bars">{card.overs.map(o=><div key={o.over} aria-label={'Over '+o.over+', '+o.runs+' runs, '+o.wickets+' wickets'}>
                {o.runs}<i style={{height:3+50*o.runs/max,background:o.wickets?'#bc6046':'#118662'}}/>{o.over}
            </div>)}</div>
            <small>Orange marks a wicket · {card.overs.length===1?'Current over':'Last '+Math.min(5,card.overs.length)+' overs'}</small>
            <p>{card.overs.slice(-5).map(o=>o.runs+'/'+o.wickets).join('  ·  ')}</p>
        </div>
    </details>
}

export function Card({balls,summary,historyReady=true,historyError='',retryHistory,teams=['India','Australia']}){
    const last=balls.at(-1);
    if(!historyReady)return <section className="panel card history-state">
        <h2>Scorecard</h2><p role="status">{historyError?'Complete scorecard unavailable.':'Loading complete innings scorecards…'}</p>
        {historyError&&<button type="button" className="link" onClick={retryHistory}>Retry</button>}
    </section>;
    if(!last)return null;
    const current=balls.filter(b=>b.gameId===last.gameId);
    return <section className="panel card">
        <h2>Scorecards · Match {last.gameId}</h2>
        {inningsScorecards(current).map(innings=><InningsCard key={last.gameId+'-'+innings.innings} {...innings} roster={last.score.roster} teams={teams}/>)}
        {summary?.gameId===last.gameId&&<details>
            <summary><b>{summary.team} highlights</b><span>Game {summary.gameId} · Inn. {summary.innings}</span><ChevronDown/></summary>
            <ol>{summary.highlights.map(line=><li key={line}>{names(line,last.score.roster)}</li>)}</ol>
        </details>}
    </section>
}

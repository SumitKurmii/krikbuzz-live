import {names} from './players';
import React,{useState} from 'react';
import {scorecard} from './stats';
import {save,read} from './live';
import {Bell,BellRing,ChevronDown} from 'lucide-react';

export function Alerts(){
    const [enabled,set]=useState(()=>read('alerts')===true);
    const [error,warn]=useState('');
    async function toggle(){
        if (!enabled) {
            try {
                if (!('Notification' in window) || !navigator.serviceWorker ||
                    await Notification.requestPermission()!=='granted') throw Error();
            } catch {return warn('Allow browser notifications to get wicket alerts while this page is open.')}
        }
        warn('');
        save('alerts',!enabled);
        set(!enabled);
    }
    return <div className="alertBox">
        <button aria-label="Wicket alerts while open" aria-pressed={enabled} title="Wicket alerts while open" onClick={toggle}>
            {enabled?<BellRing/>:<Bell/>}
        </button>
        {error&&<button className="alertNote" onClick={()=>warn('')}>{error}</button>}
    </div>
}

export function Card({balls,summary}){
    const last=balls.at(-1);
    if(!last)return null;
    const current=balls.filter(b=>b.gameId===last.gameId&&b.innings===last.innings);
    const s=last.score;
    const card=scorecard(current);
    const max=Math.max(...card.overs.map(o=>o.runs),1);
    return <section className="panel card">
        <details>
            <summary><b>Scorecard</b><span>{card.required?'RRR '+card.required:s.inningsEnded?'Innings complete':
                'Partnership '+card.partnership+' ('+card.partnershipBalls+')'}</span><ChevronDown/></summary>
            <div className="inside">
                <p>{s.team} · {s.runs}/{s.wickets} · CRR {s.runRate} · Extras {s.extras}</p>
                {s.target&&<p>Target {s.target} · Partnership {card.partnership} ({card.partnershipBalls})</p>}
                <table><thead><tr>{['Batting','R','B','4s','6s','SR'].map(x=><th key={x}>{x}</th>)}</tr></thead>
                <tbody>{card.bat.map(b=><tr key={b.name}>
                    <td>{names(b.name)}{b.out?' †':b.name===s.team+' #'+s.striker?' *':''}</td>
                    <td>{b.runs}</td><td>{b.balls}</td><td>{b.fours}</td><td>{b.sixes}</td>
                    <td>{b.balls?(100*b.runs/b.balls).toFixed(1):'–'}</td>
                </tr>)}</tbody></table>
                <small>Fictional players · * On strike &nbsp; † Out</small>
                <table><thead><tr>{['Bowling','O','R','W','Econ'].map(x=><th key={x}>{x}</th>)}</tr></thead>
                <tbody>{card.bowl.map(b=><tr key={b.name}>
                    <td>{names(b.name)}</td><td>{Math.floor(b.balls/6)}.{b.balls%6}</td>
                    <td>{b.runs}</td><td>{b.wickets}</td><td>{b.balls?(6*b.runs/b.balls).toFixed(2):'–'}</td>
                </tr>)}</tbody></table>
                <b>Runs by over</b>
                <div className="bars">{card.overs.map(o=><div key={o.over} aria-label={'Over '+o.over+', '+o.runs+' runs, '+o.wickets+' wickets'}>
                    {o.runs}<i style={{height:3+50*o.runs/max,background:o.wickets?'#bc6046':'#118662'}}/>{o.over}
                </div>)}</div>
                <small>Orange marks a wicket · Last {Math.min(5,card.overs.length)} overs including current</small>
                <p>{card.overs.slice(-5).map(o=>o.runs+'/'+o.wickets).join('  ·  ')}</p>
            </div>
        </details>
        {summary&&<details>
            <summary><b>{summary.team} highlights</b><span>Game {summary.gameId} · Inn. {summary.innings}</span><ChevronDown/></summary>
            <ol>{summary.highlights.map(line=><li key={line}>{names(line)}</li>)}</ol>
        </details>}
    </section>
}

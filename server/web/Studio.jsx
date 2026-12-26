import React,{useState} from 'react';
import {Radio} from 'lucide-react';
import {channels} from '../shared/calls.js';
import {renderCall} from '../shared/studio.js';
import {read,save} from './live';

const lengths={quick:'Quick',detailed:'Detailed',show:'Entertainment'};
const labels={stadium:'English · Stadium Thunder',desi:'हिन्दी · Desi Darbar',analyst:'English · Cricket Analyst',gully:'Hinglish · Gully Cricket',radio:'English · Classic Radio'};

function Line({ball,mode,length}){
    const [open,toggle]=useState(false);
    const long=length==='show'||open;
    return <div className="call">
        <span lang={mode==='desi'?'hi':mode==='gully'?'hi-Latn':'en'}>{renderCall(ball,mode,long?'show':length)}</span>
        {length!=='show'&&<button aria-expanded={open} onClick={()=>toggle(!open)}>{open?'Show less':'Full call'}</button>}
    </div>;
}

export function Studio({balls,Chip}){
    const last=balls.at(-1);
    const [mode,change]=useState(()=>Object.hasOwn(channels,read('voiceMode'))?read('voiceMode'):read('hi')?'desi':'stadium');
    const [length,set]=useState(()=>Object.hasOwn(lengths,read('callLength'))?read('callLength'):'detailed');
    return <>
        <div className="studio">
            <label><Radio aria-hidden="true"/> Commentary
                <select value={mode} aria-label="Commentary style" onChange={e=>{change(e.target.value);save('voiceMode',e.target.value)}}>
                    {Object.keys(channels).map(id=><option key={id} value={id}>{labels[id]}</option>)}
                </select>
            </label>
            <div role="group" aria-label="Commentary length">
                {Object.entries(lengths).map(([id,label])=><button key={id} aria-pressed={length===id}
                    onClick={()=>{set(id);save('callLength',id)}}>{label}</button>)}
            </div>
        </div>
        {!last?<p>Waiting for updates…</p>:balls.filter(b=>b.gameId===last.gameId).reverse().map(b=>
            <article className="delivery" key={b.seq}><b>{b.over-1}.{(b.score.legalBalls-Number(b.legal))%6+1}</b>
                <Chip ball={b}/><Line ball={b} mode={mode} length={length}/><strong>{b.score.runs}/{b.score.wickets}</strong></article>)}
    </>;
}

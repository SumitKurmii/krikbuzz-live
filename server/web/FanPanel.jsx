import React,{useState} from 'react';
import {Sparkles,Target} from 'lucide-react';

// Keep both live panes mounted: changing tabs does not clear an answer or reset a pick.
export function FanPanel({canPredict=true,predict,results,ask}){
    const [section,setSection]=useState('predict');
    const active=canPredict?section:'ask';
    return <aside className="fan-panel">
        <section className="panel fan-shell">
            <div className="fan-tabs" role="group" aria-label="Fan tools">
                {canPredict&&<button type="button" aria-pressed={active==='predict'} onClick={()=>setSection('predict')}><Target/>Predict &amp; points</button>}
                <button type="button" aria-pressed={active==='ask'} onClick={()=>setSection('ask')}><Sparkles/>Ask AI</button>
            </div>
            {canPredict&&<div className="fan-content" hidden={active!=='predict'}>{predict}{results}</div>}
            <div className="fan-content" hidden={active!=='ask'}>{ask}</div>
        </section>
    </aside>
}

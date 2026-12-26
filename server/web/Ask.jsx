import React,{useEffect,useRef,useState} from 'react';
import {Sparkles,Mic,Send,ChevronDown} from 'lucide-react';
import {api,base} from './live';
import {names} from './players';

const pinned=['Top scorer?','Run rate?','Sixes?'];
const more=['Score?','Fours?','Wickets lost?','Wickets left?','Extras?','Dot balls?','Balls remaining?','Top bowler?','Who is on strike?','Last ball?','Target?','Runs needed?','Required run rate?','Both innings score?','Match result?'];
export function Ask({gameId,matchBase=base}){
    const [question,set]=useState(''),[reply,answer]=useState(''),[busy,working]=useState(false),[expanded,expand]=useState(false);
    const request=useRef(0);
    const [answeredQuestion,setAnsweredQuestion]=useState('');
    const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
    useEffect(()=>{request.current++;set('');answer('');setAnsweredQuestion('');working(false);expand(false);},[gameId,matchBase]);
    async function ask(q){
        if(!q.trim()||busy)return;
        const id=++request.current;set(q);working(true);setAnsweredQuestion(q);
        try{const data=await api(matchBase+'ask',{question:q,...(gameId===undefined?{}:{gameId})});if(id===request.current)answer(data.answer)}
        catch(err){if(id===request.current)answer(err.message)}
        finally{if(id===request.current)working(false)}
    }
    function speak(){
        const mic=new Speech();mic.lang='en-IN';
        mic.onresult=e=>ask(e.results[0][0].transcript);
        mic.onerror=()=>answer('Voice unavailable. Type your question below.');
        mic.onstart=()=>answer('Listening…');
        mic.start();
    }
    return <section className="panel ask">
        <h2><Sparkles/>Ask the match</h2>
        <div className="answer-box" role="status" aria-live="polite" aria-atomic="true">
            <span className="answer-label"><Sparkles/> MATCH ANSWER</span>
            {(busy||reply)?<><strong>{answeredQuestion}</strong><p>{busy?'Checking the scorecard…':names(reply)}</p></>:<p>Choose a question below to explore the match.</p>}
        </div>
        <div className="suggest">{pinned.map(q=><button type="button" key={q} onClick={()=>ask(q)} disabled={busy}>{q}</button>)}</div>
        <button className="link" type="button" aria-expanded={expanded} onClick={()=>expand(v=>!v)}>{expanded?'Hide questions':'More questions'} <ChevronDown size={14}/></button>
        {expanded&&<div className="suggest more-suggestions">{more.map(q=><button type="button" key={q} onClick={()=>ask(q)} disabled={busy}>{q}</button>)}</div>}
        <form className="compose" onSubmit={e=>{e.preventDefault();ask(question)}}>
            <input aria-label="Match question" value={question} placeholder="Ask anything about this match…" onChange={e=>set(e.target.value)} maxLength={240}/>
            {Speech&&<button type="button" aria-label="Voice question" onClick={speak} disabled={busy}><Mic/></button>}
            <button aria-label="Ask" disabled={busy||!question.trim()}><Send/></button>
        </form>

    </section>
}

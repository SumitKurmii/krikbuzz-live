import {useState,useEffect} from 'react';

export const base='/api/matches/demo/';
export const read = key => {
    try {return JSON.parse(localStorage.getItem(key))} catch {return null}
};
export function save(key,value) {
    try {localStorage.setItem(key,JSON.stringify(value))} catch { /* private browsing */ }
}
export async function api(url,body) {
    const token=read('session')?.token;
    const response=await fetch(url,{
        signal:AbortSignal.timeout(10000),
        method:body?'POST':'GET',
        headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},
        body:body && JSON.stringify(body)
    });
    const data=await response.json();
    if (!response.ok) {
        if(response.status===401 && token) {
            save('session',null);
            window.dispatchEvent(new Event('expired'));
        }
        throw Error(data.error || 'Please try again');
    }
    return data;
}

export function useLive(){
    const [balls,setBalls]=useState(()=>read('score')||[]);
    const [chat,setChat]=useState([]),[board,setBoard]=useState([]);
    const [summary,update]=useState(()=>read('summary'));
    const [status,setStatus]=useState('Connecting');
    useEffect(()=>{
        let socket, timer, watchdog, stopped=false;
        let log=balls;
        let last=log.at(-1)?.seq;
        const accept=next=>{
            if(next && next.seq>=(read('summary')?.seq??0)){
                save('summary',next);
                update(next);
            }
        };
        const add=messages=>setChat(old=>Array.from(
            new Map([...old,...messages].map(m=>[m.id,m])).values()
        ).sort((a,b)=>a.id-b.id).slice(-50));
        const commit=()=>{
            setBalls(log);
            save('score',log);
        };
        function retry(){
            clearTimeout(watchdog);
            if(stopped) return;
            setStatus(navigator.onLine?'Reconnecting':'Offline');
            clearTimeout(timer);
            timer=setTimeout(connect,1800);
        }
        async function connect(){
            try{
                const {matches:[state]}=await api('/api/matches');
                if(last===undefined || last>state.lastSeq){
                    const {balls:recent}=await api(base+'balls?since='+Math.max(0,state.lastSeq-150));
                    log=recent;
                    last=log.at(-1)?.seq??0;
                    commit();
                }
                if(stopped)return;
                const url=new URL('/ws?matchId=demo&since='+last,location.href);
                url.protocol=location.protocol==='https:'?'wss:':'ws:';
                socket=new WebSocket(url);
                const arm=()=>{
                    clearTimeout(watchdog);
                    watchdog=setTimeout(()=>socket.close(),9500);
                };
                arm();
                socket.onopen=()=>{
                    setStatus(last>=state.lastSeq?'Live':'Catching up');
                    api(base+'summary').then(r=>accept(r.summary)).catch(()=>{});
                    api(base+'chat').then(r=>add(r.messages)).catch(()=>{});
                    api(base+'leaderboard').then(r=>setBoard(r.leaderboard)).catch(()=>{});
                };
                socket.onmessage=({data})=>{
                    const msg=JSON.parse(data);
                    if(msg.type==='summary')return accept(msg.summary);
                    if(msg.type==='chat')return add([msg.message]);
                    if(msg.type==='leaderboard')return setBoard(msg.leaderboard);
                    if(msg.type!=='ball'||msg.seq<=last)return;
                    if(msg.seq!==last+1)return socket.close();
                    if(msg.wicket && msg.seq>state.lastSeq && read('alerts') && navigator.serviceWorker?.controller){
                        navigator.serviceWorker.ready.then(reg=>reg.showNotification('Wicket! '+msg.batter,{
                            body:msg.score.team+' '+msg.score.runs+'/'+msg.score.wickets+' after '+msg.score.overs+' overs',
                            icon:'/ball.svg',tag:'wicket-'+msg.seq
                        })).catch(()=>{});
                    }
                    last=msg.seq;
                    log=[...log.slice(-149),msg];
                    arm();
                    if(last>=state.lastSeq){commit();setStatus('Live')}
                };
                socket.onclose=retry;
            }catch{retry()}
        }
        const lost=()=>{setStatus('Offline');socket?.close()};
        window.addEventListener('offline',lost);
        connect();
        return ()=>{stopped=true;clearTimeout(timer);clearTimeout(watchdog);socket?.close();window.removeEventListener('offline',lost)};
    },[]);
    return {balls,chat,board,status,summary};
}

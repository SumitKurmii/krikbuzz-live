import {useState,useEffect} from 'react';
import {WINDOW,restoreBuffer,snapshotBuffer,applyReplay,caughtUp} from './replayBuffer';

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
    const [initial]=useState(()=>restoreBuffer(read('live-replay-v1'),read('score')));
    const [balls,setBalls]=useState(initial.log);
    const [snapshotVersion,setSnapshotVersion]=useState(0);
    const [chat,setChat]=useState([]),[board,setBoard]=useState([]);
    const [summary,update]=useState(()=>read('summary'));
    const [status,setStatus]=useState('Connecting');
    const [clockOffset,setClockOffset]=useState(0);
    useEffect(()=>{
        let socket,timer,watchdog,stopped=false;
        let target=initial.log.at(-1)?.seq??0;
        let buffer={...initial};
        let lastCheckpoint=buffer.cursor;
        let serverOffset=0,boardRevision=0,socialTicket=0;
        const accept=next=>{
            if(next && next.seq>=(read('summary')?.seq??0)){
                save('summary',next);
                update(next);
            }
        };
        const add=messages=>setChat(old=>Array.from(
            new Map([...old,...messages].map(m=>[m.id,m])).values()
        ).sort((a,b)=>a.id-b.id).slice(-50));
        // Store the cursor and snapshot together. A reload during replay
        // resumes from the last processed event, never from the snapshot.
        const checkpoint=()=>{
            try{
                localStorage.setItem('live-replay-v1',JSON.stringify({balls:buffer.log,cursor:buffer.cursor}));
                localStorage.removeItem('score'); // migrate the old display-only cache
            }catch{/* private browsing or quota */}
            lastCheckpoint=buffer.cursor;
        };
        const commit=()=>{
            setBalls(buffer.log);
            checkpoint();
        };
        function retry(){
            clearTimeout(watchdog);
            if(stopped)return;
            checkpoint();
            setStatus(navigator.onLine?'Reconnecting':'Offline');
            clearTimeout(timer);
            timer=setTimeout(connect,1800);
        }
        async function connect(){
            try{
                const {matches:[state],serverTimeMs}=await api('/api/matches');
                serverOffset=Number.isFinite(serverTimeMs)?serverTimeMs-Date.now():0;
                if(!stopped)setClockOffset(serverOffset);
                if(stopped)return;
                target=state.lastSeq;
                const reset=buffer.cursor>target||(buffer.log.at(-1)?.seq??0)>target;
                const fresh=buffer.cursor===undefined||reset;
                if(reset){save('summary',null);update(null);}
                // A long-returning browser should render a current score
                // promptly, even while the socket replays yesterday's balls.
                // Only download the latest bounded window, not the entire gap.
                if(fresh||target-(buffer.log.at(-1)?.seq??0)>WINDOW){
                    const {balls:recent}=await api(base+'balls?since='+Math.max(0,target-WINDOW));
                    if(stopped)return;
                    snapshotBuffer(buffer,recent,fresh);
                    target=Math.max(target,buffer.log.at(-1)?.seq??0);
                    commit();
                    setSnapshotVersion(n=>n+1);
                }
                if(!caughtUp(buffer,target))setStatus('Catching up');
                const url=new URL('/ws?matchId=demo&since='+buffer.cursor,location.href);
                url.protocol=location.protocol==='https:'?'wss:':'ws:';
                const ws=new WebSocket(url);
                socket=ws;
                const arm=()=>{
                    clearTimeout(watchdog);
                    const due=buffer.log.at(-1)?.score?.nextGameAtMs;
                    const pause=Number.isFinite(due)?Math.max(0,due-Date.now()-serverOffset):0;
                    watchdog=setTimeout(()=>ws.close(),9500+Math.min(30000,pause));
                };
                arm();
                let refreshedAfterReplay=false;
                const refreshSocial=()=>{
                    const ticket=++socialTicket,revision=boardRevision;
                    const active=()=>!stopped&&socket===ws&&ticket===socialTicket;
                    api(base+'summary').then(r=>{if(active())accept(r.summary)}).catch(()=>{});
                    api(base+'chat').then(r=>{if(active())add(r.messages)}).catch(()=>{});
                    // A slower HTTP snapshot must not overwrite a newer WS update.
                    api(base+'leaderboard').then(r=>{if(active()&&revision===boardRevision)setBoard(r.leaderboard)}).catch(()=>{});
                };
                ws.onopen=()=>{
                    if(stopped||socket!==ws)return;
                    refreshedAfterReplay=caughtUp(buffer,target);
                    setStatus(refreshedAfterReplay?'Live':'Catching up');
                    refreshSocial();
                };
                ws.onmessage=({data})=>{
                    if(stopped||socket!==ws)return;
                    const msg=JSON.parse(data);
                    if(msg.type==='summary')return accept(msg.summary);
                    if(msg.type==='chat')return add([msg.message]);
                    if(msg.type==='leaderboard'){boardRevision++;return setBoard(msg.leaderboard);}
                    if(msg.type!=='ball')return;
                    const outcome=applyReplay(buffer,msg);
                    if(outcome==='gap')return ws.close();
                    if(outcome==='duplicate')return;
                    arm();
                    if(outcome==='display')commit();
                    else if(buffer.cursor-lastCheckpoint>=WINDOW)checkpoint();
                    if(caughtUp(buffer,target)){
                        if(outcome!=='display')checkpoint();
                        setStatus('Live');
                        if(!refreshedAfterReplay){refreshedAfterReplay=true;refreshSocial();}
                    }
                };
                ws.onclose=()=>{if(socket===ws)retry()};
            }catch{retry()}
        }
        const lost=()=>{setStatus('Offline');socket?.close()};
        window.addEventListener('offline',lost);
        window.addEventListener('pagehide',checkpoint);
        connect();
        return ()=>{
            stopped=true;checkpoint();clearTimeout(timer);clearTimeout(watchdog);
            socket?.close();window.removeEventListener('offline',lost);
            window.removeEventListener('pagehide',checkpoint);
        };
    },[]);
    return {balls,chat,board,status,summary,snapshotVersion,clockOffset};
}

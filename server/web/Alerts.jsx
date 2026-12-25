import React,{useEffect,useRef,useState} from 'react';
import {Bell,BellRing,X} from 'lucide-react';
import {api,base,save,read} from './live';

export function Alerts({user,login}){
    const ref=useRef();
    const [until,set]=useState(()=>read('wicketsUntil')||0);
    const active=until>Date.now();
    const [busy,wait]=useState(false),[error,warn]=useState('');
    useEffect(()=>{
        if(!until)return;
        const timer=setTimeout(()=>set(0),Math.max(0,until-Date.now()));
        return ()=>clearTimeout(timer);
    },[until]);
    async function toggle(){
        wait(true);warn('');
        try{
            if(!active && !user){ref.current.close();login();return}
            if(!active && (!('PushManager' in window) || !('Notification' in window) ||
                await Notification.requestPermission()!=='granted'))throw Error('Allow notifications in a browser with Web Push support.');
            const reg=await navigator.serviceWorker.ready;
            const existing=await reg.pushManager.getSubscription();
            if(active){
                if(existing)await existing.unsubscribe();
                save('wicketsUntil',0);set(0);
                if(user)await api(base+'alerts',{disable:true});
            }else{
                const {publicKey}=await api(base+'alerts');
                const sub=existing||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey});
                const result=await api(base+'alerts',sub.toJSON());
                const expiry=Date.parse(result.expiresAt);
                set(expiry);save('wicketsUntil',expiry);
            }
            ref.current.close();
        }catch(err){warn(err.message)}finally{wait(false)}
    }
    return <div className="alertBox">
        <button aria-label="Wicket alerts" aria-pressed={active} onClick={()=>ref.current.showModal()}>{active?<BellRing/>:<Bell/>}</button>
        <dialog ref={ref} aria-label="Wicket alerts">
            <button className="close" aria-label="Close" onClick={()=>ref.current.close()}><X/></button>
            <h2>Wicket alerts</h2>
            <p>{active?'On until '+new Date(until).toLocaleTimeString():'Get a notification for each demo wicket for 10 minutes, even with the tab closed. You can stop alerts here.'}</p>
            <p role="alert">{error}</p>
            <button disabled={busy} className="action" onClick={toggle}>{active?'Stop alerts':user?'Enable for 10 minutes':'Sign in to enable'}</button>
        </dialog>
    </div>
}

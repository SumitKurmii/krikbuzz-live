import React from 'react';
import {RefreshCw, WifiOff} from 'lucide-react';

/** A real loading state, never a fabricated score. The app continues retrying in live.js. */
export function Loading({status='Connecting', historical=false, retry, error}){
    const offline=status==='Offline';
    const late=status==='Reconnecting'||!!error;
    const title=offline?'You’re offline':error?'Match history unavailable':historical?'Opening scorecard':late?'Reconnecting to the action':'Getting the match ready';
    const detail=offline?'Reconnect to the internet to receive the live score.':error?'Try retrieving the saved match history again.':historical?'Retrieving the actual match history.':late?'We’re retrying automatically.':'Connecting to the live score and commentary feed.';
    return <section className="match-loading" role="status" aria-live="polite">
        <div className={'loading-ball'+(offline?' still':'')} aria-hidden="true"><img src="/ball.svg" alt=""/></div>
        <div className="loading-copy">
            <span className="loading-kicker">{historical?'MATCH ARCHIVE':'KRIKBUZZ LIVE'} <i/></span>
            <h2>{title}<span className="loading-dots" aria-hidden="true">...</span></h2>
            <p>{detail}</p>
            {(offline||late)&&<button type="button" onClick={retry||(()=>window.location.reload())}>{offline?<WifiOff/>:<RefreshCw/>} {historical?'Retry history':'Retry connection'}</button>}
        </div>
        <div className="loading-skeleton" aria-hidden="true"><i/><i/><i/></div>
    </section>
}

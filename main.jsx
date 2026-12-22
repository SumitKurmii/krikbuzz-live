import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

function Match() {
  const [ball, setBall] = useState(null);
  const [status, setStatus] = useState('Connecting');
  useEffect(() => {
    let socket, timer, done = false;
    function connect() {
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      socket = new WebSocket(protocol + '//' + location.host + '/ws?matchId=demo');
      socket.onmessage = e => {
        setBall(JSON.parse(e.data));
        setStatus('Live');
      };
      socket.onclose = () => {
        if (done) return;
        setStatus('Reconnecting');
        timer = setTimeout(connect, 1500);
      };
    }
    connect();
    return () => { done = true; clearTimeout(timer); socket.close(); };
  }, []);
  const score = ball?.score;
  return <main>
    <header><b>Krikbuzz <em>Live</em></b><span role="status">{status}</span></header>
    <section>
      <small>SIMULATOR &nbsp; / &nbsp; 01</small>
      <h1>Practice over</h1>
      {score && <>
        <div className="score" aria-live="polite">{score.runs}/{score.wickets} <strong>{score.overs} ov</strong></div>
        <p>Run rate <b>{score.runRate}</b> &nbsp; · &nbsp; Legal balls <b>{score.legal}/6</b></p>
        <div className="balls">{ball.events.map((e,i) => <span key={i} data-event={e}>{e}</span>)}</div>
      </>}
    </section>
    <p>Eight deliveries on repeat. Wides and no-balls add a run without using a legal ball.</p>
    {ball && <details open><summary>WebSocket message #{ball.seq}</summary><pre>{JSON.stringify(ball,null,2)}</pre></details>}
  </main>;
}
createRoot(document.getElementById('root')).render(<Match/>);

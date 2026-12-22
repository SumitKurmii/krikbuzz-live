import { createServer } from 'node:http';
import { join } from 'node:path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { applyBall } from './score.js';

const app = express();
const server = createServer(app);
const hub = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 });
const dist = join(import.meta.dirname, 'dist');

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Unknown API route' }));
app.use('/ws', (_req, res) => res.status(426).send('WebSocket upgrade required'));
app.use(express.static(dist));
app.get('/{*path}', (_req, res) => res.sendFile(join(dist, 'index.html')));

// Shared practice feed. Every connection sees the same phase of this over.
const deliveries = [1, 'Wd', 4, 0, 'W', 'Nb', 2, 1];
let seq = 0;
let score;
let latest;
function tick() {
  const i = seq % deliveries.length;
  if (i === 0) score = { runs: 0, wickets: 0, legal: 0 };
  score = applyBall(score, deliveries[i]);
  latest = JSON.stringify({
    type: 'ball', matchId: 'demo', seq: ++seq, createdAtMs: Date.now(),
    events: deliveries.slice(0, i + 1), score
  });
  for (const client of hub.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(latest);
  }
}
tick();
setInterval(tick, 2500);
hub.on('connection', socket => {
  socket.on('error', err => console.warn(err.message));
  socket.send(latest);
});
server.listen(Number(process.env.PORT || 7001), '0.0.0.0', () => {
  console.log('Listening on port ' + server.address().port);
});

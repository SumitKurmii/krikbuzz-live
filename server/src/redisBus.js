import { randomUUID } from 'node:crypto';
import { createClient } from 'redis';

// Redis is a notification transport, never the source of match data. Each
// instance delivers its own post-commit event locally and publishes it once.
// A subscriber ignores its own notification; the SQL replay hub handles gaps.
export async function openRedisBus(url, channel = 'krikbuzz:demo:v1') {
    if (!url) return null;
    const origin = randomUUID();
    const opts = { url, disableOfflineQueue: true, socket: {
        connectTimeout: 3000, reconnectStrategy: n => n >= 4 ? false : Math.min(5000, 250 * 2 ** n)
    }};
    const publisher = createClient(opts);
    const subscriber = publisher.duplicate();
    const bad = () => console.warn('Redis fan-out connection unavailable; SQL replay remains authoritative');
    publisher.on('error', bad);
    subscriber.on('error', bad);
    let receive = null;
    let onRecovered = null;
    let subscribed = false;
    subscriber.on('ready', () => { if (subscribed) onRecovered?.(); });
    const close = () => {
        receive = null; onRecovered = null;
        for (const client of [subscriber,publisher]) if (client.isOpen) client.destroy();
    };
    try {
        await Promise.all([publisher.connect(), subscriber.connect()]);
        await subscriber.subscribe(channel, raw => {
            try {
                const envelope = JSON.parse(raw);
                if (envelope.origin === origin || !envelope.event) return;
                const event = envelope.event;
                if (!['ball','chat','leaderboard','summary'].includes(event.type)) return;
                if (event.type === 'ball' && (!Number.isSafeInteger(event.seq) || event.seq < 1 || event.matchId !== 'demo')) return;
                receive?.(event);
            } catch { console.warn('Invalid Redis match notification ignored'); }
        });
        subscribed = true;
        return {
            listen(fn, recovered) { receive = fn; onRecovered = recovered; },
            publish(event) {
                if (!publisher.isReady) return;
                void publisher.publish(channel, JSON.stringify({origin,event})).catch(bad);
            },
            close
        };
    } catch (err) { close(); throw err; }
}

import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import {clientKey,makeLimiter} from './rateLimit.js';

const derive = promisify(scrypt);
const hashToken = token => createHash('sha256').update(token).digest('hex');
const normalize = value => typeof value === 'string' ? value.trim() : '';

async function passwordKey(password, salt) {
    return derive(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
}

export async function requireUser(req, res, next) {
    const token = /^Bearer ([a-f0-9]{64})$/i.exec(req.get('authorization') || '')?.[1];
    if (token) {
        const { rows } = await req.app.locals.db.query(
            'SELECT u.id, u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()',
            [hashToken(token)]);
        req.user = rows[0];
    }
    if (!req.user) return res.status(401).json({ error: 'Sign in required' });
    next();
}

export function mountAuth(app, tick) {
    const db = app.locals.db;
    let running = 0;
    // Shared signup/login limits stop both guessing and account creation abuse.
    // Count malformed and failed attempts too, before scrypt or database I/O.
    const fast=makeLimiter({perKey:8,global:80});
    const slow=makeLimiter({perKey:30,global:600,windowMs:900000});
    function handler(signup) {
        return async (req,res) => {
            const ip=clientKey(req);
            if(!fast(ip))return res.status(429).set('Retry-After','60').json({error:'Too many sign-in attempts. Try again shortly.'});
            if(!slow(ip))return res.status(429).set('Retry-After','900').json({error:'Too many sign-in attempts. Try again in 15 minutes.'});
            const email = normalize(req.body?.email).toLowerCase();
            const name = normalize(req.body?.name);
            const password = req.body?.password;
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
                typeof password !== 'string' || password.length < 8 || password.length > 256 ||
                (signup && (!name || name.length > 60))) {
                return res.status(400).json({error:'Check email, name and password (8–256 characters)'});
            }
            // Bound concurrent memory-heavy password calculations.
            if (running >= 4) return res.status(503).json({error:'Please retry shortly'});
            running++;
            try {
                let user;
                if (signup) {
                    const salt = randomBytes(16).toString('hex');
                    const key = await passwordKey(password,salt);
                    const { rows } = await db.query(
                        'INSERT INTO users(email,name,password_hash) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id,email,name,role',
                        [email,name,salt + ':' + key.toString('hex')]);
                    if (!rows.length) return res.status(409).json({error:'Email already registered'});
                    user = rows[0];
                } else {
                    const { rows } = await db.query('SELECT * FROM users WHERE email=$1',[email]);
                    const record = rows[0];
                    const [salt, hash] = (record?.password_hash ?? 'missing:').split(':');
                    const key = await passwordKey(password,salt);
                    if (!record || !timingSafeEqual(key,Buffer.from(hash,'hex'))) {
                        return res.status(401).json({error:'Invalid credentials'});
                    }
                    const { id, name, role } = record;
                    user = {id,email,name,role};
                }
                const token = randomBytes(32).toString('hex');
                await db.query("INSERT INTO sessions VALUES ($1,$2,now()+interval '7 days')",[hashToken(token),user.id]);
                res.json({token,user});
            } finally { running--; }
        };
    }
    app.post('/api/auth/signup',handler(true));
    app.post('/api/auth/login',handler(false));
    app.post('/api/matches/demo/simulate', requireUser, async (req,res) => {
        if (req.user.role !== 'admin') return res.status(403).json({error:'Admin required'});
        res.json(await tick({force:true}));
    });
}

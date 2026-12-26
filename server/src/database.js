import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { newMatch } from './engine/scoring.js';

export async function openDatabase(url, directory = join(import.meta.dirname, '../.data')) {
    let db;
    if (url) {
        const { Pool } = await import('pg');
        const connection = typeof url === "string" ? {connectionString:url} : url;
        const pool = new Pool({ ...connection, max: 8, connectionTimeoutMillis: 5000 });
        pool.on('error', err => console.error('Idle database connection', err.message));
        db = {
            query: (sql, args) => pool.query(sql, args),
            close: () => pool.end(),
            async transaction(work) {
                const client = await pool.connect();
                try {
                    await client.query('BEGIN');
                    const result = await work(client);
                    await client.query('COMMIT');
                    return result;
                } catch (err) {
                    await client.query('ROLLBACK');
                    throw err;
                } finally {
                    client.release();
                }
            }
        };
    } else {
        const { PGlite } = await import('@electric-sql/pglite');
        db = new PGlite(directory);
    }
    const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
    try {
        if (url) await db.query(sql);
        else await db.exec(sql);
        await db.query('INSERT INTO matches(id,state) VALUES ($1,$2) ON CONFLICT DO NOTHING',
            ['demo', JSON.stringify(newMatch())]);
        await db.query('INSERT INTO matches(id,state) VALUES ($1,$2) ON CONFLICT DO NOTHING',['odi-demo',JSON.stringify({matchId:'odi-demo',simulation:true})]);
        return db;
    } catch (err) {
        await db.close();
        throw err;
    }
}

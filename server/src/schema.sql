CREATE TABLE IF NOT EXISTS matches (
    id text PRIMARY KEY,
    state jsonb NOT NULL,
    next_due_ms bigint NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS balls (
    match_id text NOT NULL REFERENCES matches(id),
    seq integer NOT NULL CHECK (seq > 0),
    game_id integer NOT NULL,
    innings integer NOT NULL,
    over_no integer NOT NULL,
    event jsonb NOT NULL,
    PRIMARY KEY (match_id, seq)
);
CREATE INDEX IF NOT EXISTS balls_over ON balls (match_id, game_id, innings, over_no);

CREATE TABLE IF NOT EXISTS users (
    id serial PRIMARY KEY,
    email text NOT NULL UNIQUE,
    name text NOT NULL,
    password_hash text NOT NULL,
    role text NOT NULL DEFAULT 'fan' CHECK(role IN ('fan','admin'))
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash text PRIMARY KEY,
    user_id integer NOT NULL REFERENCES users(id),
    expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS predictions (
    match_id text NOT NULL REFERENCES matches(id),
    game_id integer NOT NULL,
    innings integer NOT NULL,
    over_no integer NOT NULL,
    user_id integer NOT NULL REFERENCES users(id),
    bucket text NOT NULL CHECK (bucket IN ('0-5','6-10','11+')),
    points integer CHECK (points IN (0,3,10)),
    voided boolean NOT NULL DEFAULT false,
    PRIMARY KEY (match_id, game_id, innings, over_no, user_id)
);

CREATE TABLE IF NOT EXISTS chat (
    id serial PRIMARY KEY,
    match_id text NOT NULL REFERENCES matches(id),
    user_id integer NOT NULL REFERENCES users(id),
    body text NOT NULL CHECK (length(body) BETWEEN 1 AND 280),
    sent_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS chat_recent ON chat(match_id,id);
CREATE INDEX IF NOT EXISTS chat_limit ON chat(user_id,sent_at);

CREATE TABLE IF NOT EXISTS summaries (
    seq integer PRIMARY KEY,
    data jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS push_identity (
    id integer PRIMARY KEY CHECK (id=1),
    credentials jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS wicket_alerts (
    user_id integer PRIMARY KEY REFERENCES users(id),
    endpoint text UNIQUE NOT NULL,
    keys jsonb NOT NULL,
    expires_at timestamptz NOT NULL
);

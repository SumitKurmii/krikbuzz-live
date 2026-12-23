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

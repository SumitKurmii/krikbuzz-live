// A T10 game has two innings. The demo stream lives across many games.
export const LIMIT = 60;
const teams = ['India', 'Australia'];
const allowed = {
    DOT: [0], RUN: [1, 2, 3], FOUR: [4], SIX: [6],
    WICKET: [0], WIDE: [1], NO_BALL: [1]
};

export function getOvers(legalBalls) {
    const over = Math.floor(legalBalls / 6);
    const balls = legalBalls % 6;
    return `${over}.${balls}`;
}

export function calculateRunRate(runs, legalBalls) {
    if (legalBalls === 0) return '0.00';
    return (runs * 6 / legalBalls).toFixed(2);
}

export function newMatch(gameId = 1, seq = 0) {
    return {
        matchId: 'demo', gameId, seq, innings: 1, team: teams[0],
        runs: 0, wickets: 0, legalBalls: 0, extras: 0,
        overs: '0.0', runRate: '0.00', target: null,
        striker: 1, partner: 2, freeHit: false, batterRuns: {},
        inningsEnded: false, result: null
    };
}

// Keep the final score visible until the next delivery arrives.
export function beforeNextBall(state) {
    if (!state.inningsEnded) return state;
    if (state.innings === 2) return newMatch(state.gameId + 1, state.seq);
    return {
        ...newMatch(state.gameId, state.seq), ...(state.roster?{roster:state.roster}:{}),...(state.bowlerPoolVersion?{bowlerPoolVersion:state.bowlerPoolVersion}:{}),
        innings: 2, team: teams[1], target: state.runs + 1
    };
}

export function applyBall(state, ball) {
    const s = beforeNextBall(state);
    if (!Object.hasOwn(allowed, ball.type) || !allowed[ball.type].includes(ball.runs)) {
        throw new Error('Invalid delivery');
    }
    const wicket = ball.type === 'WICKET'; // only bowled dismissals in this simulator
    if (s.freeHit && wicket) throw new Error('Cannot be bowled on a free hit');
    const legal = ball.type !== 'WIDE' && ball.type !== 'NO_BALL';
    const runs = s.runs + ball.runs;
    const wickets = s.wickets + Number(wicket);
    const legalBalls = s.legalBalls + Number(legal);
    // Old snapshots without individual totals wait for the next innings.
    const batterRuns = s.batterRuns && {
        ...s.batterRuns, [s.striker]:(s.batterRuns[s.striker]??0)+(legal?ball.runs:0)
    };
    const chased = s.target !== null && runs >= s.target;
    const inningsEnded = chased || wickets === 10 || legalBalls === LIMIT;

    let { striker, partner } = s;
    if (wicket && wickets < 10) striker = wickets + 2;
    if (legal && ball.runs % 2 === 1) [striker, partner] = [partner, striker];
    if (legal && legalBalls % 6 === 0) [striker, partner] = [partner, striker];

    let result = null;
    if (inningsEnded && s.innings === 2) {
        if (chased) result = teams[1] + ' won by ' + (10 - wickets) + ' wickets';
        else if (runs === s.target - 1) result = 'Tie';
        else result = teams[0] + ' won by ' + (s.target - 1 - runs) + ' runs';
    }
    return {
        ...s, seq: s.seq + 1, runs, wickets, batterRuns, legalBalls, striker, partner,
        lastOver: Math.floor(s.legalBalls / 6) + 1,
        extras: s.extras + (legal ? 0 : ball.runs),
        freeHit: ball.type === 'NO_BALL' || (!legal && s.freeHit),
        overs: getOvers(legalBalls), runRate: calculateRunRate(runs, legalBalls),
        inningsEnded, result
    };
}

export function delivery(previous, ball, createdAtMs) {
    const s = beforeNextBall(previous);
    const score = applyBall(s, ball);
    const over = Math.floor(s.legalBalls / 6) + 1;
    const before = s.batterRuns?.[s.striker] ?? 0;
    const after = score.batterRuns?.[s.striker] ?? 0;
    const milestone = [50,100,150,200,250,300,350].find(mark=>before<mark&&after>=mark);
    const legal = score.legalBalls !== s.legalBalls;
    return {
        type: 'ball', ...(milestone?{milestone}:{}), matchId: s.matchId, seq: score.seq, gameId: s.gameId,
        innings: s.innings, over, createdAtMs, legal, outcome: ball.type,
        runs: ball.runs, batRuns: legal ? ball.runs : 0, extras: legal ? 0 : ball.runs,
        wicket: ball.type === 'WICKET', batter: s.team + ' #' + s.striker,
        bowler: teams[2 - s.innings] + ' #' + (s.bowlerPoolVersion===2&&s.innings===2?[5,6,9,10,11][(over-1)%5]:7 + (over - 1) % 5), score
    };
}

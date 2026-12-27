// Bounded cache for public, complete T10 game history (no sessions or chat).
export const HISTORY_CACHE_KEY='t10-scorecard-v1';

export function historySnapshot(gameId,balls,savedAt=Date.now()){
    if(!Number.isSafeInteger(gameId)||!Array.isArray(balls)||!balls.length||balls.length>512
        ||!Number.isFinite(savedAt))return null;
    const first=balls[0];
    if(first?.innings!==1||first.over!==1||first.score?.legalBalls>1||first.score?.runs!==first.runs)return null;
    if(!balls.every((b,i)=>b?.gameId===gameId&&Number.isSafeInteger(b.seq)&&b.score?.gameId===gameId
        &&(!i||b.seq===balls[i-1].seq+1)))return null;
    return {gameId,balls,savedAt};
}

export function restoreHistory(saved,gameId){
    if(!saved||saved.gameId!==gameId)return null;
    return historySnapshot(gameId,saved.balls,saved.savedAt);
}

// Deterministic award from the actual simulated deliveries, not an LLM.
// 1 point per batting run + 20 per wicket (all simulator wickets are bowled).
export const MATCH_BREAK_MS=30000;

export function playerOfMatch(balls){
    const stats=new Map();
    function row(player){
        if(!player)return null;
        if(!stats.has(player))stats.set(player,{player,runs:0,wickets:0});
        return stats.get(player);
    }
    for(const b of balls){
        const batter=row(b.batter),bowler=row(b.bowler);
        if(batter)batter.runs+=b.batRuns??(b.legal?b.runs:0);
        if(bowler&&b.wicket)bowler.wickets++;
    }
    return [...stats.values()].map(s=>({...s,points:s.runs+20*s.wickets}))
        .sort((a,b)=>b.points-a.points||b.wickets-a.wickets||b.runs-a.runs||a.player.localeCompare(b.player))[0]??null;
}

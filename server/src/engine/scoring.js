const state={
    matchId:"demo",
    innings:1,
    runs:0,
    wickets:0,
    legalBalls:0,
    extras:0,
    seq:0
}
export function getOvers(legalBalls){
    let over=Math.floor(legalBalls/6)
    let balls=legalBalls%6
   
    return `${over}.${balls}`;
}
export function calculateRunRate(runs,legalBalls){
        if (legalBalls === 0) return "0.00";
    return (runs*6/legalBalls).toFixed(2);
}

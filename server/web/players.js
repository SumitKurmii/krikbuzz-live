// Fictional squads. Stable IDs in SQL still work for games recorded before this release.
const squads={
    India:['Aarav Mehta','Kabir Sethi','Vihaan Rao','Adil Khan','Rohan Nair','Yash Pal','Arjun Suri','Nikhil Das','Ishaan Lal','Dev Kapoor','Neel Shah'],
    Australia:['Eli Turner','Noah Reid','Jack Fraser','Sam Murray','Luke Webb','Finn Clark','Harry Stone','Tom Blair','Owen Hill','Ben Ford','Alex Hayes']
};
export const names=text=>text?.replace(/\b(India|Australia) #(\d+)\b/g,(id,team,i)=>squads[team][i-1]??id);

export function hindi(b){
    const call={DOT:'कोई रन नहीं',WIDE:'वाइड, एक अतिरिक्त रन',NO_BALL:'नो बॉल, एक अतिरिक्त रन',
        WICKET:'बोल्ड! विकेट गिरा',FOUR:'चौका!',SIX:'छक्का!',RUN:b.runs+' रन'}[b.outcome];
    return names(b.bowler+' → '+b.batter)+' · '+call;
}

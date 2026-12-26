export const WINDOW=150;

// Display position and replay acknowledgement are independent. A current
// snapshot never acknowledges unseen deliveries on a returning client's behalf.
export function restoreBuffer(saved,fallback=[]){
    const log=(Array.isArray(saved?.balls)?saved.balls:Array.isArray(fallback)?fallback:[]).slice(-WINDOW);
    const visible=log.at(-1)?.seq;
    const cursor=Number.isSafeInteger(saved?.cursor)&&saved.cursor>=0&&saved.cursor<=(visible??0)
        ?saved.cursor:visible;
    return {log,cursor};
}

export function snapshotBuffer(buffer,recent,reset=false){
    buffer.log=recent.slice(-WINDOW);
    if(reset||buffer.cursor===undefined)buffer.cursor=buffer.log.at(-1)?.seq??0;
}

export function applyReplay(buffer,ball){
    if(ball.seq<=buffer.cursor)return 'duplicate';
    if(ball.seq!==buffer.cursor+1)return 'gap';
    buffer.cursor=ball.seq;
    if(ball.seq<=(buffer.log.at(-1)?.seq??0))return 'replayed';
    buffer.log=[...buffer.log.slice(-(WINDOW-1)),ball];
    return 'display';
}

export function caughtUp(buffer,target){
    return buffer.cursor>=Math.max(target,buffer.log.at(-1)?.seq??0);
}

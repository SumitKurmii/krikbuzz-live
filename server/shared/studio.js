import {calls,channels,outcomes} from './calls.js';
import {LIMIT} from '../src/engine/scoring.js';
import {names} from '../web/players.js';

export const keyFor=b=>b.outcome==='RUN'?'RUN'+b.runs:b.outcome;
const colour={
    stadium:[
        'A little victory for the bowler in a game where every delivery has a price.',
        'It may look small on the board, but those singles have a way of adding up.',
        'The scoreboard moves twice as far as it would for a single.',
        'Just one short of a boundary, with all three runs off the bat!',
        'One delivery does the work of four singles. That is the power of a boundary!',
        'A whole over of singles packed into one swing of the bat!',
        'That is the sound every bowler wants and every batter dreads.',
        'A run for the batting side without a legal ball disappearing.',
        'An expensive mistake in a game with just ten overs a side.'
    ],
    desi:[
        'रनों की दुकान खुली थी, मगर इस बार बिक्री नहीं हुई।',
        'बूँद से भरता है घड़ा, एक से ही बनता है स्कोर बड़ा।',
        'रनों की माला में दो मोती और पिरो दिए।',
        'न चौका न छक्का, फिर भी तीन का सौदा पक्का।',
        'जहाँ बल्ला बोलता है, वहाँ हिसाब की किताब में चार पन्ने पलटते हैं।',
        'छह पंक्तियों की कविता थी, बल्ले ने एक ही पंक्ति में सुना दी।',
        'कभी बल्ले की चलती है, कभी गेंद अपनी कहानी ख़ुद लिखती है।',
        'बिन माँगे मिला तोहफ़ा भी उतना ही काम आता है जितना कमाया हुआ रन।',
        'गेंदबाज़ की छोटी सी चूक भी बल्लेबाज़ की गुल्लक भर जाती है।'
    ],
    analyst:[
        'A dot uses one of the sixty legal balls available to the batting side.',
        'The scoring pace for that delivery alone is the equivalent of six runs an over.',
        'Two off a single ball is twice the return of a run-a-ball approach.',
        'The batters have added three without spending three legal balls.',
        'That boundary is worth four singles for the cost of one delivery.',
        'That one delivery has yielded the same return as six singles.',
        'The batting side loses a wicket without adding to the total.',
        'The extra counts against the bowler and leaves the legal ball count unchanged.',
        'The penalty counts in the team total as an extra.'
    ],
    gully:[
        'Ek ball kharch, run ka wallet abhi bhi wahi hai.',
        'Scoreboard ki dukaan pe chhutta bhi chalta hai, yaar.',
        'Ek ball ka ticket liya aur do run ka show dekh liya!',
        'Gully mein itna bhaagna padta toh hum paani maang lete.',
        'Apni gali mein hota toh abhi boundary ki line pe debate shuru ho jaati.',
        'Gully ka match hota toh ab ball dhoondhne ki duty kiski hoti?',
        'Apni gali mein ab bat lene ke liye sab haath khade kar dete.',
        'Scoreboard ko gift mila aur ball ka kharcha bhi nahi hua.',
        'Pehle ek run ka fine aur legal ball ka meter bhi nahi chala.'
    ],
    radio:[
        'The batting total stays exactly where it was before that delivery.',
        'That single is entered against the batter in the scorebook.',
        'Both runs are credited to the batter on this occasion.',
        'Three runs go down in the book, all of them off the bat.',
        'The scorer marks a four alongside the batter’s name.',
        'The maximum goes down in the book against the bowler.',
        'The dismissal is recorded as bowled, with no addition to the score.',
        'The scorer enters a single wide in the extras column.',
        'The scorer adds a no-ball to the extras column.'
    ]
};

const substitutes=(line,b)=>line.replace(/\b[BP]\b/g,id=>names(id==='B'?b.batter:b.bowler,b.score?.roster));
const choose=(mode,en,hi,mix)=>mode==='desi'?hi:mode==='gully'?mix:en;
const team=s=>s.team==='India'?'भारत':s.team==='Sri Lanka'?'श्रीलंका':'ऑस्ट्रेलिया';

function closing(b,mode){
    const s=b.score, left=(s.ballLimit??LIMIT)-s.legalBalls, need=s.target-s.runs;
    const chase=b.matchId==='odi-demo'?'India':'Australia', defend=b.matchId==='odi-demo'?'Sri Lanka':'India';
    const chaseHi=team({team:chase}),defendHi=team({team:defend});
    const say=(...args)=>choose(mode,...args);
    if(s.result){
        if(s.result==='Tie')return say('Scores level at the finish. The match is tied!','स्कोर बराबर, मुकाबला टाई!','Dono ka score barabar, match tie!');
        const won=need<=0;
        const margin=won?10-s.wickets:need-1;
        return say(s.result.replace(/1 wickets\b/,'1 wicket').replace(/\b1 runs\b/,'1 run')+'!',
            won?chaseHi+' ने '+margin+' विकेट से बाज़ी जीत ली!':defendHi+' ने '+margin+' रन से मैच जीत लिया!',
            (won?chase+' ne '+margin+' wicket':defend+' ne '+margin+' run')+' se match jeet liya!');
    }
    if(s.inningsEnded)return say('That ends the innings. '+chase+' need '+(s.runs+1)+' to win.',
        'पारी समाप्त। '+chaseHi+' को जीत के लिए '+(s.runs+1)+' रन चाहिए।','Innings khatam. '+chase+' ka target '+(s.runs+1)+' hai.');
    if(s.target){
        if(mode==='analyst')return need+' needed from '+left+'. The required rate is '+(need*6/left).toFixed(2)+' per over.';
        if(left===1)return say('One ball left. '+need+' to win!','आख़िरी गेंद बाकी है। जीत के लिए '+need+' रन चाहिए!','Bas ek ball. Jeet ke liye '+need+' run!');
        const close=left<=6;
        return say((close?'The equation now is ':chase+' need ')+need+' from '+left+(left===1?' ball.':' balls.'),
            'अब जीत के लिए '+left+' गेंदों में '+need+' रन चाहिए।','Ab '+left+' ball mein '+need+' run chahiye.');
    }
    const remaining=6-s.legalBalls%6;
    if(b.legal&&remaining===6)return say('That completes over '+b.over+'. '+left+' legal balls remain.',
        'ओवर पूरा हुआ। अभी '+left+' गेंदें बाकी हैं।','Over '+b.over+' khatam. Abhi '+left+' ball baaki hain.');
    if(left===1)return say('One legal ball remains in the innings.','पारी की एक गेंद बाकी है।','Ek legal ball baaki hai.');
    return say(left+' legal balls remain in the innings.', 'पारी में '+left+' गेंदें बाकी हैं।','Abhi innings mein '+left+' ball baaki hain.');
}

function special(b,mode){
    const s=b.score, batter=names(b.batter,b.score?.roster);
    const say=(...args)=>choose(mode,...args);
    if(b.milestone)return say(batter+' reaches '+b.milestone+'!',batter+' ने '+b.milestone+' रन पूरे किए!',batter+' ke '+b.milestone+' poore!');
    if(s.inningsEnded)return '';
    if(s.freeHit)return say('The next delivery is a free hit.', 'अब अगली गेंद पर फ़्री हिट है।','Agli ball free hit hai.');
    if(s.target&&s.target-s.runs===1)return say('The scores are level.', 'दोनों टीमों का स्कोर बराबर है।','Score barabar hai.');
    if(b.wicket)return say((10-s.wickets)+(s.wickets===9?' wicket in hand.':' wickets in hand.'), 'अब '+(10-s.wickets)+' विकेट हाथ में हैं।','Ab '+(10-s.wickets)+' wicket haath mein hain.');
    if(b.legal&&s.legalBalls%6===0&&s.target)return say('That ends the over.', 'ओवर समाप्त।','Over khatam.');
    return '';
}

export function renderCall(b,mode='stadium',length='detailed'){
    if(!Object.hasOwn(channels,mode))mode='stadium';
    const key=keyFor(b), i=outcomes.indexOf(key);
    if(i<0)return b.commentary||b.outcome;
    const plan=b.studio?.[mode];
    const index=plan?.[0]??((Math.imul(b.seq,2654435761)>>>16)%4);
    const opener=substitutes(calls[mode][key][index],b);
    const s=b.score;
    if(length==='quick'||!s)return opener;
    const detail=special(b,mode);
    const score=choose(mode,s.team+' are '+s.runs+' for '+s.wickets+' after '+s.overs+' overs.',
        team(s)+' का स्कोर '+s.overs+' ओवर में '+s.runs+'/'+s.wickets+' है।',
        s.overs+' over ke baad '+s.team+' ka score '+s.runs+'/'+s.wickets+' hai.');
    const rate=choose(mode,'The run rate stands at '+s.runRate+' per over.',
        'रन रेट '+s.runRate+' है।','Run rate ab '+s.runRate+' hai.');
    const extras=choose(mode,'Extras account for '+s.extras+' of those runs.',
        'इनमें '+s.extras+' रन अतिरिक्त हैं।','Ismein '+s.extras+' run extras se aaye.');
    const finish=closing(b,mode);
    const long=length==='show';
    const focus=plan?.[1]??b.seq%3;
    const player=b.batter?.split('#')[1];
    const individual=s.batterRuns?.[player];
    const personal=individual!==undefined&&b.batRuns>0&&!b.milestone?choose(mode,
        names(b.batter,b.score?.roster)+' moves to '+individual+' for the innings.',
        names(b.batter,b.score?.roster)+' के खाते में अब '+individual+' रन हो गए हैं।',
        names(b.batter,b.score?.roster)+' ka personal score ab '+individual+' hai.'):'';
    // Rotate colour with a delivery-specific fact, especially on repeated singles.
    const alternative=personal||(s.extras?extras:s.legalBalls?rate:'');
    const colourLine=b.matchId==='odi-demo'?colour[mode][i].replace('ten overs','fifty overs').replace('sixty legal balls','three hundred legal balls'):colour[mode][i];
    const extra=focus===0||!alternative?colourLine:
        focus===2&&s.legalBalls?rate:alternative;
    const parts=[opener,detail,score,finish];
    if(long) {
        if(extra===colourLine)parts.splice(1,0,extra);
        else parts.splice(-1,0,extra);
        if(parts.join(' ').split(/\s+/).length<35){
            if(extra!==colourLine)parts.splice(1,0,colourLine);
            else if(alternative)parts.splice(-1,0,alternative);
        }
    }
    return parts.filter(Boolean).join(' ');
}

export function examples(key){
    return Object.fromEntries(Object.keys(channels).map(mode=>[mode,{
        openings:calls[mode][key],colour:colour[mode][outcomes.indexOf(key)]
    }]));
}

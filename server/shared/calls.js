// Four original opening calls per outcome and channel. B is the batter and P the bowler.
// The simulator knows only the outcome, never the trajectory, shot or crowd reaction.
export const channels = {
    stadium:'Stadium Thunder',
    desi:'Desi Darbar',
    analyst:'Cricket Analyst',
    gully:'Gully Cricket',
    radio:'Classic Radio'
};
export const outcomes=['DOT','RUN1','RUN2','RUN3','FOUR','SIX','WICKET','WIDE','NO_BALL'];
const scripts={
stadium:[
    'Nothing doing! P keeps B quiet.|Dot ball! P gets this one right.|No run! That ball belongs to P.|B gets nothing off P this time.',
    'One for B. Every run counts!|A single! B keeps the score moving.|B takes one off P.|Just the one, but B makes it count.',
    'Two! B has a couple off P.|A pair of runs for B!|Two more to B off P.|B comes away with a couple!',
    'Three! Now that is a rare return.|B picks up three off P!|A triple! Put three against B.|Three runs. A big return without a boundary!',
    'Four! B finds the boundary!|Boundary to B! Four off P.|That is four! B makes this one count.|Four runs in one go for B!',
    'Six! B clears the rope!|Maximum! B takes six off P.|Six runs! What a moment for B!|Over the boundary for six! B delivers.',
    'Bowled! P has got B!|Wicket! P bowls B!|And B is gone! Bowled by P.|P strikes! B is out, bowled!',
    'Wide! P gives away an extra.|A wide from P. Add one!|One to the total. P goes wide!|Wide ball! An extra against P.',
    'No-ball! An extra off P.|No-ball from P! One added.|One extra! P has bowled a no-ball.|It is a no-ball! A run against P.'
],
desi:[
    'रन नहीं! P ने खाता बंद रखा।|खाली गेंद! B को कुछ नहीं मिला।|इस बार P की चली, कोई रन नहीं।|गेंद गई, गिनती वहीं! डॉट बॉल।',
    'एक रन! B ने गुल्लक में सिक्का डाला।|B के खाते में एक मोती।|सिर्फ़ एक सही, पर जोड़ तो बढ़ा!|B ने एक रन चुरा लिया।',
    'दो रन! B को मिला जोड़ी का तोहफ़ा।|एक नहीं, दो! B की कमाई बढ़ी।|दो रन और, हिसाब में आया थोड़ा ज़ोर!|B के बल्ले से रनों की जोड़ी।',
    'तीन रन! ये तो तिकड़ी बन गई।|बिना चौके के तीन, क्या बात है B!|एक, दो और पूरे तीन रन!|B के खाते में तीन की सौगात।',
    'चौका! B ने चौखट पार कर ली।|चार रन! B के बल्ले की चली।|B का चौका, P का हिसाब बिगड़ा!|चौका लगा और खाते में चार की बहार!',
    'छक्का! B के बल्ले से निकला आसमानी पैग़ाम।|सीमा के पार, पूरे छह! वाह B!|छह रन! B ने हद ही पार कर दी।|B का छक्का! बल्ले की ज़ुबान में बड़ा जवाब।',
    'बोल्ड! P ने B की पारी पर विराम लगाया।|विकेट! P की गेंद, B का खेल ख़त्म।|B बोल्ड! P के हिस्से आया विकेट।|P ने गिल्लियाँ बिखेरीं, B की विदाई!',
    'वाइड! बिना बल्ला चले एक रन मिला।|P की वाइड, खाते में एक और।|एक मुफ़्त का रन! वाइड का इशारा।|वाइड गेंद! P ने दिया एक अतिरिक्त रन।',
    'नो बॉल! एक रन का जुर्माना।|P की नो बॉल, स्कोर में एक का इज़ाफ़ा।|एक रन मुफ़्त! नो बॉल का फ़ैसला।|नो बॉल! P का हिसाब एक रन से बढ़ा।'
],
analyst:[
    'P concedes nothing to B.|A legal dot from P to B.|No change to the total. B faces a dot.|B uses a delivery without scoring.',
    'B records a single off P.|One run off the bat for B.|B adds one from a legal delivery.|A single goes against P.',
    'B collects two runs off P.|B adds two to the total.|Two off the bat, both credited to B.|P concedes a pair of runs.',
    'B takes three without a boundary.|P concedes three on this delivery.|Three runs off the bat for B.|Three to B from one legal ball.',
    'B takes four off P.|A boundary four for B.|P concedes four runs in one ball.|Four runs off the bat for B.',
    'B scores six from a single delivery.|Six for B, all off the bat.|P concedes a maximum to B.|B turns this delivery into a maximum.',
    'P bowls B for a wicket.|B is out, bowled by P.|A wicket for P. B is bowled.|P ends the innings of B, bowled.',
    'P concedes a wide worth one run.|One wide is charged to P.|A wide adds one to extras.|One extra for a wide from P.',
    'P concedes a no-ball extra.|A no-ball adds one penalty run.|One extra from P for a no-ball.|A no-ball costs P a run.'
],
gully:[
    'Dot ball! P ka brake lag gaya.|B ko iss baar kuch nahi mila.|Zero runs, P ka point!|Score wahin ka wahin. Dot ball!',
    'Single mil gaya, B!|Ek run pocket mein, B.|B ka single, hisaab chalu.|Ek run bhi chalega, boss!',
    'Do run! B ka double bill.|B ke liye easy maths, plus two!|Ek ke saath ek aur, do run!|B ne jodi bana di, two runs.',
    'Teen run! Yeh toh bonus tha.|B ka triple, bhai waah!|Boundary nahi, phir bhi teen!|B ke naam poore teen run.',
    'Chauka! B ne scene bana diya.|Four! B ka boundary special.|B ki taraf se chaar ka gift!|Chaar run, seedha boundary ka bill!',
    'Chhakka! B ne toh kamaal kar diya.|Six! B ka full paisa vasool moment.|B ka maximum, kya baat hai!|Seedha chhe! B ne party kar di.',
    'Bowled! P ne B ki chhutti kar di.|B out! P ka wicket, boss.|P strikes, B bowled!|B ki innings khatam, P ne bowled kiya.',
    'Wide! P ne ek run gift kar diya.|Free ka ek run, wide hai!|P ki wide, score plus one.|Wide ka coupon, ek run pakka!',
    'No-ball! Ek extra mil gaya.|P ka no-ball, plus one!|No-ball pe ek run ka fine.|Ek run bonus, no-ball hai!'
],
radio:[
    'P to B, no run.|B faces P. A dot ball.|There is no run from this delivery.|P has kept B scoreless on that ball.',
    'P to B, a single.|B takes one run here.|One to B from the bowling of P.|And that is a single for B.',
    'P to B for two runs.|B has taken a couple.|Two runs to B on that occasion.|A pair of runs from P’s delivery.',
    'P to B, three runs.|Three taken by B this time.|B adds three runs off P.|That delivery yields three for B.',
    'P to B, and that is four.|Four runs to B, a boundary.|A boundary off P for B.|B scores four on this occasion.',
    'P to B, and it is six.|A six for B off P.|Six runs to B on that delivery.|B has cleared the boundary for six.',
    'P to B, bowled.|B has been bowled by P.|A wicket has fallen. P bowls B.|That is the end of B, bowled by P.',
    'P sends down a wide.|A wide from P adds one extra.|One run is added for a wide.|That is a wide, charged to P.',
    'A no-ball from P.|P has sent down a no-ball.|One extra for a no-ball.|The call is no-ball against P.'
]};
export const calls=Object.fromEntries(Object.entries(scripts).map(([mode,rows])=>
    [mode,Object.fromEntries(rows.map((row,i)=>[outcomes[i],row.split('|')]))]));

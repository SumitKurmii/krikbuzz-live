const outcomes=[
    {type:"DOT",run:0,weight:28},
    {type:"RUN",run:1,weight:32},
    {type:"RUN",run:2,weight:10},
    {type:"RUN",run:3,weight:1},
    {type:"FOUR",run:4,weight:13},
    {type:"SIX",run:6,weight:7},
    {type:"WICKET",run:0,weight:5},
    {type:"WIDE",run:1,weight:3},
    {type:"NO_BALL",run:1,weight:1},
];
export function generateBall(draw=Math.random){
    const random=draw()*100;
    let cumulative=0;
    for(const outcome of outcomes){
        cumulative+=outcome.weight;
        if(random<cumulative){
            return {
                type:outcome.type,
                runs:outcome.run
            };
        }
    }
}
const odiWeights=[['DOT',0,36],['RUN',1,36],['RUN',2,11],['RUN',3,1],['FOUR',4,10],['SIX',6,2],['WICKET',0,2],['WIDE',1,1.5],['NO_BALL',1,.5]];
export function generateOdiBall(draw=Math.random){
    let x=draw()*100;
    for(const [type,runs,w] of odiWeights){
        x-=w;if(x<0)return {type,runs};
    }
    return {type:'DOT',runs:0};
}

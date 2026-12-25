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
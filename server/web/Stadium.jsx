import React from 'react';

export default function Stadium(){
    return <svg className="stadium" viewBox="0 0 720 300" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id="glow"><stop stopColor="#fcffd3" stopOpacity=".85"/><stop offset=".23" stopColor="#d2ffd4" stopOpacity=".29"/><stop offset="1" stopColor="#a3fbd2" stopOpacity="0"/></radialGradient>
        <linearGradient id="sky" x2="0" y2="1"><stop stopColor="#092d35"/><stop offset="1" stopColor="#358b78"/></linearGradient>
        <linearGradient id="grass" x2="0" y2="1"><stop stopColor="#8fae4f"/><stop offset="1" stopColor="#146149"/></linearGradient>
        <pattern id="crowd" width="58" height="16" patternUnits="userSpaceOnUse">
          {Array.from({length:33},(_,i)=><circle key={i} cx={i*13%58} cy={i*i*7%17} r={i%4===0?1.4:.9} fill={['#f2c083','#55a392','#98b5a0','#fafbdd','#478184'][i%5]}/>)}
        </pattern>
        <g id="tower">
          <path d="M-9 148 L-4 10 H4 L9 148 M-7 130L7 110L-6 90L6 70L-5 50L5 30L-4 13" stroke="#0a363a" strokeWidth="4" fill="none"/>
          <rect x="-46" y="-19" width="92" height="40" rx="3" fill="#164f4a"/>
          <circle r="120" fill="url(#glow)"/>
          {Array.from({length:50},(_,i)=><rect key={i} x={-42+i%10*8.6} y={-16+Math.floor(i/10)*7} width="7" height="5" rx="1" fill="#ffffda"/>)}
        </g>
      </defs>
      <path fill="url(#sky)" d="M0 0H720V300H0Z"/>
      {Array.from({length:48},(_,i)=><circle key={i} cx={i*101%722} cy={i*i*17%156} r={i%3===0?1:.5} fill="#fff" opacity=".45"/>)}
      <path d="M580 75L281 211H705Z M284 112L160 219H532Z" fill="#c0ffdd" opacity=".08"/>
      <use href="#tower" transform="translate(291 111)rotate(-10)scale(.67)"/>
      <use href="#tower" transform="translate(619 79)rotate(13)"/>
      <g transform="rotate(-6 500 200)">
        <path d="M0 215Q370 131 820 181V300H0Z" fill="#082e39"/>
        <path d="M0 215Q370 131 820 181" stroke="#94cab4" strokeWidth="5" fill="none"/>
        <path d="M0 226Q370 142 820 192V300H0Z" fill="url(#crowd)" opacity=".8"/>
        <path d="M0 250Q370 166 820 216" stroke="#0e454a" strokeWidth="13" fill="none"/>
        <path d="M0 250Q370 166 820 216" stroke="#9ada96" strokeDasharray="40 7" strokeWidth="4" fill="none"/>
        <ellipse cx="438" cy="308" rx="473" ry="81" fill="url(#grass)" stroke="#cafda4" strokeWidth="4"/>
        {[375,286,196,106].map(r=><ellipse key={r} cx="438" cy="302" rx={r} ry={r*.175} fill="none" stroke="#194" strokeOpacity=".24" strokeWidth="8"/>)}
        <path d="M400 290L520 274L558 282L432 299Z" fill="#c2b07c"/>
      </g>
    </svg>
}

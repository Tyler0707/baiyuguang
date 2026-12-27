// Original landscape. A fixed seed keeps the meadow and reflections stable.
function landscape(){
let seed=376, random=()=>((seed=seed*16807%2147483647)/2147483647)
const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const hill=(d,c)=>`<path d="${d} V560H0Z" fill="${c}"/>`
const pines=(x,y,w,h,c,n)=>many(n,()=>{let a=random(),s=(.3+random()*.8)*h;return `<use href="#pine" fill="${c}" transform="translate(${x+w*a} ${y(a)}) scale(${s/100})"/>`})
return `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 540" width="1440" height="540">
<defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#a9d6d3"/><stop offset=".46" stop-color="#fff3cc"/><stop offset=".7" stop-color="#fbd4a0"/></linearGradient>
<radialGradient id="halo"><stop stop-color="#ffd897"/><stop offset="1" stop-color="#ffdf9d" stop-opacity="0"/></radialGradient>
<linearGradient id="lake" x2=".1" y2="1"><stop stop-color="#ffdfa5"/><stop offset=".48" stop-color="#9acbc0"/><stop offset="1" stop-color="#417e76"/></linearGradient>
<linearGradient id="air"><stop offset=".14" stop-color="#f8f7ed"/><stop offset=".32" stop-color="#f8f7ed" stop-opacity=".97"/><stop offset=".48" stop-color="#f8f7ed" stop-opacity=".67"/><stop offset=".65" stop-color="#f8f7ed" stop-opacity="0"/></linearGradient>
<linearGradient id="shirt" x2=".85" y2=".3"><stop stop-color="#ffffff"/><stop offset=".6" stop-color="#ffe9be"/><stop offset="1" stop-color="#dc9965"/></linearGradient>
<linearGradient id="coat" x2=".85" y2=".3"><stop stop-color="#b7c3a6"/><stop offset=".25" stop-color="#5e9084"/><stop offset="1" stop-color="#245957"/></linearGradient>
<filter id="paper"><feTurbulence type="fractalNoise" baseFrequency=".52" numOctaves="3" stitchTiles="stitch"/></filter>
<path id="pine" d="M-2 0V-14L-24-12L-13-22L-21-20L-10-35L-18-32L-9-44L-15-41L-6-58L-11-55L-4-72L-7-71L0-100L6-69L4-71L12-53L8-55L16-39L9-42L18-31L12-32L21-19L13-22L24-12L2-15V0Z"/>
<g id="daisy">${many(8,i=>`<ellipse ry="5" rx="2.2" cy="-5" fill="#fff6dc" transform="rotate(${i*45})"/>`)}<circle r="3" fill="#edaa39"/></g>
</defs>
<path fill="url(#sky)" d="M0 0H1440V540H0z"/>
<circle fill="url(#halo)" cx="996" cy="190" r="290"/><circle fill="#fffde1" cx="996" cy="190" r="77"/>
<g fill="#fff7db" opacity=".68"><path d="M548 134q64-12 102-10 50-40 108-5 42-2 122 18zM1103 103q43-11 92-13 31-18 66-9 47-53 133-8l50-5v35zM818 186l180-8-72 7 44 5zM1085 145q98-16 205 1z"/></g>
<g fill="none" stroke="#37625c" stroke-linecap="round" stroke-width="2.4">${[[819,139,1],[864,95,.72],[772,120,.56],[1103,71,.67],[1135,56,.43]].map(([x,y,s])=>`<path transform="translate(${x} ${y}) scale(${s}) rotate(-12)" d="M-16-5Q-6-6 0 2Q5-7 15-9"/>`).join('')}</g>
${hill("M0 250L565 196 719 241Q761 236 798 215L842 198 896 220 978 257 1022 245 1060 228 1093 223 1170 179 1210 187 1312 134 1370 166 1440 150","#dfc9a2")}
${hill("M0 164L558 162 662 185 740 220 790 226Q860 225 966 284L1112 258 1236 213 1297 220 1440 154","#a3bfa9")}
${hill("M0 238L586 231 Q714 227 816 266L913 287 1075 282 1170 244Q1251 243 1303 205L1440 177","#6ea097")}
<path d="M0 284H1440V540H0Z" fill="url(#lake)"/>
${many(175,()=>{let y=random()*179;return `<ellipse fill="#fff4c8" opacity="${random()*.75}" rx="${2+random()*28}" ry="${.4+random()*1.3}" cx="${996+(random()-.5)*(70+y)}" cy="${285+y}"/>`})}
${many(100,()=>`<ellipse fill="#f6f5d4" rx="${25*random()}" ry=".7" opacity=".52" cx="${710+random()*620}" cy="${284+random()*154}"/>`)}
<path fill="#477f76" d="M1045 301Q1221 266 1440 187V319L1226 302Z"/>
${pines(1078,a=>300-75*a-25*a*a,375,46,'#477f76',126)}
<path fill="#487c71" d="M447 210Q706 236 900 306L751 319 661 342H447Z"/>
${pines(490,a=>224+80*a,390,57,'#487c71',135)}
<path fill="#2e665d" d="M1074 343Q1297 323 1440 246V378Z"/>
${pines(1190,a=>339-a*61,252,93,'#2e665d',86)}
${pines(1330,a=>375-a*25,126,201,'#1b514b',20)}
${hill("M0 444Q622 481 885 485Q1141 423 1440 334","#66916f")}
${hill("M0 485Q765 516 1009 459Q1213 417 1440 363","#376e56")}
<g transform="translate(1097 394) scale(1.05)">
<!-- Two companions at the water's edge -->
<path d="M-120 59Q-156 13-111 20L-36 40 41 22 100 33 91 90H-104" fill="#193e40"/>
<path d="M23-87L20-52 69-49 55-90" fill="#c47d55"/>
<path d="M22-75Q-6-110 23-130Q50-144 67-123Q83-106 60-72L47-65 31-74Z" fill="#203b39"/>
<path d="M11-94Q-1-117 13-123L7-122Q29-152 57-131L54-137Q77-127 75-106Q77-119 83-117L69-99" fill="#203b39"/>
<path d="M15-70L56-74 65-63Q107-58 107-30L128 54 105 74 91 34 90 71 0 76-22-19Q-22-50 15-58Z" fill="url(#coat)"/>
<path d="M88-32L90 29 75 57 91 33 110 70M61-57L31-53 11-61 32-58" fill="#214d4b"/>
<path d="M-56-72L-55-53-82-41-44-12-13-49-26-57-27-80" fill="#d99363"/>
<path d="M-69-50Q-45-39-20-55L4-45Q21-41 22-10L19 6 6 8 9 63Q-36 78-94 60L-84-2-110-6Q-102-35-85-43Z" fill="url(#shirt)"/>
<path d="M-106-5L-86-1-103 48-122 68Q-137 82-144 80L-148 76-138 68-118 37Z" fill="#cc8054"/>
<path d="M-110 10q5-2 6 6t10 4l-6 19q-10-5-14-1l-6 2zM-129 54q9 0 7 12l-10 7-8-4z" fill="#ffe4c7"/>
<path d="M-74-83Q-79-120-39-121Q-8-119-11-85Q-14-53 1-29Q10-14 18-20Q14-9 4-12Q-4-6-18-16L-12-11Q-68-6-79-34L-91-30Q-69-45-74-83" fill="#293c37"/>
<path d="M-70-92Q-79-53-48-18M-58-107Q-90-28-111-45M-61-101Q-83-39-25-17" stroke="#946548" stroke-width="2" fill="none"/>
<path d="M-77 9L-80 50-46 58-74 46M-64 19Q-30 44-9 34Q-27 51-64 19" fill="#dcab78"/>
</g>
${hill("M0 530Q721 501 878 485Q1175 489 1440 389","#194e42")}
${many(520,i=>{let x=580+random()*900,y=546-135*Math.pow((x-580)/900,2)+random()*110,h=13+random()*89,u=random()*67-34,c=['#366a4e','#255642','#527a49','#a3ab5f','#d2bd61','#173f38'][i%6];return `<path transform="translate(${x} ${y})" d="M0 0Q${u/4} ${-h*.7} ${u} ${-h}Q${u/3+6} ${-h*.6} 5 0" fill="${c}"/>`+(i%6?'':`<use href="#daisy" transform="translate(${x+u} ${y-h}) scale(${.25+random()*.78})"/>`)})}
<path fill="url(#air)" d="M0 0H1440V540H0Z"/><rect width="1440" height="540" filter="url(#paper)" opacity=".125" style="mix-blend-mode:multiply"/>
</svg>`
}

import React from 'react';

const steps = n => Array.from({length: n}, (_, i) => i);
const clamp = t => Math.min(1, Math.max(0, t));
const ease = t => 1 - (1 - clamp(t)) ** 3;
// Yaklaşık genişlik üst sınırı dar harfli başlıkları gereksiz yere küçültmez.
function size(text, width, max) {
  const em = [...text].reduce((n, c) => n + (/[ıiİIl .]/.test(c) ? .38 : /[a-zçğöşü]/.test(c) ? .69 : 1.04), 0);
  return Math.min(max, width / em);
}
const path = 'M72 250 Q320 -74 568 250';

function Chapter({title, kicker, palette: [bg, ink, sun], t}) {
  const reveal = ease(t * 1.45);
  const y = 249 - 96 * ease(t);
  return <>
    <defs>
      <clipPath id="sky"><rect width="640" height="244"/></clipPath>
      <linearGradient id="light" x2="0" y2="1">
        <stop stopColor={ink}/><stop offset="1" stopColor={sun}/>
      </linearGradient>
    </defs>
    <g clipPath="url(#sky)">
      {steps(6).map(i => <circle key={i} cx="482" cy={y} r={92 + 17*i + t*12}
        fill="none" stroke={sun} opacity={.48 - i*.072}/>)}
      <circle cx="482" cy={y} r="85" fill="url(#light)"/>
      {steps(9).map(i => <rect key={i} x="387" y={y + 12 + i*9} width="190" height={1 + i*.7} fill={bg}/>)}
    </g>
    <g fill={ink}>
      <rect x="42" y="68" width={38 + 40*reveal} height="4" fill={sun}/>
      <text x="42" y="107" letterSpacing="1.5" fontWeight="bold" fontSize={size(kicker, 232, 14)}>{kicker}</text>
      <text x="38" y={201 + 18*(1-reveal)} fontWeight="bold" fontSize={size(title, 333, 72)}
        letterSpacing="-1" opacity={.35 + .65*reveal}>{title}</text>
    </g>
    <path d="M42 245H598" stroke={ink} strokeWidth="1.5"/>
    {steps(7).map(i => {
      const w = (92 - 10*i) * (.25 + .75*reveal);
      const x = 482 + 10*Math.sin(i*4 + t*7);
      return <path key={i} d={`M${x-w} ${254+i*9}h${2*w}`} stroke={sun} strokeWidth={4-i*.42}/>;
    })}
    {steps(21).map(i => <path key={i} d={`M${42+13*i} 245v${i%5 ? 6 : 15}`} stroke={ink} opacity=".65"/>)}
  </>;
}

function Diagram({title, labels, palette: [bg, ink, sun], t}) {
  const u = t*t*(3-2*t);
  const x = 72 + 496*u, y = 250 - 648*u*(1-u);
  return <>
    <text x="40" y="48" fill={ink} fontWeight="bold" fontSize={size(title, 550, 27)}>{title}</text>
    <path d={path} stroke={ink} opacity=".35" strokeWidth="2" strokeDasharray="3 7" fill="none"/>
    <path d="M40 250H600" stroke={ink} opacity=".7"/>
    {steps(41).map(i => <path key={i} d={`M${72+12.4*i} 250v${i%5 ? 5 : 11}`} stroke={ink} opacity=".5"/>)}
    <path d={path} pathLength="1" stroke={sun} strokeWidth="4" strokeDasharray="1"
      strokeDashoffset={1-u} fill="none"/>
    {labels.map((label, i) => {
      const p = ease((t - .39*i)*5);
      return <g key={i} transform={`translate(${72+i*248} ${i===1 ? 88 : 250})`}>
        {i===1 && <path d="M0 0V162" stroke={ink} opacity={.55*p} strokeDasharray="3 5"/>}
        <circle r={6*p} fill={bg} stroke={sun} strokeWidth="3" opacity={p}/>
        <text y={(i===1 ? 162 : 0)+47+8*(1-p)} textAnchor="middle" fill={ink} opacity={p}
          fontSize={Math.min(...labels.map(l => size(l, 132, 19)))} fontWeight="bold">{label}</text>
      </g>;
    })}
    <g transform={`translate(${x} ${y})`}>
      <circle r="23" fill={sun} opacity=".15"/><circle r="13" fill={sun}/>
      <circle r="7" fill={ink}/>
    </g>
  </>;
}

export function Graphic({content, frame}) {
  const {type, startFrame, endFrame, palette} = content;
  const t = clamp((frame - startFrame) / (endFrame - startFrame));
  const Drawing = type === 'chapter' ? Chapter : Diagram;
  return <svg viewBox="0 0 640 360" width="100%" height="100%" fontFamily="Arial, sans-serif">
    <rect width="640" height="360" fill={palette[0]}/>
    <Drawing {...content} t={t}/>
  </svg>;
}

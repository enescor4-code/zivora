import React from 'react';
import {Composition, registerRoot, useCurrentFrame} from 'remotion';

const range = n => Array.from({length: n}, (_, i) => i);
function ridge(i, t) {
  const y = 189 + i*42;
  const shift = t * (12 + i*i*11);
  const points = range(100).map(j => {
    const height = Math.sin(j*.19+i*7)*24 + Math.cos(j*.37-i*6)*13 + Math.sin(j*3.7)*4;
    return [j*8-shift, y + height];
  });
  return 'M-200 400L' + points.join(' ') + 'V400Z';
}

function Summit() {
  const t = useCurrentFrame() / 71;
  return <svg viewBox="0 0 480 360" width="100%" height="100%">
    <defs>
      <linearGradient id="dawn" x2="0" y2="1">
        <stop stopColor="#233f5b"/><stop offset=".32" stopColor="#cd7170"/>
        <stop offset=".59" stopColor="#ffb054"/><stop offset="1" stopColor="#ffdda3"/>
      </linearGradient>
      <radialGradient id="glow">
        <stop stopColor="#fff2ab"/><stop offset="1" stopColor="#ffa038" stopOpacity="0"/>
      </radialGradient>
      <path id="pine" d="M0 0L-5 17 -3 16 -9 31 -5 29 -13 45 -2 43 -2 53H2V43L13 45 5 29 9 31 3 16 5 17Z"/>
    </defs>
    <rect width="480" height="360" fill="url(#dawn)"/>
    <g transform={`translate(${294-22*t} ${196-81*t})`}>
      <circle r="143" fill="url(#glow)"/><circle r="47" fill="#fff4c5"/>
    </g>
    {range(10).map(i => <ellipse key={i} fill="#ffe6a8" opacity=".35" cy={85+i*9}
      cx={(i*137)%490 + 35*t} rx={16+i*4} ry={i%3 + .5}/>)}
    {['#ad5354','#733751','#362d47','#102636'].map((color, i) =>
      <path key={i} d={ridge(i,t)} fill={color}/>)}
    <g fill="#102636">
      {range(68).map(i => <use key={i} href="#pine"
        transform={`translate(${10*i-170*t} ${280+18*Math.sin(i*.31)}) scale(${.7+.5*Math.sin(i*9)})`}/>)}
      <path d="M0 309Q90 286 224 326T480 296V360H0Z"/>
    </g>
    {range(3).map(i => <path key={i} transform={`translate(${58+t*142-i*22} ${109+13*i-31*t})`}
      d={`M-11 ${-4+4*Math.sin(t*16+i)}Q-6 -5 0 0Q6 -5 11 ${-4+4*Math.sin(t*16+i)}`}
      fill="none" stroke="#28253a" strokeWidth="2" strokeLinecap="round"/>)}
  </svg>;
}

registerRoot(() => <Composition id="Summit" component={Summit}
  width={480} height={360} durationInFrames={72} fps={24}/>);

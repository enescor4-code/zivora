import React from 'react';
import {AbsoluteFill, Composition, Img, staticFile, registerRoot, useCurrentFrame} from 'remotion';
import {Graphic} from './graphics.jsx';
import plan from './scenes.json';

const palettes = [
  ['#ffb776', '#fff0b2', '#d95c44', '#772c46', '#351d39', 'Şafak'],
  ['#7bdcd4', '#fff6cb', '#239a99', '#146373', '#092d47', 'Gündüz'],
  ['#7866ac', '#ffdc98', '#594480', '#352f63', '#171b3c', 'Alacakaranlık'],
];

function Landscape({zoom, content}) {
  const frame = useCurrentFrame();
  const {id, first, last} = plan.scenes.find(s => frame >= s.first && frame <= s.last);
  if (content?.type === 'clip') {
    return <AbsoluteFill style={{backgroundColor: 'black'}}>
      <Img src={staticFile((frame - first) + '.png')} style={{width: '100%', height: '100%', objectFit: content.fit}}/>
    </AbsoluteFill>;
  }
  if (content) return <Graphic content={content} frame={frame - first}/>;
  const t = (frame - first) / (last - first);
  const [sky, sun, far, near, ink, title] = palettes[id - 1];
  const scale = 1 + (zoom - 1) * (0.25 + 0.75 * t);
  return (
    <AbsoluteFill style={{backgroundColor: sky}}>
      <svg viewBox="0 0 640 360" style={{width: '100%'}}>
        <g transform={`translate(320 180) scale(${scale}) translate(-320 -180)`}>
          <circle cx={448 - 34 * t} cy={137 + 54 * (id - 2) * t} r="54" fill={sun}/>
          <path d="M0 190L90 134 207 182 302 98 460 197 570 145 640 167V360H0Z" fill={far}/>
          <path d="M0 164Q156 269 267 221T640 186V360H0Z" fill={near}/>
          <path d="M0 289Q125 208 334 265T640 218V360H0Z" fill={ink}/>
          {[0, 1, 2].map(i => (
            <path key={i} transform={`translate(${320 + 84*t + i*29} ${71 + i*9})`}
              d="M-10 -4 Q-4 -5 0 0 Q4 -5 10 -4" fill="none" stroke={ink} strokeWidth="2"/>
          ))}
        </g>
        <g fontFamily="Arial, sans-serif" fill={ink}>
          <text x="36" y="41" fontSize="13" letterSpacing="3">GÜN IŞIĞI / 0{id}</text>
          <text x="33" y="97" fontWeight="bold" fontSize="46">{title}</text>
        </g>
        <rect x="36" y="330" width="568" height="3" fill="white" opacity=".25"/>
        <rect x="36" y="330" width={568 * (frame + 1) / (plan.scenes.at(-1).last + 1)} height="3" fill={sun}/>
      </svg>
    </AbsoluteFill>
  );
}

registerRoot(() => (
  <Composition id="Daylight" component={Landscape} defaultProps={{zoom: 1}}
    width={plan.width} height={plan.height} fps={plan.fps} durationInFrames={plan.scenes.at(-1).last + 1}/>
));

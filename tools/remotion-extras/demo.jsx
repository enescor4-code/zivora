import React from 'react';
import {AbsoluteFill, Composition, interpolate, registerRoot, useCurrentFrame} from 'remotion';
import {TransitionSeries, linearTiming} from '@remotion/transitions';
import {wipe} from '@remotion/transitions/wipe';
import {Star} from '@remotion/shapes';
import {evolvePath, getLength, getPointAtLength} from '@remotion/paths';
import {noise2D} from '@remotion/noise';
import {Trail} from '@remotion/motion-blur';
import {Orbit, Telescope} from 'lucide-react';

const path = 'M 56 267 C 188 287 202 145 328 203 S 471 260 577 102';
const length = getLength(path);
const scene = 42;
const overlap = 12;
const progress = (frame) => interpolate(frame, [1, 30], [0, 1], {
  extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
});

function Beacon() {
  const p = getPointAtLength(path, length * progress(useCurrentFrame()));
  return <div style={{position: 'absolute', left: p.x - 15, top: p.y - 15}}>
    <Star points={4} innerRadius={6} outerRadius={15} fill="#ffce76"/>
  </div>;
}

function Sky({arrival}) {
  const frame = useCurrentFrame();
  const Icon = arrival ? Telescope : Orbit;
  const ink = arrival ? '#122643' : '#f5f3e9';
  const accent = arrival ? '#994020' : '#79e6d3';
  return <AbsoluteFill style={{background: arrival ? '#ffdfad' : '#10223d',
    color: ink, fontFamily: 'Arial, sans-serif'}}>
    <svg width="640" height="360" style={{position:'absolute'}}>
      {Array.from({length: 72}, (_, i) => <circle key={i} cx={(i * 163) % 640}
        cy={(i * 113) % 360} r={1 + (i % 3) / 3} fill={ink}
        opacity={0.24 + noise2D('gozlem', i, frame / 36) * 0.19}/>)}
      <path d={path} fill="none" stroke={ink} strokeOpacity=".25" strokeDasharray="4 7"/>
      <path d={path} fill="none" stroke={accent} strokeWidth="3" strokeLinecap="round"
        {...evolvePath(arrival ? 1 : progress(frame), path)}/>
    </svg>
    <div style={{position:'absolute', left:48, top:43, display:'flex',
      gap:12, alignItems:'center', color:accent, fontSize:15, fontWeight:700, letterSpacing:3}}>
      <Icon size={24}/> GÖKYÜZÜ GÜNLÜĞÜ
    </div>
    <div style={{position:'absolute', left:46, top:80, fontSize:48, letterSpacing:-2,
      opacity: interpolate(frame, arrival ? [10,16] : [24,30], arrival ? [0,1] : [1,0], {
        extrapolateLeft:'clamp', extrapolateRight:'clamp',
      }), fontWeight:700, transform:'translateY(' + (1-progress(frame+16))*22 + 'px)'}}>
      {arrival ? 'Gözlem noktası' : 'Yıldız rotası'}
    </div>
    {arrival ? <div style={{position:'absolute', left:549, top:74,
      transform:'rotate(' + frame * 1.7 + 'deg)'}}>
      <Star points={8} outerRadius={28} innerRadius={13} fill={accent}/>
    </div> : <Trail layers={4} lagInFrames={1} trailOpacity={0.32}><Beacon/></Trail>}
    <div style={{position:'absolute', left:48, bottom:28, right:48, display:'flex',
      justifyContent:'space-between', fontSize:14, letterSpacing:1}}>
      <span>Video Skill Creator</span><b>{arrival ? '02' : '01'} / 02</b>
    </div>
  </AbsoluteFill>;
}

const Route = () => <TransitionSeries>
  <TransitionSeries.Sequence durationInFrames={scene}><Sky arrival={false}/></TransitionSeries.Sequence>
  <TransitionSeries.Transition presentation={wipe({direction:'from-bottom-left'})}
    timing={linearTiming({durationInFrames:overlap})}/>
  <TransitionSeries.Sequence durationInFrames={scene}><Sky arrival/></TransitionSeries.Sequence>
</TransitionSeries>;
registerRoot(() => <Composition id="StarRoute" component={Route} width={640} height={360}
  fps={24} durationInFrames={2 * scene - overlap}/>);

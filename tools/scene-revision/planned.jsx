import React from 'react';
import {AbsoluteFill, Composition, Img, registerRoot, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';

function Orbit({profile, scene, cues, index, fit}) {
  const frame = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const t = (frame - scene.first) / Math.max(1, scene.last - scene.first);
  const {palette: {background, accent, text}, safeMargins, font, zoom} = profile;
  const scale = zoom.min + (scene.zoom - zoom.min) * t;
  const time = frame * 1000 / fps;
  const caption = cues.find(c => c.startMs <= time && time < c.endMs)?.text;
  const portrait = height > width;
  const x = width * (portrait ? 0.5 : 0.69);
  const y = height * (portrait ? 0.43 : 0.39);
  const phase = (index * 2.4 + t * 0.9);
  const number = String(index + 1).padStart(2, '0');
  const maxWidth = width * (1 - 2 * safeMargins.x);
  const rows = caption?.split('\n') ?? [];
  const size = Math.min(portrait ? 21 : 24, ...rows.map(row => maxWidth * 1.55 / Math.max(1, row.length)));
  return (
    <AbsoluteFill style={{background, color: text, fontFamily: '"' + font + '", Arial, sans-serif'}}>
      {fit ? <Img src={staticFile((frame - scene.first) + '.png')}
        style={{width: '100%', height: '100%', objectFit: fit}}/> : <svg width={width} height={height}>
        <g transform={`translate(${x} ${y}) scale(${scale})`}>
          {[52, 82, 110].map(r => <circle key={r} r={r} fill="none" stroke={accent} opacity=".32"/>)}
          <circle r="26" fill={accent}/>
          {[52, 82, 110].map((r, i) => (
            <circle key={r} r={i === index % 3 ? 10 : 4} fill={text}
              cx={r * Math.cos(phase + i * 2)} cy={r * Math.sin(phase + i * 2)}/>
          ))}
        </g>
        <text x="32" y="48" fill={accent} fontSize="14" letterSpacing="4">YÖRÜNGE</text>
        <text x="29" y={portrait ? 114 : 155} fill={text} fontWeight="bold" fontSize={portrait ? 56 : 84}>{number}</text>
      </svg>}
      {caption && <div style={{position: 'absolute', left: width * safeMargins.x, width: maxWidth,
        bottom: height * safeMargins.y, maxHeight: height * (1 - 2 * safeMargins.y), overflow: 'hidden',
        whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.25, fontSize: size,
        fontWeight: 600, textAlign: 'center', textShadow: '0 1px 5px ' + background}}>{caption}</div>}
    </AbsoluteFill>
  );
}

registerRoot(() => (
  <Composition id="Orbit" component={Orbit} calculateMetadata={({props}) => ({
    width: props.width, height: props.height, fps: props.fps, durationInFrames: props.frames,
  })}/>
));

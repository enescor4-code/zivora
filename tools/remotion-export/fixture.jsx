import React from 'react';
import {AbsoluteFill, Composition, registerRoot, useCurrentFrame} from 'remotion';

function Pulse() {
  const x = 16 + useCurrentFrame() * 12;
  return (
    <AbsoluteFill style={{backgroundColor: '#132337', justifyContent: 'center'}}>
      <div style={{marginLeft: x, width: 12, height: 12, borderRadius: 6, background: '#64f2bc'}} />
    </AbsoluteFill>
  );
}

registerRoot(() => (
  <Composition id="Pulse" component={Pulse} width={320} height={180} fps={24} durationInFrames={24} />
));

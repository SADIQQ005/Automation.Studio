import React from 'react';
import { AbsoluteFill, useCurrentFrame, interpolate, spring, useVideoConfig } from 'remotion';

export const EditorialTitle: React.FC<{ title: string; subtitle: string }> = ({ title, subtitle }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const opacity = interpolate(frame, [0, 20], [0, 1], {
    extrapolateRight: 'clamp',
  });

  const titleSpring = spring({
    frame: frame - 5,
    fps,
    config: {
      damping: 12,
    },
  });

  const y = interpolate(titleSpring, [0, 1], [20, 0]);

  return (
    <AbsoluteFill className="bg-slate-900 flex items-center justify-center text-white font-sans">
      <div style={{ opacity }} className="text-center">
        <div
          style={{ transform: `translateY(${y}px)` }}
          className="text-6xl font-black uppercase tracking-tighter mb-2"
        >
          {title}
        </div>
        <div className="h-1 w-24 bg-amber-500 mx-auto mb-4" />
        <div className="text-xl font-medium text-slate-400">
          {subtitle}
        </div>
      </div>
    </AbsoluteFill>
  );
};

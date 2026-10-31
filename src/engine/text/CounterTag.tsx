import React from 'react';
import { useCurrentFrame } from 'remotion';
import type { CanvasSettings, KeyframeTiming, TextCounterSettings } from '../../core/types';
import {
  confettiDashes,
  counterEntranceAt,
  counterTarget,
  counterValueAt,
  formatCounter,
  stippleDots,
} from '../../core/text/counter';

const STIPPLE_TILE = 240;

let measureContext: CanvasRenderingContext2D | null | undefined;

/**
 * Width of the printed number in pixels. Digits are measured as the "0" glyph
 * because the tag uses tabular figures, so every digit is the same width and
 * the number does not shimmy while it counts.
 */
function measureNumber(text: string, counter: TextCounterSettings): number {
  const fallback = text.length * counter.fontSize * 0.6 + text.length * counter.letterSpacing;
  if (typeof document === 'undefined') return fallback;
  if (measureContext === undefined) {
    measureContext = document.createElement('canvas').getContext('2d');
  }
  const ctx = measureContext;
  if (!ctx) return fallback;
  ctx.font = `${counter.fontWeight} ${counter.fontSize}px ${counter.fontFamily}`;
  const digit = ctx.measureText('0').width;
  let width = 0;
  for (const char of text) {
    width += /\d/.test(char) ? digit : ctx.measureText(char).width;
    width += counter.letterSpacing;
  }
  return Math.max(0, width - counter.letterSpacing);
}

export const CounterTag: React.FC<{
  title: string;
  counter: TextCounterSettings;
  timing: KeyframeTiming;
  canvas: CanvasSettings;
  caption?: React.ReactNode;
}> = ({ title, counter, timing, canvas, caption }) => {
  const frame = useCurrentFrame();
  const target = counterTarget(title, counter);
  const value = counterValueAt(frame, canvas.fps, timing, counter, target);
  const text = formatCounter(value, target);
  const finalText = formatCounter(target.value, target);
  const squeeze = Math.max(0.4, Math.min(1.2, counter.squeeze));
  const current = measureNumber(text, counter);
  const textWidth = (counter.fixedWidth ? Math.max(current, measureNumber(finalText, counter)) : current) * squeeze;
  const lineHeight = counter.fontSize * 1.08;
  const entrance = counterEntranceAt(frame, timing.startFrame, counter);
  const rough = Math.max(0, Math.min(1, counter.roughness));
  const id = `counter-${counter.seed}`;
  const dots = stippleDots(STIPPLE_TILE, counter.stipple, counter.seed);
  const dashes = counter.confetti ? confettiDashes(canvas.width, canvas.height, frame, canvas.fps, counter) : [];
  const roughFilter = rough > 0 ? `url(#${id}-rough)` : undefined;

  return (
    <>
      <svg
        width={canvas.width}
        height={canvas.height}
        style={{ position: 'absolute', inset: 0, overflow: 'visible' }}
        aria-hidden="true"
      >
        <defs>
          <pattern id={`${id}-stipple`} width={STIPPLE_TILE} height={STIPPLE_TILE} patternUnits="userSpaceOnUse">
            {dots.map((dot, index) => (
              <circle key={index} cx={dot.x} cy={dot.y} r={dot.r} fill={counter.stippleColor} />
            ))}
          </pattern>
          {rough > 0 ? (
            <filter id={`${id}-rough`} x="-5%" y="-10%" width="110%" height="120%">
              <feTurbulence type="fractalNoise" baseFrequency={0.85} numOctaves={2} seed={counter.seed} result="speck" />
              <feColorMatrix in="speck" type="luminanceToAlpha" result="speckAlpha" />
              <feComponentTransfer in="speckAlpha" result="holes">
                <feFuncA type="discrete" tableValues={rough > 0.66 ? '0 0 1 1' : rough > 0.33 ? '0 0 0 1' : '0 0 0 0 1'} />
              </feComponentTransfer>
              <feComposite in="SourceGraphic" in2="holes" operator="out" result="printed" />
              <feTurbulence type="fractalNoise" baseFrequency={0.05} numOctaves={2} seed={counter.seed + 3} result="warp" />
              <feDisplacementMap in="printed" in2="warp" scale={rough * 5} xChannelSelector="R" yChannelSelector="G" />
            </filter>
          ) : null}
        </defs>
        {dashes.map((dash, index) => {
          const radians = (dash.angle * Math.PI) / 180;
          const dx = (Math.cos(radians) * dash.length) / 2;
          const dy = (Math.sin(radians) * dash.length) / 2;
          return (
            <line
              key={index}
              x1={dash.x - dx}
              y1={dash.y - dy}
              x2={dash.x + dx}
              y2={dash.y + dy}
              stroke={counter.confettiColor}
              strokeWidth={counter.confettiThickness}
              strokeLinecap="round"
            />
          );
        })}
      </svg>

      <div
        style={{
          position: 'absolute',
          left: counter.x * canvas.width,
          top: counter.y * canvas.height,
          opacity: entrance.opacity,
          transform: `translate(-50%, -50%) translateY(${entrance.offsetY}px) rotate(${counter.tilt + entrance.rotate}deg) scale(${entrance.scale})`,
        }}
      >
        <div style={{ position: 'relative' }}>
          {/* The printed shadow: a solid block with dots over it, offset from the tag. */}
          <svg
            style={{
              position: 'absolute',
              left: counter.shadowOffsetX,
              top: counter.shadowOffsetY,
              width: '100%',
              height: '100%',
              overflow: 'visible',
              filter: roughFilter,
            }}
            preserveAspectRatio="none"
          >
            <rect width="100%" height="100%" fill={counter.shadowColor} />
            {counter.stipple > 0 ? <rect width="100%" height="100%" fill={`url(#${id}-stipple)`} /> : null}
          </svg>
          <div
            style={{
              position: 'relative',
              background: counter.tagColor,
              padding: `${counter.paddingY}px ${counter.paddingX}px`,
              filter: roughFilter,
            }}
          >
            <div
              style={{
                width: textWidth,
                height: lineHeight,
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <span
                style={{
                  display: 'inline-block',
                  whiteSpace: 'nowrap',
                  fontFamily: counter.fontFamily,
                  fontWeight: counter.fontWeight,
                  fontSize: counter.fontSize,
                  lineHeight: `${lineHeight}px`,
                  letterSpacing: `${counter.letterSpacing}px`,
                  marginRight: `-${counter.letterSpacing}px`,
                  color: counter.textColor,
                  fontVariantNumeric: 'tabular-nums',
                  transform: `scaleX(${squeeze})`,
                  transformOrigin: 'center',
                }}
              >
                {text}
              </span>
            </div>
          </div>
        </div>
        {caption ? (
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: `calc(100% + ${Math.max(0, counter.shadowOffsetY) + 36}px)`,
              transform: 'translateX(-50%)',
              width: Math.min(canvas.width * 0.8, 1500),
              textAlign: 'center',
            }}
          >
            {caption}
          </div>
        ) : null}
      </div>
    </>
  );
};

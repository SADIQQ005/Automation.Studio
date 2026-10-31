import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import type { TextCardProject, TextCardTexture } from '../../core/types';
import { parseTextCard } from '../../core/schema';
import { validateTextCard } from '../../core/text/validate';
import { staggeredProgress, tailFade, typewriterCharCount } from '../../core/text/presets';
import { sectionsForForm } from '../../core/text/form';
import {
  sectionColorFor,
  sectionMarginBottom,
  sectionSizeFor,
  sectionTrackingFor,
  sectionWeightFor,
} from '../../core/text/style';
import { flagChars, groupCharTokens, lineSegments, lineWords, segmentText } from '../../core/text/tokenize';
import type { CharToken, TextSegment } from '../../core/text/tokenize';
import { isDarkColor } from '../../core/utils';
import { withAdaptiveTheme } from '../../core/colors';
import { movingTextureEnabled } from '../../core/background';
import { highlightWashFill, highlightWashGradient } from '../../core/highlight';
import { BackgroundLayer } from '../background/BackgroundLayer';
import { CounterTag } from './CounterTag';
import { defaultTextCounter } from '../../core/text/counter';
import { clamp, lerp, progressAt } from '../animation';

type PartKind = 'title' | 'subtitle' | 'body' | 'footnote';

interface TextPart {
  kind: PartKind;
  text: string;
}

interface AnimLine {
  key: string;
  text: string;
  segments: TextSegment[];
  kind: PartKind;
  isFirst: boolean;
  isLast: boolean;
}

interface TextureSpec {
  texture: Exclude<TextCardTexture, 'none'>;
  strength: number;
}

const textureFilterId = (texture: TextureSpec['texture'], strength: number): string =>
  `textfx-${texture}-${Math.round(strength)}`;

const grainTable = (strength: number): string => {
  const ones = 1 + Math.round((Math.max(0, Math.min(100, strength)) / 100) * 3);
  return [...Array(5 - ones).fill(0), ...Array(ones).fill(1)].join(' ');
};

const TextCardView: React.FC<{ project: TextCardProject }> = ({ project }) => {
  const frame = useCurrentFrame();
  const { canvas, theme, content, layout, animation } = project;
  const colors = theme.colors;
  const sceneBackground = project.background.color ?? layout.background;
  const phrases = content.emphasizedPhrases;
  const preset = animation.preset;
  const showMoving = movingTextureEnabled(project.background, false);

  const p = progressAt(frame, {
    startFrame: animation.startFrame,
    durationInFrames: animation.durationInFrames,
    easing: animation.easing,
  });

  const base = layout.fontSize;
  const activeSections = sectionsForForm(layout.cardForm);

  const allParts: TextPart[] = [
    { kind: 'title', text: content.title },
    { kind: 'subtitle', text: content.subtitle },
    { kind: 'body', text: content.body },
    { kind: 'footnote', text: content.footnote },
  ];
  const parts = allParts.filter(
    (part) => part.text.trim().length > 0 && activeSections.includes(part.kind),
  );

  const titlePart = parts.find((part) => part.kind === 'title');
  const subtitlePart = parts.find((part) => part.kind === 'subtitle');
  const bodyPart = parts.find((part) => part.kind === 'body');
  const footnotePart = parts.find((part) => part.kind === 'footnote');

  const animLines: AnimLine[] = parts.flatMap((part) => {
    const rawLines = part.text.split('\n');
    const segmentsList = lineSegments(part.text, phrases);
    return rawLines.map((text, index) => ({
      key: `${part.kind}-${index}`,
      text,
      segments: segmentsList[index] ?? [],
      kind: part.kind,
      isFirst: index === 0,
      isLast: index === rawLines.length - 1,
    }));
  });

  const wordTotal = animLines.reduce(
    (sum, line) => sum + (lineWords(line.text, phrases)[0]?.length ?? 0),
    0,
  );

  const textureFilters = new Map<string, TextureSpec>();
  for (const part of parts) {
    const override = layout.sections?.[part.kind];
    const texture = override?.texture;
    if (texture && texture !== 'none') {
      const strength = override.textureStrength ?? 50;
      const id = textureFilterId(texture, strength);
      if (!textureFilters.has(id)) textureFilters.set(id, { texture, strength });
    }
  }

  const lineStyle = (kind: PartKind, isFirst: boolean, isLast: boolean): React.CSSProperties => {
    const override = layout.sections?.[kind];
    const texture = override?.texture;
    const strength = override?.textureStrength ?? 50;
    return {
      fontSize: sectionSizeFor(kind, base, override),
      fontWeight: sectionWeightFor(kind, layout.fontWeight, override),
      fontStyle: override?.italic ? 'italic' : undefined,
      color: sectionColorFor(kind, override, colors),
      letterSpacing: `${sectionTrackingFor(layout, override)}px`,
      textTransform: override?.textTransform,
      fontFamily: override?.fontFamily,
      filter: texture && texture !== 'none' ? `url(#${textureFilterId(texture, strength)})` : undefined,
      marginTop: isFirst && kind === 'footnote' ? 24 : 0,
      marginBottom: sectionMarginBottom(kind, isLast),
    };
  };

  const segmentStyle = (emphasized: boolean): React.CSSProperties =>
    emphasized
      ? {
          color: layout.accentColor,
          fontWeight: Math.min(900, layout.fontWeight + 300),
          // The wash sits on the inline box, so it is painted behind the
          // glyphs rather than over them.
          backgroundColor: highlightWashFill(layout.accentColor, layout.highlightOpacity),
          boxDecorationBreak: 'clone',
          WebkitBoxDecorationBreak: 'clone',
          borderRadius: '0.16em',
        }
      : {};

  const renderSegments = (segments: TextSegment[], prefix: string): React.ReactNode =>
    segments.map((segment, index) => (
      <span key={`${prefix}-${index}`} style={segmentStyle(segment.emphasized)}>
        {segment.text}
      </span>
    ));

  const renderChars = (chars: CharToken[], prefix: string): React.ReactNode =>
    groupCharTokens(chars).map((token, index) => (
      <span key={`${prefix}-${index}`} style={segmentStyle(token.emphasized)}>
        {token.char}
      </span>
    ));

  const staticNode = (part: TextPart): React.ReactNode => (
    <div
      key={part.kind}
      style={{ ...lineStyle(part.kind, true, true), whiteSpace: 'pre-wrap' }}
    >
      {renderSegments(segmentText(part.text, phrases), part.kind)}
    </div>
  );

  const blockStyle: React.CSSProperties = {
    position: 'absolute',
    left: layout.offsetX,
    top: layout.offsetY,
    width: layout.maxWidth,
    textAlign: layout.textAlign,
    fontFamily: layout.fontFamily,
    fontSize: base,
    fontWeight: layout.fontWeight,
    lineHeight: layout.lineHeight,
    letterSpacing: `${layout.letterSpacing}px`,
    boxSizing: 'border-box',
  };

  const perSection = (animation.scope ?? 'block') === 'per-section';
  const isCounter = preset === 'counter-tag';

  const containerStyle: React.CSSProperties = perSection
    ? blockStyle
    : preset === 'fade-in'
      ? { ...blockStyle, opacity: p }
      : preset === 'slide-in'
        ? { ...blockStyle, opacity: p, transform: `translateY(${lerp(44, 0, p)}px)` }
        : preset === 'mask-reveal'
          ? { ...blockStyle, clipPath: `inset(0% 0% ${(1 - p) * 100}% 0%)` }
          : preset === 'highlight-bar'
            ? { ...blockStyle, opacity: clamp(p / 0.3, 0, 1) }
            : blockStyle;

  const rulesOpacity =
    preset === 'line-by-line'
      ? staggeredProgress(p, 0, animLines.length)
      : preset === 'word-by-word'
        ? staggeredProgress(p, 0, wordTotal)
        : preset === 'typewriter'
          ? tailFade(p, 0.85)
          : 1;

  const ruleMargin: React.CSSProperties =
    layout.textAlign === 'center'
      ? { marginLeft: 'auto', marginRight: 'auto' }
      : layout.textAlign === 'right'
        ? { marginLeft: 'auto' }
        : {};

  const rulesNode = layout.showRules ? (
    <div style={{ opacity: rulesOpacity }}>
      {layout.ruleStyle === 'double-line' ? (
        <div style={{ marginBottom: 16, ...ruleMargin }}>
          <div style={{ height: 4, background: colors.ink }} />
          <div style={{ height: 4, background: colors.ink, marginTop: 12 }} />
        </div>
      ) : (
        <React.Fragment>
          <div
            style={{
              width: 96,
              height: 3,
              background: layout.accentColor,
              marginBottom: 14,
              ...ruleMargin,
            }}
          />
          {titlePart && layout.ruleStyle === 'accent-and-line' ? (
            <div style={{ height: 1, background: colors.border, marginBottom: 18 }} />
          ) : null}
        </React.Fragment>
      )}
    </div>
  ) : null;

  const lineByLineNodes = animLines.map((line, index) => {
    const local = staggeredProgress(p, index, animLines.length);
    return (
      <div
        key={line.key}
        style={{
          ...lineStyle(line.kind, line.isFirst, line.isLast),
          opacity: local,
          transform: `translateY(${lerp(10, 0, local)}px)`,
          whiteSpace: 'pre-wrap',
        }}
      >
        {line.segments.length > 0 ? renderSegments(line.segments, line.key) : '\u200B'}
      </div>
    );
  });

  let wordCursor = 0;
  const wordByWordNodes = animLines.map((line) => {
    const words = lineWords(line.text, phrases)[0] ?? [];
    const node = (
      <div
        key={line.key}
        style={{ ...lineStyle(line.kind, line.isFirst, line.isLast), whiteSpace: 'pre-wrap' }}
      >
        {words.length === 0
          ? '\u200B'
          : words.map((token, index) => {
              const local = staggeredProgress(p, wordCursor + index, wordTotal);
              return (
                <React.Fragment key={`${line.key}-w${index}`}>
                  <span
                    style={{
                      display: 'inline-block',
                      opacity: local,
                      transform: `translateY(${lerp(6, 0, local)}px)`,
                      ...segmentStyle(token.emphasized),
                    }}
                  >
                    {token.text}
                  </span>{' '}
                </React.Fragment>
              );
            })}
      </div>
    );
    wordCursor += words.length;
    return node;
  });

  const typedTitle = titlePart ? flagChars(titlePart.text, phrases) : [];
  const typedBody = bodyPart ? flagChars(bodyPart.text, phrases) : [];
  const typedTotal = typedTitle.length + typedBody.length;
  let remainingChars = typewriterCharCount(typedTotal, p);
  const visibleTitle = typedTitle.slice(0, Math.max(0, Math.min(typedTitle.length, remainingChars)));
  remainingChars -= visibleTitle.length;
  const visibleBody = typedBody.slice(0, Math.max(0, Math.min(typedBody.length, remainingChars)));
  const lateOpacity = tailFade(p);

  const typewriterNodes = (
    <React.Fragment>
      {titlePart ? (
        <div style={{ ...lineStyle('title', true, true), whiteSpace: 'pre-wrap' }}>
          {renderChars(visibleTitle, 'title')}
        </div>
      ) : null}
      {subtitlePart ? (
        <div
          style={{
            ...lineStyle('subtitle', true, true),
            whiteSpace: 'pre-wrap',
            opacity: lateOpacity,
          }}
        >
          {renderSegments(segmentText(subtitlePart.text, phrases), 'subtitle')}
        </div>
      ) : null}
      {bodyPart ? (
        <div style={{ ...lineStyle('body', true, true), whiteSpace: 'pre-wrap' }}>
          {renderChars(visibleBody, 'body')}
        </div>
      ) : null}
      {footnotePart ? (
        <div
          style={{
            ...lineStyle('footnote', true, true),
            whiteSpace: 'pre-wrap',
            opacity: lateOpacity,
          }}
        >
          {renderSegments(segmentText(footnotePart.text, phrases), 'footnote')}
        </div>
      ) : null}
    </React.Fragment>
  );

  const specialTitle =
    titlePart && preset === 'highlight-bar' ? (
      <div
        key="title"
        style={{
          ...lineStyle('title', true, true),
          position: 'relative',
          display: 'inline-block',
          maxWidth: '100%',
          whiteSpace: 'pre-wrap',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: '10%',
            bottom: '6%',
            background: highlightWashGradient(layout.accentColor, layout.highlightOpacity),
            transform: `scaleX(${clamp((p - 0.15) / 0.5, 0, 1)})`,
            transformOrigin: 'left center',
          }}
        />
        <span style={{ position: 'relative' }}>
          {renderSegments(segmentText(titlePart.text, phrases), 'title')}
        </span>
      </div>
    ) : null;

  const sectionAnim = (kind: PartKind) =>
    animation.sections?.[kind] ?? {
      enabled: true,
      preset: animation.preset,
      startFrame: animation.startFrame,
      durationInFrames: animation.durationInFrames,
      easing: animation.easing,
    };

  const sectionWrapperStyle = (kind: PartKind): React.CSSProperties => {
    const section = sectionAnim(kind);
    if (section.enabled === false) return {};
    const localP = progressAt(frame, {
      startFrame: section.startFrame,
      durationInFrames: section.durationInFrames,
      easing: section.easing,
    });
    switch (section.preset) {
      case 'slide-in':
        return { opacity: localP, transform: `translateY(${lerp(30, 0, localP)}px)` };
      case 'mask-reveal':
        return { clipPath: `inset(0% 0% ${(1 - localP) * 100}% 0%)` };
      case 'fade-in':
      default:
        return { opacity: localP };
    }
  };

  const perSectionNodes = parts.map((part) => (
    <div
      key={`section-${part.kind}`}
      style={{
        ...lineStyle(part.kind, true, true),
        whiteSpace: 'pre-wrap',
        ...sectionWrapperStyle(part.kind),
      }}
    >
      {renderSegments(segmentText(part.text, phrases), part.kind)}
    </div>
  ));

  const renderBody = (): React.ReactNode => {
    if (perSection) return <React.Fragment>{perSectionNodes}</React.Fragment>;
    if (preset === 'line-by-line') return lineByLineNodes;
    if (preset === 'word-by-word') return wordByWordNodes;
    if (preset === 'typewriter') return typewriterNodes;
    if (preset === 'highlight-bar') {
      return (
        <React.Fragment>
          {specialTitle}
          {parts.filter((part) => part.kind !== 'title').map(staticNode)}
        </React.Fragment>
      );
    }
    return <React.Fragment>{parts.map(staticNode)}</React.Fragment>;
  };

  const textureDefs =
    textureFilters.size > 0 ? (
      <svg
        width={0}
        height={0}
        style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' }}
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          {[...textureFilters.entries()].map(([id, spec]) => (
            <filter key={id} id={id} x="-12%" y="-12%" width="124%" height="124%">
              {spec.texture === 'grain' || spec.texture === 'stamped' ? (
                <React.Fragment>
                  <feTurbulence
                    type="fractalNoise"
                    baseFrequency={0.15 + (spec.strength / 100) * 0.2}
                    numOctaves={3}
                    seed={5}
                    result="grainNoise"
                  />
                  <feColorMatrix in="grainNoise" type="luminanceToAlpha" result="grainMask" />
                  <feComponentTransfer in="grainMask" result="grainSpeckle">
                    <feFuncA type="discrete" tableValues={grainTable(spec.strength)} />
                  </feComponentTransfer>
                  <feComposite
                    in="SourceGraphic"
                    in2="grainSpeckle"
                    operator="out"
                    result={spec.texture === 'stamped' ? 'grainText' : undefined}
                  />
                </React.Fragment>
              ) : null}
              {spec.texture === 'distressed' || spec.texture === 'stamped' ? (
                <React.Fragment>
                  <feTurbulence
                    type="fractalNoise"
                    baseFrequency={0.03 + (spec.strength / 100) * 0.04}
                    numOctaves={2}
                    seed={9}
                    result="edgeWarp"
                  />
                  <feDisplacementMap
                    in={spec.texture === 'stamped' ? 'grainText' : 'SourceGraphic'}
                    in2="edgeWarp"
                    scale={(spec.strength / 100) * 10}
                    xChannelSelector="R"
                    yChannelSelector="G"
                  />
                </React.Fragment>
              ) : null}
            </filter>
          ))}
        </defs>
      </svg>
    ) : null;

  return (
    <AbsoluteFill style={{ backgroundColor: sceneBackground }}>
      <BackgroundLayer
        settings={project.background}
        width={canvas.width}
        height={canvas.height}
        parts={showMoving ? ['moving', 'texture', 'particles'] : ['texture', 'particles']}
        tone={isDarkColor(sceneBackground) ? 'dark' : 'light'}
      />
      {textureDefs}
      {isCounter && titlePart ? (
        <CounterTag
          title={titlePart.text}
          counter={animation.counter ?? defaultTextCounter()}
          timing={{ startFrame: animation.startFrame, durationInFrames: animation.durationInFrames, easing: animation.easing }}
          canvas={canvas}
          caption={
            parts.length > 1 ? (
              <div style={{ fontFamily: layout.fontFamily, fontSize: base, lineHeight: layout.lineHeight }}>
                {parts.filter((part) => part.kind !== 'title').map(staticNode)}
              </div>
            ) : null
          }
        />
      ) : (
        <div style={containerStyle}>
          {rulesNode}
          {renderBody()}
        </div>
      )}
      <BackgroundLayer
        settings={project.background}
        width={canvas.width}
        height={canvas.height}
        parts={['vignette']}
        tone={isDarkColor(sceneBackground) ? 'dark' : 'light'}
      />
    </AbsoluteFill>
  );
};

export const TextCardScene: React.FC<{ project: TextCardProject }> = ({ project }) => {
  const parsed = parseTextCard(project);
  if (!parsed.ok) {
    throw new Error(
      `This text card project does not match the project schema, so it cannot be rendered: ${parsed.problems.join('; ')}`,
    );
  }

  const issues = validateTextCard({
    content: parsed.content,
    layout: parsed.layout,
    canvas: project.canvas,
  });
  const blocking = issues.filter((issue) => issue.severity === 'error');
  if (blocking.length > 0) {
    throw new Error(
      `This text card cannot be rendered: ${blocking.map((issue) => issue.message).join(' ')}`,
    );
  }

  return (
    <TextCardView
      project={{
        ...project,
        content: parsed.content,
        layout: parsed.layout,
        theme: withAdaptiveTheme(
          project.theme,
          project.background.color ?? parsed.layout.background,
        ),
        animation: {
          ...parsed.animation,
          scope: parsed.animation.scope ?? 'block',
          sections: parsed.animation.sections ?? {},
        },
      }}
    />
  );
};

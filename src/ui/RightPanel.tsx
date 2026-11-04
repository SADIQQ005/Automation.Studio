import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Trash2 } from 'lucide-react';
import { useWorkspace, type TimingPart, type PictureKeyframeTarget } from '../core/store';
import { COMPOSITION_LABEL, MODULE_PHASE } from '../core/types';
import type {
  AnnotationShape,
  BackgroundTexture,
  CameraKeyframe,
  CameraMove,
  KeyframeTiming,
  MovingTextureStyle,
  PictureAnimation,
  PictureCameraPreset,
  PictureProject,
  ArticleProject,
  TextCardAnimation,
  TextCardSectionAnimation,
  TextPartKind,
  ThemeSettings,
} from '../core/types';
import { EASING_OPTIONS } from '../engine/animation';
import { BACKGROUND_TEXTURE_OPTIONS, MOVING_TEXTURE_OPTIONS } from '../engine/background/textures';
import { movingTextureEnabled } from '../core/background';
import { MAX_ZOOM, MIN_ZOOM, PICTURE_PRESET_HINTS, PICTURE_PRESET_OPTIONS } from '../core/picture/camera';
import { TEXT_PRESET_OPTIONS } from '../core/text/presets';
import { sectionsForForm } from '../core/text/form';
import { ANNOTATION_KIND_LABEL } from '../core/article/annotations';
import { buildProjectProps, renderCommand, renderOutputPath } from '../core/render';
import {
  durationInSeconds,
  formatSeconds,
  validateAnimation,
  validateFilename,
  validateOutputDirectory,
  validatePictureAnimation,
  validateTextCardAnimation,
  validateTimelineAnimation,
} from '../core/utils';
import { IssueList } from './IssueList';
import { RenderControls } from './RenderControls';
import { ChartAnnotationsEditor } from './ChartAnnotationsEditor';
import { TimelineAnimationPanel, TimelineColorOverrides, TimelinePosterPanel } from './TimelineEditor';
import { MapAnimationPanel, MapStylePanel, MapTextLayoutPanel } from './MapEditor';
import { CounterTagPanel } from './CounterTagEditor';
import { DEFAULT_BACKGROUND } from '../core/types';
import { ChartLookPanel } from './ChartLookEditor';
import { MotionScenePanel } from './MotionEditor';
import { ScreenshotFramingPanel } from './ScreenshotEditor';
import { MatchCutFinishPanel, MatchCutMovePanel } from './MatchCutEditor';
import { resolvedLook } from '../core/chart/look';
import { VintageAnimationPanel, VintageLookPanel, VintageStillExport, VintageTitlePanel } from './VintageEditor';
import { validateMapAnimation } from '../core/map/validate';
import {
  ColorField,
  KeyValue,
  Notice,
  NumberField,
  PanelSection,
  SelectField,
  SliderField,
  Swatch,
  TextField,
  ToggleRow,
} from './primitives';

const TIMING_PARTS: { part: TimingPart; label: string; description: string }[] = [
  { part: 'entrance', label: 'Entrance', description: 'Axes, grid, title and labels' },
  { part: 'reveal', label: 'Reveal', description: 'Progressive line drawing' },
  { part: 'emphasis', label: 'Emphasis', description: 'Endpoint marker and value labels' },
];

const TimingEditor: React.FC<{
  label: string;
  description: string;
  timing: KeyframeTiming;
  onChange: (patch: Partial<KeyframeTiming>) => void;
}> = ({ label, description, timing, onChange }) => (
  <div className="mb-3 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3">
    <div className="mb-2 flex items-baseline justify-between gap-2">
      <span className="text-[12px] font-semibold text-[var(--studio-ink)]">{label}</span>
      <span className="text-[10px] text-[var(--studio-ink-muted)]">
        ends {Math.round(timing.startFrame + Math.max(0, timing.durationInFrames))}
      </span>
    </div>
    <p className="mb-2.5 text-[11px] leading-snug text-[var(--studio-ink-muted)]">{description}</p>
    <div className="grid grid-cols-2 gap-2">
      <NumberField
        label="Start frame"
        value={timing.startFrame}
        min={0}
        onChange={(value) => onChange({ startFrame: value })}
      />
      <NumberField
        label="Duration"
        value={timing.durationInFrames}
        min={1}
        onChange={(value) => onChange({ durationInFrames: value })}
      />
    </div>
    <div className="-mt-1">
      <SelectField
        label="Easing"
        value={timing.easing}
        options={EASING_OPTIONS}
        onChange={(value) => onChange({ easing: value as KeyframeTiming['easing'] })}
      />
    </div>
  </div>
);

const TEXT_SECTION_LABELS: Record<string, string> = {
  title: 'Title',
  subtitle: 'Subtitle',
  body: 'Description',
  footnote: 'Footnote',
};

const TextAnimationEditor: React.FC<{
  animation: TextCardAnimation;
  sections: TextPartKind[];
  onChange: (patch: Partial<TextCardAnimation>) => void;
}> = ({ animation, sections, onChange }) => {
  const preset = TEXT_PRESET_OPTIONS.find((option) => option.value === animation.preset);
  const perSection = (animation.scope ?? 'block') === 'per-section';

  const sectionFor = (kind: string) =>
    animation.sections?.[kind as keyof typeof animation.sections] ?? {
      enabled: true,
      preset: animation.preset,
      startFrame: animation.startFrame,
      durationInFrames: animation.durationInFrames,
      easing: animation.easing,
    };

  const setSection = (kind: string, patch: Partial<TextCardSectionAnimation>) => {
    const next: Record<string, TextCardSectionAnimation> = {
      ...(animation.sections ?? {}),
      [kind]: { ...sectionFor(kind), ...patch },
    };
    onChange({ sections: next } as Partial<TextCardAnimation>);
  };

  return (
    <div className="mb-3 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-[12px] font-semibold text-[var(--studio-ink)]">Preset</span>
        <span className="text-[10px] text-[var(--studio-ink-muted)]">
          ends {Math.round(animation.startFrame + Math.max(0, animation.durationInFrames))}
        </span>
      </div>
      <SelectField
        label="Animation"
        value={animation.preset}
        options={TEXT_PRESET_OPTIONS}
        onChange={(value) => onChange({ preset: value as TextCardAnimation['preset'] })}
      />
      <p className="mt-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        {preset?.description}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <NumberField
          label="Start frame"
          value={animation.startFrame}
          min={0}
          onChange={(startFrame) => onChange({ startFrame })}
        />
        <NumberField
          label="Duration"
          value={animation.durationInFrames}
          min={1}
          onChange={(durationInFrames) => onChange({ durationInFrames })}
        />
      </div>
      <div className="-mt-1">
        <SelectField
          label="Easing"
          value={animation.easing}
          options={EASING_OPTIONS}
          onChange={(value) => onChange({ easing: value as KeyframeTiming['easing'] })}
        />
      </div>
      <NumberField
        label="Hold after preset"
        value={animation.holdFrames}
        min={0}
        onChange={(holdFrames) => onChange({ holdFrames })}
      />

      {animation.preset === 'counter-tag' ? (
        <p className="mt-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
          The duration is how long the count takes. The tag, shadow and dashes are set in Counter tag below.
        </p>
      ) : (
      <div className="mt-3 border-t border-[var(--studio-border)] pt-2">
        <ToggleRow
          label="Animate sections separately"
          checked={perSection}
          onChange={(checked) =>
            onChange({
              scope: checked ? 'per-section' : 'block',
              sections: checked
                ? Object.fromEntries(sections.map((kind) => [kind, sectionFor(kind)]))
                : undefined,
            })
          }
        />
        {perSection
          ? sections.map((kind) => {
              const section = sectionFor(kind);
              return (
                <div
                  key={kind}
                  className="mt-2 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-2.5"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[var(--studio-ink)]">
                      {TEXT_SECTION_LABELS[kind]}
                    </span>
                    <ToggleRow
                      label="On"
                      checked={section.enabled !== false}
                      onChange={(enabled) => setSection(kind, { enabled })}
                    />
                  </div>
                  <SelectField
                    label="Animation"
                    value={section.preset}
                    options={TEXT_PRESET_OPTIONS.filter((option) => option.value !== 'counter-tag')}
                    onChange={(value) =>
                      setSection(kind, { preset: value as TextCardAnimation['preset'] })
                    }
                  />
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <NumberField
                      label="Start frame"
                      value={section.startFrame}
                      min={0}
                      onChange={(startFrame) => setSection(kind, { startFrame })}
                    />
                    <NumberField
                      label="Duration"
                      value={section.durationInFrames}
                      min={1}
                      onChange={(durationInFrames) => setSection(kind, { durationInFrames })}
                    />
                  </div>
                </div>
              );
            })
          : null}
      </div>
      )}
    </div>
  );
};

const KeyframeEditor: React.FC<{
  title: string;
  caption: string;
  keyframe: CameraKeyframe;
  onChange: (patch: Partial<CameraKeyframe>) => void;
  onRemove?: () => void;
}> = ({ title, caption, keyframe, onChange, onRemove }) => (
  <div className="mb-3 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-2.5">
    <div className="mb-2 flex items-baseline justify-between gap-2">
      <span className="text-[11px] font-semibold text-[var(--studio-ink)]">{title}</span>
      <span className="text-[10px] text-[var(--studio-ink-muted)]">{caption}</span>
    </div>
    <div className="grid grid-cols-2 gap-x-3">
      <NumberField
        label="Frame"
        value={keyframe.frame}
        min={0}
        onChange={(frame) => onChange({ frame })}
      />
      <NumberField
        label="Zoom"
        value={keyframe.zoom}
        min={MIN_ZOOM}
        max={MAX_ZOOM}
        step={0.05}
        onChange={(zoom) => onChange({ zoom })}
      />
      <NumberField
        label="Focus X"
        value={keyframe.focusX}
        min={0}
        max={1}
        step={0.01}
        onChange={(focusX) => onChange({ focusX })}
      />
      <NumberField
        label="Focus Y"
        value={keyframe.focusY}
        min={0}
        max={1}
        step={0.01}
        onChange={(focusY) => onChange({ focusY })}
      />
    </div>
    {onRemove ? (
      <button
        type="button"
        onClick={onRemove}
        className="text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted hover:text-[var(--studio-danger)]"
      >
        Remove this keyframe
      </button>
    ) : null}
  </div>
);

interface CameraHandlers {
  setAnimation: (patch: Partial<PictureAnimation>) => void;
  setPreset: (preset: PictureCameraPreset) => void;
  updateKeyframe: (
    target: PictureKeyframeTarget,
    patch: Partial<CameraKeyframe>,
    index?: number,
  ) => void;
  addIntermediate: () => void;
  removeIntermediate: (index: number) => void;
}

const CameraEditor: React.FC<{
  animation: PictureAnimation;
  camera: CameraMove;
  handlers: CameraHandlers;
  hasFocalPoint?: boolean;
}> = ({ animation, camera, handlers, hasFocalPoint = false }) => {
  const isCustom = animation.preset === 'custom';

  return (
    <div className="mb-3 space-y-2">
      <div className="rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <span className="text-[12px] font-semibold text-[var(--studio-ink)]">Camera move</span>
          <span className="text-[10px] text-[var(--studio-ink-muted)]">
            ends {Math.round(animation.startFrame + Math.max(0, animation.durationInFrames))}
          </span>
        </div>
        <SelectField
          label="Preset"
          value={animation.preset}
          options={PICTURE_PRESET_OPTIONS}
          onChange={(value) => handlers.setPreset(value as PictureCameraPreset)}
        />
        <p className="mt-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
          {PICTURE_PRESET_HINTS[animation.preset]}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <NumberField
            label="Start frame"
            value={animation.startFrame}
            min={0}
            onChange={(startFrame) => handlers.setAnimation({ startFrame })}
          />
          <NumberField
            label="Duration"
            value={animation.durationInFrames}
            min={1}
            onChange={(durationInFrames) => handlers.setAnimation({ durationInFrames })}
          />
        </div>
        <div className="-mt-1">
          <SelectField
            label="Easing"
            value={animation.easing}
            options={EASING_OPTIONS}
            onChange={(value) => handlers.setAnimation({ easing: value as KeyframeTiming['easing'] })}
          />
        </div>
        <NumberField
          label="Hold after the move"
          value={animation.holdFrames}
          min={0}
          onChange={(holdFrames) => handlers.setAnimation({ holdFrames })}
        />
        <Notice tone={isCustom ? 'pending' : 'info'}>
          {isCustom
            ? 'Custom keyframes drive the framing. The start frame, duration and hold only mark the window on the timeline and are checked against the composition length.'
            : hasFocalPoint
              ? 'The preset writes the start and end keyframes. Changing the focal point or the timing rewrites them; editing a keyframe by hand switches the move to Custom.'
              : 'The preset writes the start and end keyframes. Changing the timing rewrites them; editing a keyframe by hand switches the move to Custom.'}
        </Notice>
      </div>

      <KeyframeEditor
        title="Start"
        caption={`frame ${Math.round(camera.start.frame)}`}
        keyframe={camera.start}
        onChange={(patch) => handlers.updateKeyframe('start', patch)}
      />

      {camera.intermediates.map((keyframe, index) => (
        <KeyframeEditor
          key={`intermediate-${index}`}
          title={`Keyframe ${index + 2}`}
          caption={`frame ${Math.round(keyframe.frame)}`}
          keyframe={keyframe}
          onChange={(patch) => handlers.updateKeyframe('intermediate', patch, index)}
          onRemove={() => handlers.removeIntermediate(index)}
        />
      ))}

      <KeyframeEditor
        title="End"
        caption={`frame ${Math.round(camera.end.frame)}`}
        keyframe={camera.end}
        onChange={(patch) => handlers.updateKeyframe('end', patch)}
      />

      <button
        type="button"
        onClick={handlers.addIntermediate}
        className="w-full rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]"
      >
        Add a keyframe in the middle
      </button>
    </div>
  );
};

const PictureCameraPanel: React.FC<{ project: PictureProject }> = ({ project }) => {
  const {
    setPictureAnimation,
    setPicturePreset,
    updatePictureKeyframe,
    addPictureIntermediate,
    removePictureIntermediate,
  } = useWorkspace();

  return (
    <CameraEditor
      animation={project.animation}
      camera={project.content.camera}
      handlers={{
        setAnimation: setPictureAnimation,
        setPreset: setPicturePreset,
        updateKeyframe: updatePictureKeyframe,
        addIntermediate: addPictureIntermediate,
        removeIntermediate: removePictureIntermediate,
      }}
      hasFocalPoint
    />
  );
};

const ArticleCameraPanel: React.FC<{ project: ArticleProject }> = ({ project }) => {
  const {
    setArticleAnimation,
    setArticlePreset,
    updateArticleKeyframe,
    addArticleIntermediate,
    removeArticleIntermediate,
    updateArticleContent,
  } = useWorkspace();

  return (
    <>
      <ToggleRow
        label="Camera move on"
        checked={project.content.cameraEnabled !== false}
        onChange={(cameraEnabled) => updateArticleContent({ cameraEnabled })}
      />
      <CameraEditor
        animation={project.animation}
        camera={project.content.camera}
        handlers={{
          setAnimation: setArticleAnimation,
          setPreset: setArticlePreset,
          updateKeyframe: updateArticleKeyframe,
          addIntermediate: addArticleIntermediate,
          removeIntermediate: removeArticleIntermediate,
        }}
      />
    </>
  );
};

const AnnotationCard: React.FC<{
  annotation: AnnotationShape;
  selected: boolean;
  onSelect: () => void;
  onUpdate: (patch: Partial<AnnotationShape>) => void;
  onRemove: () => void;
}> = ({ annotation, selected, onSelect, onUpdate, onRemove }) => {
  const { style, timing } = annotation;

  return (
    <div
      className={`mb-3 rounded-sm border p-2.5 transition-colors ${
        selected
          ? 'border-[var(--studio-accent)] bg-[var(--studio-bg)]'
          : 'border-[var(--studio-border)] bg-[var(--studio-bg)]'
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onSelect}
          className="text-left text-[11px] font-semibold text-[var(--studio-ink)] hover:text-[var(--studio-accent)]"
        >
          {ANNOTATION_KIND_LABEL[annotation.kind]}
        </button>
        <div className="flex items-center gap-3">
          <ToggleRow
            label="Show"
            checked={annotation.enabled !== false}
            onChange={(enabled) => onUpdate({ enabled })}
          />
          <button
            type="button"
            onClick={onRemove}
            aria-label="Remove this annotation"
            className="text-[var(--studio-ink-muted)] transition-colors hover:text-[var(--studio-danger)]"
          >
            <Trash2 size={13} strokeWidth={2} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-3">
        <NumberField
          label="Start frame"
          value={timing.startFrame}
          min={0}
          onChange={(startFrame) => onUpdate({ timing: { ...timing, startFrame } })}
        />
        <NumberField
          label="Duration"
          value={timing.durationInFrames}
          min={1}
          onChange={(durationInFrames) => onUpdate({ timing: { ...timing, durationInFrames } })}
        />
      </div>
      <div className="-mt-1">
        <SelectField
          label="Easing"
          value={timing.easing}
          options={EASING_OPTIONS}
          onChange={(value) =>
            onUpdate({ timing: { ...timing, easing: value as KeyframeTiming['easing'] } })
          }
        />
      </div>

      {selected ? (
        <div className="mt-2 space-y-1 border-t border-[var(--studio-border)] pt-2">
          <ColorField
            label={annotation.kind === 'highlight' ? 'Fill colour' : 'Colour'}
            value={style.color}
            onChange={(color) => onUpdate({ style: { ...style, color } })}
          />
          <div className="grid grid-cols-2 gap-x-3">
            <NumberField
              label="Stroke width"
              value={style.strokeWidth}
              min={0.5}
              max={60}
              step={0.5}
              onChange={(strokeWidth) => onUpdate({ style: { ...style, strokeWidth } })}
            />
            <NumberField
              label="Opacity"
              value={style.opacity}
              min={0}
              max={1}
              step={0.05}
              onChange={(opacity) => onUpdate({ style: { ...style, opacity } })}
            />
          </div>
          <ToggleRow
            label="Keep after the move"
            checked={annotation.persistAfter}
            onChange={(persistAfter) => onUpdate({ persistAfter })}
          />
        </div>
      ) : null}
    </div>
  );
};

const AnnotationList: React.FC<{ project: ArticleProject }> = ({ project }) => {
  const { updateAnnotation, removeAnnotation, selectAnnotation, selectedAnnotationId } =
    useWorkspace();
  const annotations = project.content.annotations;

  if (annotations.length === 0) {
    return (
      <Notice>
        No marks yet. Pick a drawing tool above the stage and draw on the page — every mark reveals
        itself in time with the clip and stays inside the page bounds.
      </Notice>
    );
  }

  return (
    <div>
      <p className="mb-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        {annotations.length} {annotations.length === 1 ? 'mark' : 'marks'} on this page. Marks live
        in page coordinates, so they track the page through every camera move.
      </p>
      {annotations.map((annotation) => (
        <AnnotationCard
          key={annotation.id}
          annotation={annotation}
          selected={annotation.id === selectedAnnotationId}
          onSelect={() => selectAnnotation(annotation.id)}
          onUpdate={(patch) => updateAnnotation(annotation.id, patch)}
          onRemove={() => removeAnnotation(annotation.id)}
        />
      ))}
    </div>
  );
};

const ThemeSummary: React.FC<{ theme: ThemeSettings; onOpen: () => void }> = ({ theme, onOpen }) => (
  <div className="space-y-3">
    <div>
      <div className="text-[13px] font-semibold text-[var(--studio-ink)]">{theme.name}</div>
      <p className="mt-1 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        {theme.description}
      </p>
    </div>
    <div className="grid grid-cols-2 gap-x-3 gap-y-2">
      <Swatch color={theme.colors.background} label="background" />
      <Swatch color={theme.colors.surface} label="surface" />
      <Swatch color={theme.colors.ink} label="ink" />
      <Swatch color={theme.colors.inkMuted} label="inkMuted" />
      <Swatch color={theme.colors.accent} label="accent" />
      <Swatch color={theme.colors.border} label="border" />
      <Swatch color={theme.colors.grid} label="grid" />
      <Swatch color={theme.colors.series[0]} label="series[0]" />
    </div>
    <button
      type="button"
      onClick={onOpen}
      className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--studio-accent)] hover:underline"
    >
      <ExternalLink size={13} strokeWidth={2} />
      Switch theme
    </button>
  </div>
);

export const RightPanel: React.FC = () => {
  const {
    module,
    project,
    chartAnalysis,
    textIssues,
    pictureIssues,
    articleIssues,
    mapIssues,
    vintageIssues,
    selectView,
    setTiming,
    setHoldFrames,
    setTextCardAnimation,
    setExportField,
    updateBackground,
    setDurationInFrames,
  } = useWorkspace();
  const [copied, setCopied] = useState(false);

  const command = useMemo(() => renderCommand(project), [project]);
  const filenameError = validateFilename(project.exportSettings.filename);
  const directoryError = validateOutputDirectory(project.exportSettings.outputDirectory);

  const isChartModule = module === 'chart' && project.compositionType === 'chart';
  const isTextCardModule = module === 'text-card' && project.compositionType === 'text-card';
  const isPictureModule = module === 'picture' && project.compositionType === 'picture';
  const isArticleModule = module === 'article' && project.compositionType === 'article';
  const isTimelineModule = module === 'timeline' && project.compositionType === 'timeline';
  const isMapModule = module === 'map' && project.compositionType === 'map';
  const isVintageModule = module === 'vintage' && project.compositionType === 'vintage';
  const isMotionModule = module === 'motion' && project.compositionType === 'motion';
  const isScreenshotModule = module === 'screenshot' && project.compositionType === 'screenshot';
  const isMatchCutModule = module === 'matchcut' && project.compositionType === 'matchcut';
  const isRenderable =
    isMatchCutModule ||
    isMotionModule ||
    isScreenshotModule ||
    isVintageModule ||
    isChartModule ||
    isTextCardModule ||
    isPictureModule ||
    isArticleModule ||
    isTimelineModule ||
    isMapModule;

  const animationProblems = isChartModule
    ? validateAnimation(project.animation, project.canvas)
    : isTextCardModule
      ? validateTextCardAnimation(project.animation, project.canvas)
      : isPictureModule || isArticleModule
        ? validatePictureAnimation(project.animation, project.canvas)
        : isTimelineModule
          ? validateTimelineAnimation(project.animation, project.canvas)
          : isMapModule
            ? validateMapAnimation(project.animation, project.canvas)
            : [];
  const blockingIssues = isChartModule
    ? (chartAnalysis?.issues.filter((issue) => issue.severity === 'error') ?? [])
    : isTextCardModule
      ? (textIssues?.filter((issue) => issue.severity === 'error') ?? [])
      : isPictureModule
        ? (pictureIssues?.filter((issue) => issue.severity === 'error') ?? [])
        : isArticleModule
          ? (articleIssues?.filter((issue) => issue.severity === 'error') ?? [])
          : isMapModule
            ? (mapIssues?.filter((issue) => issue.severity === 'error') ?? [])
            : isVintageModule
              ? (vintageIssues?.filter((issue) => issue.severity === 'error') ?? [])
              : [];
  const totalProblems = [
    ...(filenameError ? [filenameError] : []),
    ...(directoryError ? [directoryError] : []),
    ...animationProblems,
  ];

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const downloadProps = () => {
    const blob = new Blob([buildProjectProps(project)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'render-props.json';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const seconds = formatSeconds(durationInSeconds(project.canvas));

  return (
    <aside className="flex w-[352px] shrink-0 flex-col overflow-y-auto border-l border-[var(--studio-border)] bg-[var(--studio-surface)]">
      <PanelSection title="Composition" hint={isRenderable ? 'Live' : 'Pending'}>
        <KeyValue label="Module" value={COMPOSITION_LABEL[module]} />
        <KeyValue label="Canvas" value={`${project.canvas.width}×${project.canvas.height}`} />
        <KeyValue label="Frame rate" value={`${project.canvas.fps} fps`} />
        <KeyValue label="Duration" value={`${project.canvas.durationInFrames} frames`} />
        <NumberField
          label="Total length (seconds)"
          value={Math.round(durationInSeconds(project.canvas) * 100) / 100}
          min={1}
          step={0.5}
          onChange={(value) => {
            if (Number.isFinite(value) && value > 0) {
              setDurationInFrames(Math.max(1, Math.round(value * project.canvas.fps)));
            }
          }}
        />

        <KeyValue label="Length" value={seconds} />
        <KeyValue label="Schema" value={`v${project.schemaVersion}`} />
      </PanelSection>

      <PanelSection title="Appearance" hint="Theme">
        <ThemeSummary theme={project.theme} onOpen={() => selectView('themes')} />
      </PanelSection>

{/* The vintage studio draws its own film texture, so the shared background controls would do nothing there. */}
      {!isVintageModule ? (
            <PanelSection title="Background" hint="Documentary feel">
        <SliderField
          label="Texture"
          value={project.background.texture}
          min={0}
          max={100}
          onChange={(value) => updateBackground({ texture: value })}
          hint="Paper/film grain overlay"
        />
        <SelectField
          label="Texture style"
          value={project.background.textureStyle}
          options={BACKGROUND_TEXTURE_OPTIONS.map(({ value, label }) => ({ value, label }))}
          onChange={(value) => updateBackground({ textureStyle: value as BackgroundTexture })}
        />
        <ToggleRow
          label="Moving background"
          checked={movingTextureEnabled(project.background, project.compositionType === 'article')}
          onChange={(checked) => updateBackground({ movingTexture: checked })}
        />
        {movingTextureEnabled(
          project.background,
          project.compositionType === 'article',
        ) ? (
          <>
            <SelectField
              label="Moving texture"
              value={project.background.movingTextureStyle}
              options={MOVING_TEXTURE_OPTIONS.map(({ value, label }) => ({ value, label }))}
              onChange={(value) =>
                updateBackground({ movingTextureStyle: value as MovingTextureStyle })
              }
            />
            <SliderField
              label="Moving texture opacity"
              value={project.background.movingTextureOpacity}
              min={0}
              max={100}
              onChange={(value) => updateBackground({ movingTextureOpacity: value })}
              hint="How strongly the drifting texture shows"
            />
            <SliderField
              label="Moving texture speed"
              value={project.background.movingTextureSpeed}
              min={0}
              max={100}
              onChange={(value) => updateBackground({ movingTextureSpeed: value })}
              hint="How fast the texture drifts across the frame"
            />
          </>
        ) : null}
        <SliderField
          label="Particles"
          value={project.background.particles}
          min={0}
          max={100}
          onChange={(value) => updateBackground({ particles: value })}
          hint="Soft drifting dust"
        />
        <SliderField
          label="Particle speed"
          value={project.background.particleSpeed}
          min={0}
          max={100}
          onChange={(value) => updateBackground({ particleSpeed: value })}
          hint="Slow, cinematic movement"
        />
        <SliderField
          label="Vignette"
          value={project.background.vignette}
          min={0}
          max={100}
          onChange={(value) => updateBackground({ vignette: value })}
          hint="Edge darkening"
        />
        <SliderField
          label="Centre light"
          value={project.background.glow ?? 0}
          min={0}
          max={100}
          onChange={(value) => updateBackground({ glow: value })}
          hint="A soft light in the middle, like a lit studio wall"
        />
        <SliderField
          label="Ruled lines"
          value={project.background.ruled ?? 0}
          min={0}
          max={40}
          onChange={(value) => updateBackground({ ruled: value })}
          hint="Faint notebook lines across the page"
        />
        <button
          type="button"
          onClick={() => updateBackground({ ...DEFAULT_BACKGROUND })}
          className="mb-3 text-[12px] font-medium text-[var(--studio-accent)] hover:underline"
        >
          Use the studio background (the default everywhere)
        </button>
        <ColorField
          label="Background colour"
          value={
            project.background.color ??
            (project.compositionType === 'text-card'
              ? project.layout.background
              : project.theme.colors.background)
          }
          onChange={(color) => updateBackground({ color })}
        />
        {project.background.color ? (
          <button
            type="button"
            onClick={() => updateBackground({ color: undefined })}
            className="text-[12px] font-medium text-[var(--studio-accent)] hover:underline"
          >
            Reset to theme
          </button>
        ) : null}
      </PanelSection>
      ) : null}

      <PanelSection title="Animation" hint="Frame based">
        {isChartModule ? (
          <>
            {TIMING_PARTS.map(({ part, label, description }) => (
              <TimingEditor
                key={part}
                label={label}
                description={description}
                timing={project.animation[part]}
                onChange={(patch) => setTiming(part, patch)}
              />
            ))}
            <div className="grid grid-cols-2 gap-3">
              <NumberField
                label="Hold after emphasis"
                value={project.animation.holdFrames}
                min={0}
                onChange={setHoldFrames}
              />
            </div>
          </>
        ) : isTextCardModule ? (
          <TextAnimationEditor
            animation={project.animation}
            sections={sectionsForForm(project.layout.cardForm)}
            onChange={(patch) => setTextCardAnimation(patch)}
          />
        ) : isPictureModule ? (
          <PictureCameraPanel project={project} />
        ) : module === 'article' && project.compositionType === 'article' ? (
          <ArticleCameraPanel project={project} />
        ) : isTimelineModule ? (
          <TimelineAnimationPanel project={project} />
        ) : isMapModule ? (
          <MapAnimationPanel project={project} />
        ) : isVintageModule ? (
          <VintageAnimationPanel project={project} />
        ) : isMotionModule ? (
          <MotionScenePanel project={project} />
        ) : isScreenshotModule ? (
          <ScreenshotFramingPanel project={project} />
        ) : isMatchCutModule ? (
          <MatchCutMovePanel project={project} />
        ) : (
          <Notice tone="pending">
            {COMPOSITION_LABEL[module]} gets its motion in Phase {MODULE_PHASE[module]}. The timing
            editors arrive with that composition.
          </Notice>
        )}
        {animationProblems.length > 0 ? (
          <div className="mt-1 space-y-2">
            {animationProblems.map((problem) => (
              <Notice key={problem}>{problem}</Notice>
            ))}
          </div>
        ) : null}
      </PanelSection>

      {module === 'article' && project.compositionType === 'article' ? (
        <PanelSection title="Marks" hint={`${project.content.annotations.length} marks`}>
          <AnnotationList project={project} />
        </PanelSection>
      ) : null}

      {isChartModule ? (
        <PanelSection title="Chart look" hint={resolvedLook(project.content).paletteId === 'custom' ? 'Custom' : 'Palette'}>
          <ChartLookPanel project={project} />
        </PanelSection>
      ) : null}

      {isChartModule ? (
        <PanelSection
          title="Annotations"
          hint={`${(project.content.annotations ?? []).length} added`}
        >
          <ChartAnnotationsEditor project={project} />
        </PanelSection>
      ) : null}

      {isTextCardModule && project.animation.preset === 'counter-tag' ? (
        <PanelSection title="Counter tag" hint={project.animation.counter?.keepCounting ? 'Keeps counting' : 'Lands'}>
          <CounterTagPanel project={project} />
        </PanelSection>
      ) : null}

      {isMatchCutModule ? (
        <PanelSection title="Finish" hint={project.content.finish.presetId === 'custom' ? 'Custom' : 'Preset'}>
          <MatchCutFinishPanel project={project} />
        </PanelSection>
      ) : null}

      {isVintageModule ? (
        <PanelSection title="Film look" hint={project.content.look.presetId === 'custom' ? 'Custom' : 'Preset'}>
          <VintageLookPanel project={project} />
        </PanelSection>
      ) : null}

      {isVintageModule ? (
        <PanelSection title="Title text" hint={project.content.text.show ? 'Shown' : 'Hidden'}>
          <VintageTitlePanel project={project} />
        </PanelSection>
      ) : null}

      {isMapModule ? (
        <>
          <PanelSection title="Map style" hint={project.content.style.mode === 'relief' ? 'Relief' : 'Vector'}>
            <MapStylePanel project={project} />
          </PanelSection>
          <PanelSection title="Title layout" hint="Text">
            <MapTextLayoutPanel project={project} />
          </PanelSection>
        </>
      ) : null}

      {isTimelineModule ? (
        project.content.style === 'strip' ? (
          <PanelSection title="Colours" hint="Background adaptive">
            <TimelineColorOverrides project={project} />
          </PanelSection>
        ) : (
          <PanelSection title="Poster look" hint="Cards and colours">
            <TimelinePosterPanel project={project} />
          </PanelSection>
        )
      ) : null}

      <PanelSection title="Export" hint="MP4 · H.264">
        {!isRenderable ? (
          <Notice tone="pending">
            {COMPOSITION_LABEL[module]} has no renderable composition yet, so no export can be
            produced for it. Phase {MODULE_PHASE[module]} adds it.
          </Notice>
        ) : blockingIssues.length > 0 ? (
          <div className="space-y-3">
            <Notice tone="error">
              {`${blockingIssues.length} ${isChartModule ? 'data' : 'content'} ${
                blockingIssues.length === 1 ? 'problem blocks' : 'problems block'
              } the render. A render would fail, so the export command is withheld until the content validates.`}
            </Notice>
            <IssueList issues={blockingIssues} limit={4} />
          </div>
        ) : (
          <div className="space-y-3">
            <TextField
              label="Filename"
              value={project.exportSettings.filename}
              onChange={(value) => setExportField('filename', value)}
              error={filenameError}
            />
            <TextField
              label="Save to folder (on your computer, used by every section)"
              value={project.exportSettings.outputDirectory}
              onChange={(value) => setExportField('outputDirectory', value)}
              error={directoryError}
              monospace
            />
            <KeyValue label="Resolves to" value={renderOutputPath(project)} />

            <RenderControls
              project={project}
              disabled={totalProblems.length > 0}
            />
            {isVintageModule ? (
              <VintageStillExport project={project} disabled={totalProblems.length > 0} />
            ) : null}

            {totalProblems.length > 0 ? (
              <div className="space-y-2">
                {totalProblems.map((problem) => (
                  <Notice key={problem}>{problem}</Notice>
                ))}
              </div>
            ) : null}

            <details className="rounded-sm border border-[var(--studio-border)]">
              <summary className="cursor-pointer px-2.5 py-2 text-[12px] text-[var(--studio-ink-muted)]">
                Manual render (Remotion CLI)
              </summary>
              <div className="space-y-3 border-t border-[var(--studio-border)] p-2.5">
                <div className="rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-2.5">
                  <pre className="whitespace-pre-wrap break-all font-mono text-[11px] leading-relaxed text-[var(--studio-ink)]">
                    {command}
                  </pre>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={downloadProps}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-sm border border-[var(--studio-border)] px-3 py-2 text-[12px] font-medium text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]"
                  >
                    <Download size={13} strokeWidth={2} />
                    Render props
                  </button>
                  <button
                    type="button"
                    onClick={copyCommand}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 py-2 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor:
                        totalProblems.length === 0 ? 'var(--studio-accent)' : 'var(--studio-ink-muted)',
                    }}
                  >
                    {copied ? <Check size={13} strokeWidth={2.2} /> : <Copy size={13} strokeWidth={2} />}
                    {copied ? 'Copied' : 'Copy command'}
                  </button>
                </div>

                <Notice>
                  Download <span className="font-mono">render-props.json</span> into the project
                  root first so the command renders the project you see here.
                </Notice>
              </div>
            </details>
          </div>
        )}
      </PanelSection>
    </aside>
  );
};

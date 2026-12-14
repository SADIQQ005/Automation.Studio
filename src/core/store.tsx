import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  AnimationSettings,
  AnnotationShape,
  AssetRef,
  ArticleAnimation,
  ArticleContent,
  BackgroundSettings,
  CameraKeyframe,
  CameraMove,
  ChartAnnotation,
  ChartContent,
  ChartDataSource,
  CompositionType,
  KeyframeTiming,
  PictureAnimation,
  PictureCameraPreset,
  PictureContent,
  PictureTreatments,
  PictureTreatmentKeyframe,
  Project,
  TextCardAnimation,
  TextCardContent,
  TextCardLayout,
  ThemeSettings,
  TimelineAnimation,
  TimelineContent,
  TimelineEntry,
  MapAnimation,
  MapContent,
  MapStyle,
  MotionProject,
  TimelineProject,
  MapProject,
  VintageProject,
  ScreenshotProject,
  MatchCutProject,
  VintageAnimation,
  VintageContent,
  VintageLook,
} from './types';
import { DEFAULT_BACKGROUND } from './types';
import { pairTypography } from './fonts';
import {
  SAMPLE_ARTICLE_PROJECT,
  SAMPLE_CHART_PROJECT,
  SAMPLE_PICTURE_PROJECT,
  SAMPLE_TEXT_CARD_PROJECT,
  SAMPLE_TIMELINE_PROJECT,
  BLANK_MAP_PROJECT,
  SAMPLE_VINTAGE_PROJECT,
  SAMPLE_MOTION_PROJECT,
  SAMPLE_SCREENSHOT_PROJECT,
  SAMPLE_MATCHCUT_PROJECT,
} from './project';
import type { VintageIssue } from './vintage/validate';
import { validateVintage } from './vintage/validate';
import type { MapIssue } from './map/validate';
import { validateMap } from './map/validate';
import type { DatasetAnalysis } from './chart/validate';
import { analyzeText } from './chart/validate';
import type { TextIssue } from './text/validate';
import { presetWarnings, validateTextCard } from './text/validate';
import type { PictureIssue } from './picture/validate';
import { treatmentIssues, validatePicture } from './picture/validate';
import { cameraForPreset, newPictureAnimation } from './picture/state';
import { withEasing } from './picture/camera';
import type { ArticleIssue } from './article/validate';
import { validateArticle } from './article/validate';
import { newArticleAnimation, articleCameraForPreset } from './article/state';
import type { AnnotationTool } from './article/annotations';
import { withScaledDuration } from './utils';
import { loadWorkspace, saveWorkspace } from './persist';

export type ViewId = 'editor' | 'projects' | 'themes';

export type TimingPart = 'entrance' | 'reveal' | 'emphasis';

export type PictureKeyframeTarget = 'start' | 'end' | 'intermediate';

interface WorkspaceValue {
  view: ViewId;
  module: CompositionType;
  project: Project;
  chartAnalysis: DatasetAnalysis | null;
  textIssues: TextIssue[] | null;
  pictureIssues: PictureIssue[] | null;
  articleIssues: ArticleIssue[] | null;
  mapIssues: MapIssue[] | null;
  vintageIssues: VintageIssue[] | null;
  articleTool: AnnotationTool;
  selectedAnnotationId: string | null;
  selectView: (view: ViewId) => void;
  selectModule: (module: CompositionType) => void;
  openProject: (project: Project) => void;
  applyTheme: (theme: ThemeSettings) => void;
  /** Sets one of the five font pairs (by id) across the whole studio. */
  applyFontPair: (pairId: string) => void;
  updateBackground: (patch: Partial<BackgroundSettings>) => void;
  setDurationInFrames: (frames: number) => void;
  /** Changes the clip length without stretching any timing (for narration-timed moments). */
  setDurationKeepTiming: (frames: number) => void;
  updateChartContent: (patch: Partial<ChartContent>) => void;
  setChartInput: (text: string, source: ChartDataSource) => void;
  updateTextCardContent: (patch: Partial<TextCardContent>) => void;
  updateTextCardLayout: (patch: Partial<TextCardLayout>) => void;
  setTextCardAnimation: (patch: Partial<TextCardAnimation>) => void;
  importPictureAsset: (asset: AssetRef) => void;
  relinkPictureAsset: (replacement: AssetRef) => void;
  clearPictureAsset: () => void;
  updatePictureTreatments: (patch: Partial<PictureTreatments>) => void;
  setPictureTreatmentKeyframes: (keyframes: PictureTreatmentKeyframe[]) => void;
  setPictureFocalPoint: (point: { x: number; y: number }) => void;
  setPictureAnimation: (patch: Partial<PictureAnimation>) => void;
  setPicturePreset: (preset: PictureCameraPreset) => void;
  updatePictureKeyframe: (
    target: PictureKeyframeTarget,
    patch: Partial<CameraKeyframe>,
    index?: number,
  ) => void;
  addPictureIntermediate: () => void;
  removePictureIntermediate: (index: number) => void;
  updateArticleContent: (patch: Partial<ArticleContent>) => void;
  importArticleAsset: (asset: AssetRef) => void;
  relinkArticleAsset: (replacement: AssetRef) => void;
  clearArticleAsset: () => void;
  setArticleAnimation: (patch: Partial<ArticleAnimation>) => void;
  setArticlePreset: (preset: PictureCameraPreset) => void;
  updateArticleKeyframe: (
    target: PictureKeyframeTarget,
    patch: Partial<CameraKeyframe>,
    index?: number,
  ) => void;
  addArticleIntermediate: () => void;
  removeArticleIntermediate: (index: number) => void;
  setArticleTool: (tool: AnnotationTool) => void;
  selectAnnotation: (id: string | null) => void;
  addAnnotation: (shape: AnnotationShape) => void;
  updateAnnotation: (id: string, patch: Partial<AnnotationShape>) => void;
  removeAnnotation: (id: string) => void;
  addChartAnnotation: (annotation: ChartAnnotation) => void;
  updateChartAnnotation: (id: string, patch: Partial<ChartAnnotation>) => void;
  removeChartAnnotation: (id: string) => void;
  setTimelineContent: (patch: Partial<TimelineContent>) => void;
  setTimelineAnimation: (patch: Partial<TimelineAnimation>) => void;
  setTimelineEntries: (entries: TimelineEntry[]) => void;
  /** Changes the Timeline project as a whole (pictures for the year cards live in its assets). */
  updateTimeline: (updater: (current: TimelineProject) => TimelineProject) => void;
  updateMapContent: (patch: Partial<MapContent>) => void;
  /** Changes the map project as a whole (badge pictures live in its assets). */
  updateMap: (updater: (current: MapProject) => MapProject) => void;
  /** Changes the Vintage Film project as a whole (the logo lives in its assets). */
  updateVintage: (updater: (current: VintageProject) => VintageProject) => void;
  updateMapStyle: (patch: Partial<MapStyle>) => void;
  /** Changes the Motion Graphics project. */
  updateMotion: (updater: (current: MotionProject) => MotionProject) => void;
  /** Changes the Clean Screenshot project. */
  updateScreenshot: (updater: (current: ScreenshotProject) => ScreenshotProject) => void;
  /** Changes the Match Cut project. */
  updateMatchCut: (updater: (current: MatchCutProject) => MatchCutProject) => void;
  /** Writes a built story into the map, optionally setting the clip length without rescaling any timing. */
  applyMapStory: (patch: Partial<MapContent>, durationInFrames: number | null) => void;
  setMapAnimation: (patch: Partial<MapAnimation>) => void;
  importMapReliefAsset: (asset: AssetRef) => void;
  clearMapReliefAsset: () => void;
  updateVintageContent: (patch: Partial<VintageContent>) => void;
  updateVintageLook: (patch: Partial<VintageLook>) => void;
  setVintageAnimation: (patch: Partial<VintageAnimation>) => void;
  importVintageAsset: (asset: AssetRef, kind: 'image' | 'video', videoDuration: number | null) => void;
  clearVintageAsset: () => void;
  setTiming: (part: TimingPart, patch: Partial<KeyframeTiming>) => void;
  setHoldFrames: (value: number) => void;
  setExportField: (field: 'filename' | 'outputDirectory', value: string) => void;
}

const WorkspaceContext = createContext<WorkspaceValue | undefined>(undefined);

const VIEW_IDS: ViewId[] = ['editor', 'projects', 'themes'];
/**
 * The sections in the app. Text Card, Article and Picture Animation were retired, and Vintage Film and
 * Match Cut became beats on the Edit page; their old project files still open.
 */
const COMPOSITION_TYPES: CompositionType[] = ['chart', 'motion', 'timeline', 'map', 'screenshot'];

function isViewId(value: string | undefined): value is ViewId {
  return value !== undefined && (VIEW_IDS as string[]).includes(value);
}

function isCompositionType(value: string | undefined): value is CompositionType {
  return value !== undefined && (COMPOSITION_TYPES as string[]).includes(value);
}

export const WorkspaceProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const restored = useMemo(() => loadWorkspace(), []);
  const [view, setView] = useState<ViewId>(() =>
    isViewId(restored?.view) ? restored.view : 'editor',
  );
  const [module, setModule] = useState<CompositionType>(() =>
    isCompositionType(restored?.module) ? restored.module : 'motion',
  );
  const [chartProject, setChartProject] = useState<Project>(
    () => restored?.chart ?? SAMPLE_CHART_PROJECT,
  );
  const [textCardProject, setTextCardProject] = useState<Project>(
    () => restored?.textCard ?? SAMPLE_TEXT_CARD_PROJECT,
  );
  const [pictureProject, setPictureProject] = useState<Project>(
    () => restored?.picture ?? SAMPLE_PICTURE_PROJECT,
  );
  const [articleProject, setArticleProject] = useState<Project>(
    () => restored?.article ?? SAMPLE_ARTICLE_PROJECT,
  );
  const [timelineProject, setTimelineProject] = useState<Project>(
    () => restored?.timeline ?? SAMPLE_TIMELINE_PROJECT,
  );
  const [mapProject, setMapProject] = useState<Project>(
    () => restored?.map ?? BLANK_MAP_PROJECT,
  );
  const [vintageProject, setVintageProject] = useState<Project>(
    () => restored?.vintage ?? SAMPLE_VINTAGE_PROJECT,
  );
  const [motionProject, setMotionProject] = useState<Project>(
    () => restored?.motion ?? SAMPLE_MOTION_PROJECT,
  );
  const [screenshotProject, setScreenshotProject] = useState<Project>(
    () => restored?.screenshot ?? SAMPLE_SCREENSHOT_PROJECT,
  );
  const [matchCutProject, setMatchCutProject] = useState<Project>(
    () => restored?.matchcut ?? SAMPLE_MATCHCUT_PROJECT,
  );
  const [articleTool, setArticleTool] = useState<AnnotationTool>('select');
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      saveWorkspace({
        view,
        module,
        chart: chartProject,
        textCard: textCardProject,
        picture: pictureProject,
        article: articleProject,
        timeline: timelineProject,
        map: mapProject,
        vintage: vintageProject,
        motion: motionProject,
        screenshot: screenshotProject,
        matchcut: matchCutProject,
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [
    view,
    module,
    chartProject,
    textCardProject,
    pictureProject,
    articleProject,
    timelineProject,
    mapProject,
    vintageProject,
    motionProject,
    screenshotProject,
    matchCutProject,
  ]);

  const selectView = useCallback((next: ViewId) => setView(next), []);

  const selectModule = useCallback((next: CompositionType) => {
    setModule(next);
    setView('editor');
  }, []);

  const openProject = useCallback(
    (project: Project) => {
      if (project.compositionType === 'text-card') {
        setTextCardProject(project);
      } else if (project.compositionType === 'picture') {
        setPictureProject(project);
      } else if (project.compositionType === 'article') {
        setArticleProject(project);
      } else if (project.compositionType === 'timeline') {
        setTimelineProject(project);
      } else if (project.compositionType === 'map') {
        setMapProject(project);
      } else if (project.compositionType === 'vintage') {
        setVintageProject(project);
      } else if (project.compositionType === 'motion') {
        setMotionProject(project);
      } else if (project.compositionType === 'screenshot') {
        setScreenshotProject(project);
      } else if (project.compositionType === 'matchcut') {
        setMatchCutProject(project);
      } else {
        setChartProject(project);
      }
      setSelectedAnnotationId(null);
      setArticleTool('select');
      setModule(project.compositionType);
    },
    [],
  );

  const updateActive = useCallback(
    (updater: (current: Project) => Project) => {
      if (module === 'text-card') {
        setTextCardProject((current) => updater(current));
      } else if (module === 'picture') {
        setPictureProject((current) => updater(current));
      } else if (module === 'article') {
        setArticleProject((current) => updater(current));
      } else if (module === 'timeline') {
        setTimelineProject((current) => updater(current));
      } else if (module === 'map') {
        setMapProject((current) => updater(current));
      } else if (module === 'vintage') {
        setVintageProject((current) => updater(current));
      } else if (module === 'motion') {
        setMotionProject((current) => updater(current));
      } else if (module === 'screenshot') {
        setScreenshotProject((current) => updater(current));
      } else if (module === 'matchcut') {
        setMatchCutProject((current) => updater(current));
      } else {
        setChartProject((current) => updater(current));
      }
    },
    [module],
  );

  const applyTheme = useCallback((theme: ThemeSettings) => {
    setChartProject((current) => ({ ...current, theme: keepPair(current.theme, theme) }));
    setPictureProject((current) => ({ ...current, theme: keepPair(current.theme, theme) }));
    setArticleProject((current) => ({ ...current, theme: keepPair(current.theme, theme) }));
    setTimelineProject((current) => ({ ...current, theme: keepPair(current.theme, theme) }));
    setMapProject((current) => ({ ...current, theme: keepPair(current.theme, theme) }));
    setVintageProject((current) => ({ ...current, theme: keepPair(current.theme, theme) }));
    setMotionProject((current) => ({ ...current, theme: keepPair(current.theme, theme) }));
    setScreenshotProject((current) => ({ ...current, theme: keepPair(current.theme, theme) }));
    setMatchCutProject((current) => ({ ...current, theme: keepPair(current.theme, theme) }));
    setTextCardProject((current) => {
      if (current.compositionType !== 'text-card') return current;
      return {
        ...current,
        theme: keepPair(current.theme, theme),
        layout: {
          ...current.layout,
          background: theme.colors.background,
          accentColor: theme.colors.accent,
        },
      };
    });
  }, []);

  /** Sets one of the five font pairs across every module; colours stay as they are. */
  const applyFontPair = useCallback((pairId: string) => {
    const typography = pairTypography(pairId);
    const withPair = <P extends { theme: ThemeSettings }>(current: P): P => ({ ...current, theme: { ...current.theme, typography } });
    setChartProject(withPair);
    setPictureProject(withPair);
    setArticleProject(withPair);
    setTimelineProject(withPair);
    setMapProject(withPair);
    setVintageProject(withPair);
    setMotionProject(withPair);
    setScreenshotProject(withPair);
    setMatchCutProject(withPair);
    setTextCardProject((current) => {
      if (current.compositionType !== 'text-card') return current;
      return { ...withPair(current), layout: { ...current.layout, fontFamily: typography.display } };
    });
  }, []);

  const updateBackground = useCallback(
    (patch: Partial<BackgroundSettings>) => {
      updateActive((current) => ({
        ...current,
        background: { ...DEFAULT_BACKGROUND, ...current.background, ...patch },
      }));
    },
    [updateActive],
  );

  const setDurationInFrames = useCallback(
    (frames: number) => {
      updateActive((current) => withScaledDuration(current, frames));
    },
    [updateActive],
  );

  const setDurationKeepTiming = useCallback(
    (frames: number) => {
      updateActive((current) => ({
        ...current,
        canvas: { ...current.canvas, durationInFrames: Math.max(1, Math.round(frames)) },
      }));
    },
    [updateActive],
  );

  const updateChartContent = useCallback((patch: Partial<ChartContent>) => {
    setChartProject((current) => {
      if (current.compositionType !== 'chart') return current;
      return { ...current, content: { ...current.content, ...patch } };
    });
  }, []);

  const setChartInput = useCallback((text: string, source: ChartDataSource) => {
    setChartProject((current) => {
      if (current.compositionType !== 'chart') return current;
      return {
        ...current,
        content: {
          ...current.content,
          rawInput: text,
          dataset: { ...current.content.dataset, source },
        },
      };
    });
  }, []);

  const updateTextCardContent = useCallback((patch: Partial<TextCardContent>) => {
    setTextCardProject((current) => {
      if (current.compositionType !== 'text-card') return current;
      return { ...current, content: { ...current.content, ...patch } };
    });
  }, []);

  const updateTextCardLayout = useCallback((patch: Partial<TextCardLayout>) => {
    setTextCardProject((current) => {
      if (current.compositionType !== 'text-card') return current;
      return { ...current, layout: { ...current.layout, ...patch } };
    });
  }, []);

  const setTextCardAnimation = useCallback((patch: Partial<TextCardAnimation>) => {
    setTextCardProject((current) => {
      if (current.compositionType !== 'text-card') return current;
      return { ...current, animation: { ...current.animation, ...patch } };
    });
  }, []);

  const importPictureAsset = useCallback((asset: AssetRef) => {
    setPictureProject((current) => {
      if (current.compositionType !== 'picture') return current;
      const focalPoint = { x: 0.5, y: 0.5 };
      const animation = newPictureAnimation('push-in', current.canvas.durationInFrames);
      const withAsset: Project = {
        ...current,
        assets: [...current.assets.filter((entry) => entry.id !== asset.id), asset],
        content: { ...current.content, assetId: asset.id, focalPoint },
        animation,
      };
      if (withAsset.compositionType !== 'picture') return current;
      return {
        ...withAsset,
        content: {
          ...withAsset.content,
          camera: cameraForPreset(withAsset, 'push-in', { animation }),
        },
      };
    });
  }, []);

  const relinkPictureAsset = useCallback((replacement: AssetRef) => {
    setPictureProject((current) => {
      if (current.compositionType !== 'picture') return current;
      const targetId = current.content.assetId;
      if (targetId === null) return current;
      const assets = current.assets.map((entry) =>
        entry.id === targetId ? { ...replacement, id: targetId } : entry,
      );
      return { ...current, assets };
    });
  }, []);

  const clearPictureAsset = useCallback(() => {
    setPictureProject((current) => {
      if (current.compositionType !== 'picture') return current;
      return {
        ...current,
        assets: [],
        content: { ...current.content, assetId: null },
      };
    });
  }, []);

  const updatePictureTreatments = useCallback((patch: Partial<PictureTreatments>) => {
    setPictureProject((current) => {
      if (current.compositionType !== 'picture') return current;
      return {
        ...current,
        content: {
          ...current.content,
          treatments: { ...current.content.treatments, ...patch },
        },
      };
    });
  }, []);

  const setPictureTreatmentKeyframes = useCallback((keyframes: PictureTreatmentKeyframe[]) => {
    setPictureProject((current) => {
      if (current.compositionType !== 'picture') return current;
      return {
        ...current,
        content: {
          ...current.content,
          treatmentKeyframes: [...keyframes].sort((a, b) => a.frame - b.frame),
        },
      };
    });
  }, []);

  const setPictureFocalPoint = useCallback((point: { x: number; y: number }) => {
    setPictureProject((current) => {
      if (current.compositionType !== 'picture') return current;
      const focalPoint = {
        x: Math.min(1, Math.max(0, point.x)),
        y: Math.min(1, Math.max(0, point.y)),
      };
      const camera =
        current.animation.preset === 'custom'
          ? current.content.camera
          : cameraForPreset(current, current.animation.preset, {
              focalPoint,
              animation: current.animation,
            });
      return { ...current, content: { ...current.content, focalPoint, camera } };
    });
  }, []);

  const setPictureAnimation = useCallback((patch: Partial<PictureAnimation>) => {
    setPictureProject((current) => {
      if (current.compositionType !== 'picture') return current;
      const animation = { ...current.animation, ...patch };
      const camera =
        animation.preset === 'custom'
          ? withEasing(current.content.camera, animation.easing)
          : cameraForPreset(current, animation.preset, { animation });
      return { ...current, animation, content: { ...current.content, camera } };
    });
  }, []);

  const setPicturePreset = useCallback((preset: PictureCameraPreset) => {
    setPictureProject((current) => {
      if (current.compositionType !== 'picture') return current;
      const animation = { ...current.animation, preset };
      const camera =
        preset === 'custom'
          ? withEasing(current.content.camera, animation.easing)
          : cameraForPreset(current, preset, { animation });
      return { ...current, animation, content: { ...current.content, camera } };
    });
  }, []);

  const updatePictureKeyframe = useCallback(
    (target: PictureKeyframeTarget, patch: Partial<CameraKeyframe>, index = 0) => {
      setPictureProject((current) => {
        if (current.compositionType !== 'picture') return current;
        const camera = current.content.camera;
        const next: CameraMove =
          target === 'start'
            ? { ...camera, start: { ...camera.start, ...patch } }
            : target === 'end'
              ? { ...camera, end: { ...camera.end, ...patch } }
              : {
                  ...camera,
                  intermediates: camera.intermediates.map((keyframe, position) =>
                    position === index ? { ...keyframe, ...patch } : keyframe,
                  ),
                };
        return {
          ...current,
          animation: { ...current.animation, preset: 'custom' },
          content: { ...current.content, camera: next },
        };
      });
    },
    [],
  );

  const addPictureIntermediate = useCallback(() => {
    setPictureProject((current) => {
      if (current.compositionType !== 'picture') return current;
      const camera = current.content.camera;
      const frame = Math.round((camera.start.frame + camera.end.frame) / 2);
      const keyframe: CameraKeyframe = {
        frame,
        zoom: (camera.start.zoom + camera.end.zoom) / 2,
        focusX: (camera.start.focusX + camera.end.focusX) / 2,
        focusY: (camera.start.focusY + camera.end.focusY) / 2,
      };
      return {
        ...current,
        animation: { ...current.animation, preset: 'custom' },
        content: {
          ...current.content,
          camera: { ...camera, intermediates: [...camera.intermediates, keyframe] },
        },
      };
    });
  }, []);

  const removePictureIntermediate = useCallback((index: number) => {
    setPictureProject((current) => {
      if (current.compositionType !== 'picture') return current;
      const camera = current.content.camera;
      return {
        ...current,
        content: {
          ...current.content,
          camera: {
            ...camera,
            intermediates: camera.intermediates.filter((_, position) => position !== index),
          },
        },
      };
    });
  }, []);

  const updateArticleContent = useCallback((patch: Partial<ArticleContent>) => {
    setArticleProject((current) => {
      if (current.compositionType !== 'article') return current;
      return { ...current, content: { ...current.content, ...patch } };
    });
  }, []);

  const importArticleAsset = useCallback((asset: AssetRef) => {
    setArticleProject((current) => {
      if (current.compositionType !== 'article') return current;
      const animation = newArticleAnimation('push-in', current.canvas.durationInFrames);
      const withAsset: Project = {
        ...current,
        assets: [...current.assets.filter((entry) => entry.id !== asset.id), asset],
        content: { ...current.content, assetId: asset.id },
        animation,
      };
      if (withAsset.compositionType !== 'article') return current;
      return {
        ...withAsset,
        content: {
          ...withAsset.content,
          camera: articleCameraForPreset(withAsset, 'push-in', { animation }),
        },
      };
    });
  }, []);

  const relinkArticleAsset = useCallback((replacement: AssetRef) => {
    setArticleProject((current) => {
      if (current.compositionType !== 'article') return current;
      const targetId = current.content.assetId;
      if (targetId === null) return current;
      const assets = current.assets.map((entry) =>
        entry.id === targetId ? { ...replacement, id: targetId } : entry,
      );
      return { ...current, assets };
    });
  }, []);

  const clearArticleAsset = useCallback(() => {
    setArticleProject((current) => {
      if (current.compositionType !== 'article') return current;
      return { ...current, assets: [], content: { ...current.content, assetId: null } };
    });
  }, []);

  const setArticleAnimation = useCallback((patch: Partial<ArticleAnimation>) => {
    setArticleProject((current) => {
      if (current.compositionType !== 'article') return current;
      const animation = { ...current.animation, ...patch };
      const camera =
        animation.preset === 'custom'
          ? withEasing(current.content.camera, animation.easing)
          : articleCameraForPreset(current, animation.preset, { animation });
      return { ...current, animation, content: { ...current.content, camera } };
    });
  }, []);

  const setArticlePreset = useCallback((preset: PictureCameraPreset) => {
    setArticleProject((current) => {
      if (current.compositionType !== 'article') return current;
      const animation = { ...current.animation, preset };
      const camera =
        preset === 'custom'
          ? withEasing(current.content.camera, animation.easing)
          : articleCameraForPreset(current, preset, { animation });
      return { ...current, animation, content: { ...current.content, camera } };
    });
  }, []);

  const updateArticleKeyframe = useCallback(
    (target: PictureKeyframeTarget, patch: Partial<CameraKeyframe>, index = 0) => {
      setArticleProject((current) => {
        if (current.compositionType !== 'article') return current;
        const camera = current.content.camera;
        const next: CameraMove =
          target === 'start'
            ? { ...camera, start: { ...camera.start, ...patch } }
            : target === 'end'
              ? { ...camera, end: { ...camera.end, ...patch } }
              : {
                  ...camera,
                  intermediates: camera.intermediates.map((keyframe, position) =>
                    position === index ? { ...keyframe, ...patch } : keyframe,
                  ),
                };
        return {
          ...current,
          animation: { ...current.animation, preset: 'custom' },
          content: { ...current.content, camera: next },
        };
      });
    },
    [],
  );

  const addArticleIntermediate = useCallback(() => {
    setArticleProject((current) => {
      if (current.compositionType !== 'article') return current;
      const camera = current.content.camera;
      const frame = Math.round((camera.start.frame + camera.end.frame) / 2);
      const keyframe: CameraKeyframe = {
        frame,
        zoom: (camera.start.zoom + camera.end.zoom) / 2,
        focusX: (camera.start.focusX + camera.end.focusX) / 2,
        focusY: (camera.start.focusY + camera.end.focusY) / 2,
      };
      return {
        ...current,
        animation: { ...current.animation, preset: 'custom' },
        content: {
          ...current.content,
          camera: { ...camera, intermediates: [...camera.intermediates, keyframe] },
        },
      };
    });
  }, []);

  const removeArticleIntermediate = useCallback((index: number) => {
    setArticleProject((current) => {
      if (current.compositionType !== 'article') return current;
      const camera = current.content.camera;
      return {
        ...current,
        content: {
          ...current.content,
          camera: {
            ...camera,
            intermediates: camera.intermediates.filter((_, position) => position !== index),
          },
        },
      };
    });
  }, []);

  const selectAnnotation = useCallback((id: string | null) => setSelectedAnnotationId(id), []);

  const addAnnotation = useCallback((shape: AnnotationShape) => {
    setArticleProject((current) => {
      if (current.compositionType !== 'article') return current;
      const annotations = [...current.content.annotations, shape];
      return { ...current, content: { ...current.content, annotations } };
    });
    setSelectedAnnotationId(shape.id);
  }, []);

  const updateAnnotation = useCallback((id: string, patch: Partial<AnnotationShape>) => {
    setArticleProject((current) => {
      if (current.compositionType !== 'article') return current;
      const annotations = current.content.annotations.map((annotation) =>
        annotation.id === id ? { ...annotation, ...patch } : annotation,
      );
      return { ...current, content: { ...current.content, annotations } };
    });
  }, []);

  const removeAnnotation = useCallback((id: string) => {
    setArticleProject((current) => {
      if (current.compositionType !== 'article') return current;
      const annotations = current.content.annotations.filter(
        (annotation) => annotation.id !== id,
      );
      return { ...current, content: { ...current.content, annotations } };
    });
    setSelectedAnnotationId((current) => (current === id ? null : current));
  }, []);

  const addChartAnnotation = useCallback((annotation: ChartAnnotation) => {
    setChartProject((current) => {
      if (current.compositionType !== 'chart') return current;
      const annotations = [...(current.content.annotations ?? []), annotation];
      return { ...current, content: { ...current.content, annotations } };
    });
  }, []);

  const updateChartAnnotation = useCallback((id: string, patch: Partial<ChartAnnotation>) => {
    setChartProject((current) => {
      if (current.compositionType !== 'chart') return current;
      const annotations = (current.content.annotations ?? []).map((annotation) =>
        annotation.id === id ? { ...annotation, ...patch } : annotation,
      );
      return { ...current, content: { ...current.content, annotations } };
    });
  }, []);

  const removeChartAnnotation = useCallback((id: string) => {
    setChartProject((current) => {
      if (current.compositionType !== 'chart') return current;
      const annotations = (current.content.annotations ?? []).filter(
        (annotation) => annotation.id !== id,
      );
      return { ...current, content: { ...current.content, annotations } };
    });
  }, []);

  const setTimelineContent = useCallback((patch: Partial<TimelineContent>) => {
    setTimelineProject((current) => {
      if (current.compositionType !== 'timeline') return current;
      return { ...current, content: { ...current.content, ...patch } };
    });
  }, []);

  const setTimelineEntries = useCallback((entries: TimelineEntry[]) => {
    setTimelineProject((current) => {
      if (current.compositionType !== 'timeline') return current;
      const startEntryId = entries.some((entry) => entry.id === current.content.startEntryId)
        ? current.content.startEntryId
        : (entries[0]?.id ?? null);
      const stopEntryId = entries.some((entry) => entry.id === current.content.stopEntryId)
        ? current.content.stopEntryId
        : (entries[entries.length - 1]?.id ?? null);
      return {
        ...current,
        content: { ...current.content, entries, startEntryId, stopEntryId },
      };
    });
  }, []);

  const setTimelineAnimation = useCallback((patch: Partial<TimelineAnimation>) => {
    setTimelineProject((current) => {
      if (current.compositionType !== 'timeline') return current;
      return { ...current, animation: { ...current.animation, ...patch } };
    });
  }, []);

  const updateMapContent = useCallback((patch: Partial<MapContent>) => {
    setMapProject((current) => {
      if (current.compositionType !== 'map') return current;
      return { ...current, content: { ...current.content, ...patch } };
    });
  }, []);

  const updateMapStyle = useCallback((patch: Partial<MapStyle>) => {
    setMapProject((current) => {
      if (current.compositionType !== 'map') return current;
      return {
        ...current,
        content: { ...current.content, style: { ...current.content.style, ...patch } },
      };
    });
  }, []);

  const updateMap = useCallback((updater: (current: MapProject) => MapProject) => {
    setMapProject((current) => (current.compositionType === 'map' ? updater(current) : current));
  }, []);

  const updateVintage = useCallback((updater: (current: VintageProject) => VintageProject) => {
    setVintageProject((current) => (current.compositionType === 'vintage' ? updater(current) : current));
  }, []);

  const updateTimeline = useCallback((updater: (current: TimelineProject) => TimelineProject) => {
    setTimelineProject((current) => (current.compositionType === 'timeline' ? updater(current) : current));
  }, []);

  const updateMotion = useCallback((updater: (current: MotionProject) => MotionProject) => {
    setMotionProject((current) => (current.compositionType === 'motion' ? updater(current) : current));
  }, []);

  const updateMatchCut = useCallback((updater: (current: MatchCutProject) => MatchCutProject) => {
    setMatchCutProject((current) => (current.compositionType === 'matchcut' ? updater(current) : current));
  }, []);

  const updateScreenshot = useCallback((updater: (current: ScreenshotProject) => ScreenshotProject) => {
    setScreenshotProject((current) => (current.compositionType === 'screenshot' ? updater(current) : current));
  }, []);

  const applyMapStory = useCallback((patch: Partial<MapContent>, durationInFrames: number | null) => {
    setMapProject((current) => {
      if (current.compositionType !== 'map') return current;
      return {
        ...current,
        canvas:
          durationInFrames && durationInFrames > 0
            ? { ...current.canvas, durationInFrames: Math.round(durationInFrames) }
            : current.canvas,
        content: { ...current.content, ...patch },
      };
    });
  }, []);

  const setMapAnimation = useCallback((patch: Partial<MapAnimation>) => {
    setMapProject((current) => {
      if (current.compositionType !== 'map') return current;
      return { ...current, animation: { ...current.animation, ...patch } };
    });
  }, []);

  const importMapReliefAsset = useCallback((asset: AssetRef) => {
    setMapProject((current) => {
      if (current.compositionType !== 'map') return current;
      const previous = current.content.style.reliefAssetId;
      return {
        ...current,
        assets: [
          ...current.assets.filter((entry) => entry.id !== asset.id && entry.id !== previous),
          asset,
        ],
        content: {
          ...current.content,
          style: { ...current.content.style, reliefAssetId: asset.id, mode: 'relief' },
        },
      };
    });
  }, []);

  const clearMapReliefAsset = useCallback(() => {
    setMapProject((current) => {
      if (current.compositionType !== 'map') return current;
      const previous = current.content.style.reliefAssetId;
      return {
        ...current,
        assets: current.assets.filter((entry) => entry.id !== previous),
        content: {
          ...current.content,
          style: { ...current.content.style, reliefAssetId: null, mode: 'vector' },
        },
      };
    });
  }, []);

  const updateVintageContent = useCallback((patch: Partial<VintageContent>) => {
    setVintageProject((current) => {
      if (current.compositionType !== 'vintage') return current;
      return { ...current, content: { ...current.content, ...patch } };
    });
  }, []);

  const updateVintageLook = useCallback((patch: Partial<VintageLook>) => {
    setVintageProject((current) => {
      if (current.compositionType !== 'vintage') return current;
      // Any hand edit turns the look into a custom one; applying a preset passes its id.
      const presetId = patch.presetId ?? 'custom';
      return {
        ...current,
        content: { ...current.content, look: { ...current.content.look, ...patch, presetId } },
      };
    });
  }, []);

  const setVintageAnimation = useCallback((patch: Partial<VintageAnimation>) => {
    setVintageProject((current) => {
      if (current.compositionType !== 'vintage') return current;
      return { ...current, animation: { ...current.animation, ...patch } };
    });
  }, []);

  const importVintageAsset = useCallback(
    (asset: AssetRef, kind: 'image' | 'video', videoDuration: number | null) => {
      setVintageProject((current) => {
        if (current.compositionType !== 'vintage') return current;
        const previous = current.content.assetId;
        // A video sets the clip length to its own; a still keeps the current length.
        const durationInFrames =
          kind === 'video' && videoDuration
            ? Math.max(1, Math.floor(videoDuration * current.canvas.fps))
            : current.canvas.durationInFrames;
        return {
          ...current,
          canvas: { ...current.canvas, durationInFrames },
          assets: [...current.assets.filter((entry) => entry.id !== previous && entry.id !== asset.id), asset],
          content: {
            ...current.content,
            sourceKind: kind,
            assetId: asset.id,
            videoDuration: kind === 'video' ? videoDuration : null,
            trimStart: 0,
            playbackRate: 1,
          },
        };
      });
    },
    [],
  );

  const clearVintageAsset = useCallback(() => {
    setVintageProject((current) => {
      if (current.compositionType !== 'vintage') return current;
      const previous = current.content.assetId;
      return {
        ...current,
        assets: current.assets.filter((entry) => entry.id !== previous),
        content: { ...current.content, assetId: null, videoDuration: null },
      };
    });
  }, []);

  const setTiming = useCallback((part: TimingPart, patch: Partial<KeyframeTiming>) => {
    setChartProject((current) => {
      if (current.compositionType !== 'chart') return current;
      return {
        ...current,
        animation: {
          ...current.animation,
          [part]: { ...current.animation[part], ...patch },
        },
      };
    });
  }, []);

  const setHoldFrames = useCallback((value: number) => {
    setChartProject((current) => {
      if (current.compositionType !== 'chart') return current;
      return { ...current, animation: { ...current.animation, holdFrames: value } };
    });
  }, []);

  const setExportField = useCallback(
    (field: 'filename' | 'outputDirectory', value: string) => {
      if (field === 'outputDirectory') {
        // One save folder for every section: change it once and every render goes there.
        const setFolder = (current: Project): Project => ({ ...current, exportSettings: { ...current.exportSettings, outputDirectory: value } });
        for (const set of [
          setChartProject,
          setTextCardProject,
          setPictureProject,
          setArticleProject,
          setTimelineProject,
          setMapProject,
          setVintageProject,
          setMotionProject,
          setScreenshotProject,
        ]) {
          set(setFolder);
        }
        return;
      }
      updateActive((current) => ({
        ...current,
        exportSettings: { ...current.exportSettings, [field]: value },
      }));
    },
    [updateActive],
  );

  const chartAnalysis = useMemo<DatasetAnalysis | null>(() => {
    if (module !== 'chart') return null;
    if (chartProject.compositionType !== 'chart') return null;
    return analyzeText(chartProject.content.rawInput, {
      chartType: chartProject.content.chartType,
      unit: chartProject.content.dataset.unit,
      source: chartProject.content.dataset.source,
    });
  }, [module, chartProject]);

  const textIssues = useMemo<TextIssue[] | null>(() => {
    if (textCardProject.compositionType !== 'text-card') return null;
    return [
      ...validateTextCard({
        content: textCardProject.content,
        layout: textCardProject.layout,
        canvas: textCardProject.canvas,
      }),
      ...presetWarnings(textCardProject.content, textCardProject.animation.preset),
    ];
  }, [textCardProject]);

  const pictureIssues = useMemo<PictureIssue[] | null>(() => {
    if (pictureProject.compositionType !== 'picture') return null;
    return [
      ...validatePicture({
        content: pictureProject.content,
        canvas: pictureProject.canvas,
        assets: pictureProject.assets,
      }),
      ...treatmentIssues(pictureProject.content.treatments),
    ];
  }, [pictureProject]);

  const articleIssues = useMemo<ArticleIssue[] | null>(() => {
    if (articleProject.compositionType !== 'article') return null;
    return validateArticle({
      content: articleProject.content,
      canvas: articleProject.canvas,
      assets: articleProject.assets,
      animation: articleProject.animation,
    });
  }, [articleProject]);

  const mapIssues = useMemo<MapIssue[] | null>(() => {
    if (mapProject.compositionType !== 'map') return null;
    return validateMap({
      content: mapProject.content,
      animation: mapProject.animation,
      canvas: mapProject.canvas,
      assets: mapProject.assets,
    });
  }, [mapProject]);

  const vintageIssues = useMemo<VintageIssue[] | null>(() => {
    if (vintageProject.compositionType !== 'vintage') return null;
    return validateVintage({
      content: vintageProject.content,
      animation: vintageProject.animation,
      canvas: vintageProject.canvas,
      assets: vintageProject.assets,
    });
  }, [vintageProject]);

  const project =
    module === 'text-card'
      ? textCardProject
      : module === 'picture'
        ? pictureProject
        : module === 'article'
          ? articleProject
          : module === 'timeline'
            ? timelineProject
            : module === 'map'
              ? mapProject
              : module === 'vintage'
                ? vintageProject
                : module === 'motion'
                  ? motionProject
                  : module === 'screenshot'
                    ? screenshotProject
                    : module === 'matchcut'
                      ? matchCutProject
                      : chartProject;

  const resolvedProject = useMemo<Project>(() => {
    if (project.compositionType !== 'chart' || chartAnalysis === null) return project;
    return { ...project, content: { ...project.content, dataset: chartAnalysis.dataset } };
  }, [project, chartAnalysis]);

  const value = useMemo<WorkspaceValue>(
    () => ({
      view,
      module,
      project: resolvedProject,
      chartAnalysis,
      textIssues,
      pictureIssues,
      articleIssues,
      mapIssues,
      vintageIssues,
      articleTool,
      selectedAnnotationId,
      selectView,
      selectModule,
      openProject,
      applyTheme,
      applyFontPair,
      updateBackground,
      setDurationInFrames,
      setDurationKeepTiming,
      updateChartContent,
      setChartInput,
      updateTextCardContent,
      updateTextCardLayout,
      setTextCardAnimation,
      importPictureAsset,
      relinkPictureAsset,
      clearPictureAsset,
      updatePictureTreatments,
      setPictureTreatmentKeyframes,
      setPictureFocalPoint,
      setPictureAnimation,
      setPicturePreset,
      updatePictureKeyframe,
      addPictureIntermediate,
      removePictureIntermediate,
      updateArticleContent,
      importArticleAsset,
      relinkArticleAsset,
      clearArticleAsset,
      setArticleAnimation,
      setArticlePreset,
      updateArticleKeyframe,
      addArticleIntermediate,
      removeArticleIntermediate,
      setArticleTool,
      selectAnnotation,
      addAnnotation,
      updateAnnotation,
      removeAnnotation,
      addChartAnnotation,
      updateChartAnnotation,
      removeChartAnnotation,
      setTimelineContent,
      setTimelineAnimation,
      setTimelineEntries,
      updateMapContent,
      updateMap,
      updateVintage,
      updateMapStyle,
      applyMapStory,
      updateMotion,
      updateTimeline,
      updateScreenshot,
      updateMatchCut,
      setMapAnimation,
      importMapReliefAsset,
      clearMapReliefAsset,
      updateVintageContent,
      updateVintageLook,
      setVintageAnimation,
      importVintageAsset,
      clearVintageAsset,
      setTiming,
      setHoldFrames,
      setExportField,
    }),
    [
      view,
      module,
      resolvedProject,
      chartAnalysis,
      textIssues,
      pictureIssues,
      articleIssues,
      mapIssues,
      vintageIssues,
      articleTool,
      selectedAnnotationId,
      selectView,
      selectModule,
      openProject,
      applyTheme,
      applyFontPair,
      updateBackground,
      setDurationInFrames,
      setDurationKeepTiming,
      updateChartContent,
      setChartInput,
      updateTextCardContent,
      updateTextCardLayout,
      setTextCardAnimation,
      importPictureAsset,
      relinkPictureAsset,
      clearPictureAsset,
      updatePictureTreatments,
      setPictureTreatmentKeyframes,
      setPictureFocalPoint,
      setPictureAnimation,
      setPicturePreset,
      updatePictureKeyframe,
      addPictureIntermediate,
      removePictureIntermediate,
      updateArticleContent,
      importArticleAsset,
      relinkArticleAsset,
      clearArticleAsset,
      setArticleAnimation,
      setArticlePreset,
      updateArticleKeyframe,
      addArticleIntermediate,
      removeArticleIntermediate,
      setArticleTool,
      selectAnnotation,
      addAnnotation,
      updateAnnotation,
      removeAnnotation,
      addChartAnnotation,
      updateChartAnnotation,
      removeChartAnnotation,
      setTimelineContent,
      setTimelineAnimation,
      setTimelineEntries,
      updateMapContent,
      updateMap,
      updateVintage,
      updateMapStyle,
      applyMapStory,
      updateMotion,
      updateTimeline,
      updateScreenshot,
      updateMatchCut,
      setMapAnimation,
      importMapReliefAsset,
      clearMapReliefAsset,
      updateVintageContent,
      updateVintageLook,
      setVintageAnimation,
      importVintageAsset,
      clearVintageAsset,
      setTiming,
      setHoldFrames,
      setExportField,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};

/** Changing colour theme keeps the font pair already chosen. */
function keepPair(current: ThemeSettings, next: ThemeSettings): ThemeSettings {
  return current.typography.pair ? { ...next, typography: current.typography } : next;
}

export function useWorkspace(): WorkspaceValue {
  const context = useContext(WorkspaceContext);
  if (context === undefined) {
    throw new Error('useWorkspace() must be used inside WorkspaceProvider');
  }
  return context;
}

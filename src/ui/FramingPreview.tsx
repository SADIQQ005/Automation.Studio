import React, { useMemo, useRef } from 'react';
import type { PictureProject } from '../core/types';
import { pictureAsset } from '../core/picture/validate';
import { resolveCamera } from '../core/picture/camera';
import { pictureFramingContext } from '../core/picture/state';
import { treatmentStyle } from '../core/picture/treatments';
import { Notice } from './primitives';

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

interface Overlay {
  key: string;
  label: string;
  left: number;
  top: number;
  width: number;
  height: number;
  dashed: boolean;
}

export const FramingPreview: React.FC<{
  project: PictureProject;
  onPickFocal: (point: { x: number; y: number }) => void;
  compact?: boolean;
}> = ({ project, onPickFocal, compact }) => {
  const boxRef = useRef<HTMLButtonElement | null>(null);
  const asset = pictureAsset(project.content, project.assets);
  const context = pictureFramingContext(project);

  const overlays = useMemo<Overlay[]>(() => {
    if (!context) return [];
    return [
      { key: 'start', label: 'Start', camera: project.content.camera.start, dashed: true },
      { key: 'end', label: 'End', camera: project.content.camera.end, dashed: false },
    ].map(({ key, label, camera, dashed }) => {
      const resolved = resolveCamera(project.content.camera, camera.frame, context);
      const visibleX = Math.min(1, project.canvas.width / resolved.rect.width);
      const visibleY = Math.min(1, project.canvas.height / resolved.rect.height);
      return {
        key,
        label,
        left: clamp01(resolved.focusX - visibleX / 2) * 100,
        top: clamp01(resolved.focusY - visibleY / 2) * 100,
        width: visibleX * 100,
        height: visibleY * 100,
        dashed,
      };
    });
  }, [context, project.canvas.width, project.canvas.height, project.content.camera]);

  if (!asset || !context) {
    return (
      <Notice>
        Import a still to see the framing preview. The safe bounds are worked out from the still and
        the frame size, so they need both.
      </Notice>
    );
  }

  const treatments = treatmentStyle(project.content.treatments);
  const pick = (event: React.MouseEvent<HTMLButtonElement>) => {
    const element = boxRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    onPickFocal({
      x: clamp01((event.clientX - rect.left) / rect.width),
      y: clamp01((event.clientY - rect.top) / rect.height),
    });
  };

  return (
    <div className="space-y-2">
      <button
        ref={boxRef}
        type="button"
        onClick={pick}
        aria-label="Set the focal point by clicking the subject in the still"
        className="relative block w-full cursor-crosshair overflow-hidden rounded-sm border border-[var(--studio-border)]"
        style={{
          aspectRatio: `${asset.width ?? project.canvas.width} / ${asset.height ?? project.canvas.height}`,
          backgroundColor: project.theme.colors.ink,
        }}
      >
        {asset.dataUrl ? (
          <img
            src={asset.dataUrl}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full select-none object-cover"
            style={{ filter: treatments.filter }}
          />
        ) : null}
        {overlays.map((overlay) => (
          <span
            key={overlay.key}
            className="pointer-events-none absolute border"
            style={{
              left: `${overlay.left}%`,
              top: `${overlay.top}%`,
              width: `${overlay.width}%`,
              height: `${overlay.height}%`,
              borderColor: overlay.dashed ? 'var(--studio-ink-muted)' : 'var(--studio-accent)',
              borderStyle: overlay.dashed ? 'dashed' : 'solid',
              boxShadow: '0 0 0 1px rgba(0,0,0,0.25)',
            }}
          >
            <span
              className="absolute left-0 top-0 px-1 font-mono text-[9px] uppercase tracking-[0.12em] text-white"
              style={{
                backgroundColor: overlay.dashed ? 'var(--studio-ink-muted)' : 'var(--studio-accent)',
              }}
            >
              {overlay.label}
            </span>
          </span>
        ))}
        <span
          className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
          style={{
            left: `${clamp01(project.content.focalPoint.x) * 100}%`,
            top: `${clamp01(project.content.focalPoint.y) * 100}%`,
            backgroundColor: 'var(--studio-accent)',
            boxShadow: '0 0 0 1px rgba(0,0,0,0.5)',
          }}
        />
      </button>
      {compact ? null : (
        <p className="text-[11px] leading-relaxed text-[var(--studio-ink-muted)]">
          Dashed outline: the start framing. Solid outline: the end framing. Both keep the still
          covering the frame, so no blank edges can appear. Click the subject to move the focal
          point; the marker shows where presets aim.
        </p>
      )}
    </div>
  );
};

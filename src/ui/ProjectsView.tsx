import React, { useRef, useState } from 'react';
import { upgradeLook } from '../core/lookUpgrade';
import { ArrowLeft, FolderOpen, Save } from 'lucide-react';
import { useWorkspace } from '../core/store';
import { COMPOSITION_LABEL, SCHEMA_VERSION } from '../core/types';
import { downloadProjectFile, deserializeProject } from '../core/persist';
import { durationInSeconds, formatSeconds } from '../core/utils';
import { DropTarget, usePageDrop } from './FileDrop';
import { Notice, PanelSection } from './primitives';

type TransferNotice = { tone: 'info' | 'error'; text: string } | null;

export const ProjectsView: React.FC = () => {
  const { project, selectView, openProject } = useWorkspace();
  const openInput = useRef<HTMLInputElement | null>(null);
  const [notice, setNotice] = useState<TransferNotice>(null);

  const handleSave = () => {
    const saved = downloadProjectFile(project);
    setNotice(
      saved.ok
        ? {
            tone: 'info',
            text: `Saved ${project.name} to your downloads folder, with every embedded asset inside the file.`,
          }
        : { tone: 'error', text: saved.problem },
    );
  };

  const handleOpen = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const opened = deserializeProject(text);
      if (!opened.ok) {
        setNotice({
          tone: 'error',
          text: `${file.name} could not be opened: ${opened.problems.join(' ')}`,
        });
        return;
      }
      // Older files open in the Marginal Notes look; colours chosen by hand are kept.
      openProject(upgradeLook(opened.project));
      setNotice({
        tone: 'info',
        text:
          opened.migratedFrom !== null
            ? `Opened ${opened.project.name} from ${file.name}, migrated from schema v${opened.migratedFrom} to v${SCHEMA_VERSION}.`
            : `Opened ${opened.project.name} from ${file.name}.`,
      });
    } catch (error) {
      setNotice({
        tone: 'error',
        text: `${file.name} could not be read: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  };  // A project file dropped anywhere on this page opens it.
  const projectDrop = usePageDrop({ accept: '.json,application/json', label: 'Drop a project file anywhere to open it', onFiles: (files) => void handleOpen(files[0]) });


  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-y-auto bg-[var(--studio-bg)]">
      <div className="flex items-center gap-3 border-b border-[var(--studio-border)] bg-[var(--studio-surface)] px-6 py-3">
        <button
          type="button"
          onClick={() => selectView('editor')}
          className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
        >
          <ArrowLeft size={14} strokeWidth={2} />
          Back to editor
        </button>
        <h2 className="text-[13px] font-semibold text-[var(--studio-ink)]">Projects</h2>
        <span className="ml-auto font-mono text-[11px] text-[var(--studio-ink-muted)]">
          schema v{SCHEMA_VERSION}
        </span>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_352px]">
        <div className="border-r border-[var(--studio-border)] p-6">
          <input
            ref={openInput}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(event) => {
              void handleOpen(event.target.files?.[0]);
              event.target.value = '';
            }}
          />

          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="text-[11px] uppercase tracking-[0.14em] text-[var(--studio-ink-muted)]">
                <th className="border-b border-[var(--studio-border)] pb-2 font-semibold">Project</th>
                <th className="border-b border-[var(--studio-border)] pb-2 font-semibold">Type</th>
                <th className="border-b border-[var(--studio-border)] pb-2 font-semibold">Canvas</th>
                <th className="border-b border-[var(--studio-border)] pb-2 font-semibold">FPS</th>
                <th className="border-b border-[var(--studio-border)] pb-2 font-semibold">Frames</th>
                <th className="border-b border-[var(--studio-border)] pb-2 font-semibold">Length</th>
                <th className="border-b border-[var(--studio-border)] pb-2 font-semibold">Theme</th>
                <th className="border-b border-[var(--studio-border)] pb-2 font-semibold">File</th>
              </tr>
            </thead>
            <tbody className="text-[13px] text-[var(--studio-ink)]">
              <tr>
                <td className="border-b border-[var(--studio-border)] py-3">
                  <div className="font-medium">{project.name}</div>
                  <div className="font-mono text-[11px] text-[var(--studio-ink-muted)]">
                    {project.id}
                  </div>
                </td>
                <td className="border-b border-[var(--studio-border)] py-3">
                  {COMPOSITION_LABEL[project.compositionType]}
                </td>
                <td className="border-b border-[var(--studio-border)] py-3 font-mono text-[12px]">
                  {project.canvas.width}×{project.canvas.height}
                </td>
                <td className="border-b border-[var(--studio-border)] py-3 font-mono text-[12px]">
                  {project.canvas.fps}
                </td>
                <td className="border-b border-[var(--studio-border)] py-3 font-mono text-[12px]">
                  {project.canvas.durationInFrames}
                </td>
                <td className="border-b border-[var(--studio-border)] py-3 font-mono text-[12px]">
                  {formatSeconds(durationInSeconds(project.canvas))}
                </td>
                <td className="border-b border-[var(--studio-border)] py-3">{project.theme.name}</td>
                <td className="border-b border-[var(--studio-border)] py-3">
                  <button
                    type="button"
                    onClick={handleSave}
                    className="flex items-center gap-1.5 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2.5 py-1.5 text-[11px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]"
                  >
                    <Save size={12} strokeWidth={2} />
                    Save
                  </button>
                </td>
              </tr>
            </tbody>
          </table>

          {projectDrop}
          <div className="mt-4 flex items-center gap-3">
            <DropTarget accept=".json,application/json" onFiles={(files) => void handleOpen(files[0])} label="Drop to open this project" hint={false}>
              <button
                type="button"
                onClick={() => openInput.current?.click()}
                className="flex items-center gap-1.5 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]"
              >
                <FolderOpen size={13} strokeWidth={2} />
                Open project file…
              </button>
            </DropTarget>
            <span className="text-[11px] text-[var(--studio-ink-muted)]">
              Opens a <span className="font-mono">.automation.json</span> file saved earlier — or drag one anywhere onto this page.
            </span>
          </div>

          <div className="mt-6 max-w-[720px] space-y-3">
            {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
            <Notice>
              Save writes one portable project file — schema, settings and every embedded image,
              including re-typeset page pixels — to your downloads folder. Opening a file replaces
              the project in the editor, so save first if you want to keep the current one. Nothing
              is uploaded anywhere; files stay on this machine.
            </Notice>
            <Notice>
              Files from a newer editor version are refused with a message instead of opening
              broken, and older versions are migrated on open whenever a migration exists for them.
            </Notice>
            <Notice>
              The render pipeline already reads the current project: the render props download
              writes this exact model to <span className="font-mono">render-props.json</span>, which
              the Remotion CLI passes back into the composition.
            </Notice>
          </div>
        </div>

        <aside className="bg-[var(--studio-surface)]">
          <PanelSection title="On-disk layout" hint="Project files">
            <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-[var(--studio-ink-muted)]">
              {`project.automation.json
├── schemaVersion  format of the file
├── project data   canvas, theme, content
└── assets         embedded data URLs`}
            </pre>
          </PanelSection>
          <PanelSection title="Migration" hint="schemaVersion">
            <Notice>
              Every project carries a schema version. When the format changes, a migration runs
              against the stored file on open instead of silently dropping unknown fields.
            </Notice>
          </PanelSection>
        </aside>
      </div>
    </div>
  );
};

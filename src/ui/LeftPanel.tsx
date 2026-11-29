import { DropTarget } from './FileDrop';
import React, { useMemo, useRef, useState } from 'react';
import { useWorkspace } from '../core/store';
import type {
  ArticleProject,
  ChartProject,
  CompositionType,
  DataSourceKind,
  PictureProject,
  PieTotalStyle,
  TextCardProject,
  TextCardSectionStyle,
  TextCardForm,
  TextPartKind,
} from '../core/types';
import { SAMPLE_PROJECTS } from '../core/project';
import { FONT_OPTIONS } from '../core/fonts';
import { TEXT_CARD_FORM_OPTIONS, sectionsForForm } from '../core/text/form';
import {
  sectionColorFor,
  sectionSizeFor,
  sectionTrackingFor,
  sectionWeightFor,
} from '../core/text/style';
import type { DatasetAnalysis } from '../core/chart/validate';
import { pictureAsset } from '../core/picture/validate';
import {
  EMBED_LONG_EDGE_FACTOR,
  fileMimeType,
  importPictureFile,
  type ImportedPicture,
} from '../core/picture/importImage';
import { defaultTreatments, activeTreatmentLabels, TREATMENT_FIELDS } from '../core/picture/treatments';
import { articleAsset } from '../core/article/validate';
import {
  importDocumentFile,
  importPdfPage,
  inspectPdf,
  type ImportDocumentResult,
  type ImportedDocument,
} from '../core/article/import';
import { IssueList, countIssues } from './IssueList';
import { FramingPreview } from './FramingPreview';
import { TimelineMaterial } from './TimelineEditor';
import {
  MapCalloutsEditor,
  MapDataEditor,
  MapHighlightsEditor,
  MapMarkersEditor,
  MapMaterial,
  MapRoutesEditor,
} from './MapEditor';
import { VintageMaterial } from './VintageEditor';
import { MapStoryPanel } from './MapStoryEditor';
import { MapBadgeAssetsPanel, MapBadgesEditor, MapConnectorsEditor } from './MapBadgesEditor';
import { MapErasEditor, MapShapesEditor } from './MapShapesEditor';
import { MotionAssetsPanel, MotionElementsPanel, MotionStoryPanel } from './MotionEditor';
import { ScreenshotMaterial } from './ScreenshotEditor';
import { MatchCutMaterial } from './MatchCutEditor';
import { ChartMomentsPanel } from './ChartLookEditor';
import {
  ColorField,
  KeyValue,
  Notice,
  NumberField,
  PanelSection,
  SegmentedControl,
  SelectField,
  SliderField,
  TextAreaField,
  TextField,
  ToggleRow,
} from './primitives';

const MAX_CSV_BYTES = 5 * 1024 * 1024;


const DataTable: React.FC<{ project: ChartProject }> = ({ project }) => {
  const { dataset } = project.content;
  if (dataset.categories.length === 0 || dataset.series.length === 0) {
    return <Notice>No table to show yet.</Notice>;
  }

  return (
    <div className="max-h-[280px] overflow-auto rounded-sm border border-[var(--studio-border)]">
      <table className="w-full border-collapse text-left font-mono text-[11px]">
        <thead>
          <tr className="bg-[var(--studio-bg)] text-[var(--studio-ink-muted)]">
            <th className="sticky top-0 border-b border-[var(--studio-border)] bg-[var(--studio-bg)] px-2 py-1.5 font-medium">
              Category
            </th>
            {dataset.series.map((series) => (
              <th
                key={series.name}
                className="sticky top-0 border-b border-l border-[var(--studio-border)] bg-[var(--studio-bg)] px-1.5 py-1.5 text-right font-medium"
              >
                {series.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dataset.categories.map((category, index) => (
            <tr key={`${category}-${index}`}>
              <td className="border-b border-[var(--studio-border)] px-2 py-1.5 text-[var(--studio-ink)]">
                {category}
              </td>
              {dataset.series.map((series) => {
                const value = series.values[index];
                return (
                  <td
                    key={`${series.name}-${index}`}
                    className="border-b border-l border-[var(--studio-border)] px-1.5 py-1.5 text-right text-[var(--studio-ink-muted)]"
                  >
                    {value === null || value === undefined ? '—' : value}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const SourcePanel: React.FC<{
  project: ChartProject;
  analysis: DatasetAnalysis | null;
}> = ({ project, analysis }) => {
  const { setChartInput, updateChartContent } = useWorkspace();
  const { content } = project;
  const [tab, setTab] = useState<DataSourceKind>(content.dataset.source.kind);
  const [csvName, setCsvName] = useState(
    content.dataset.source.kind === 'csv' ? content.dataset.source.label : '',
  );
  const [importError, setImportError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    if (file.size > MAX_CSV_BYTES) {
      setImportError(
        `${file.name} is ${(file.size / 1024 / 1024).toFixed(1)} MB. Imports are limited to 5 MB in the browser; split the file or paste the rows you need.`,
      );
      return;
    }
    const text = await file.text();
    if (text.trim().length === 0) {
      setImportError(`${file.name} is empty.`);
      return;
    }
    setCsvName(file.name);
    setChartInput(text, { kind: 'csv', label: file.name });
  };

  return (
    <div className="space-y-4">
      <SegmentedControl
        label="Chart type"
        value={content.chartType}
        options={[
          { value: 'line', label: 'Line' },
          { value: 'bar', label: 'Bar' },
          { value: 'pie', label: 'Pie' },
        ]}
        onChange={(chartType) =>
          updateChartContent({
            chartType,
            highlightCategory: chartType === 'line' ? null : content.highlightCategory,
          })
        }
      />

      <SegmentedControl
        label="Data source"
        value={tab}
        options={[
          { value: 'pasted', label: 'Paste' },
          { value: 'csv', label: 'CSV file' },
          { value: 'sample', label: 'Sample' },
        ]}
        onChange={setTab}
      />

      {tab === 'pasted' ? (
        <TextAreaField
          label="Table"
          value={content.rawInput}
          rows={10}
          onChange={(text) => setChartInput(text, { kind: 'pasted', label: 'Pasted table' })}
          hint="First row names each series. First column holds the category for each row. Commas, tabs or semicolons all work."
        />
      ) : null}

      {tab === 'csv' ? (
        <div className="space-y-3">
          <input
            ref={fileInput}
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/plain"
            className="hidden"
            onChange={(event) => {
              void handleFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <DropTarget accept=".csv,.tsv,.txt,text/csv,text/plain" onFiles={(files) => void handleFile(files[0])} label="Drop the CSV file">
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="w-full rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]"
            >
              Choose a CSV file
            </button>
          </DropTarget>
          <KeyValue
            label="Loaded"
            value={content.dataset.source.kind === 'csv' ? csvName || 'csv file' : 'none'}
          />
          <Notice>
            Files are read in this browser and never uploaded. Values stay in memory only; nothing
            is written to disk until you export.
          </Notice>
          {importError ? <Notice tone="error">{importError}</Notice> : null}
        </div>
      ) : null}

      {tab === 'sample' ? (
        <div className="space-y-3">
          <Notice tone="pending">
            Sample data is a placeholder for testing the chart, not a historical claim. Replacing it
            with your own values is expected.
          </Notice>
          <button
            type="button"
            onClick={() =>
              setChartInput(SAMPLE_PROJECTS[content.chartType].content.rawInput, {
                kind: 'sample',
                label: 'Sample dataset',
              })
            }
            className="w-full rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]"
          >
            {`Load the ${content.chartType} sample dataset`}
          </button>
        </div>
      ) : null}

      {analysis !== null && analysis.issues.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between text-[11px] uppercase tracking-[0.14em] text-[var(--studio-ink-muted)]">
            <span>Validation</span>
            <span>
              {countIssues(analysis.issues, 'error')} errors ·{' '}
              {countIssues(analysis.issues, 'warning')} warnings
            </span>
          </div>
          <IssueList issues={analysis.issues} />
        </div>
      ) : null}
    </div>
  );
};

const ChartMaterial: React.FC<{
  project: ChartProject;
  analysis: DatasetAnalysis | null;
}> = ({ project, analysis }) => {
  const { updateChartContent } = useWorkspace();
  const { content } = project;
  const dataset = content.dataset;

  const categoryOptions = useMemo(
    () => [
      { value: '', label: 'None' },
      ...dataset.categories.map((category) => ({ value: category, label: category })),
    ],
    [dataset.categories],
  );

  const pieTotal = content.pieTotal;
  const updatePieTotal = (patch: Partial<PieTotalStyle>) => {
    updateChartContent({ pieTotal: { ...pieTotal, ...patch } });
  };

  return (
    <div className="space-y-5">
      <SourcePanel project={project} analysis={analysis} />

      <div className="space-y-1">
        <TextField
          label="Title"
          value={content.title}
          onChange={(title) => updateChartContent({ title })}
        />
        <TextField
          label="Subtitle"
          value={content.subtitle}
          onChange={(subtitle) => updateChartContent({ subtitle })}
        />
        <TextField
          label="Unit"
          value={dataset.unit}
          onChange={(unit) => updateChartContent({ dataset: { ...dataset, unit } })}
        />
        {content.chartType !== 'pie' ? (
          <TextField
            label="X axis label"
            value={content.xAxisLabel}
            onChange={(xAxisLabel) => updateChartContent({ xAxisLabel })}
          />
        ) : null}
        {content.chartType === 'bar' ? (
          <SegmentedControl
            label="Bar orientation"
            value={content.barOrientation}
            options={[
              { value: 'vertical', label: 'Vertical' },
              { value: 'horizontal', label: 'Horizontal' },
            ]}
            onChange={(barOrientation) =>
              updateChartContent({
                barOrientation: barOrientation as 'vertical' | 'horizontal',
              })
            }
          />
        ) : null}
        <ToggleRow
          label="Show source"
          checked={content.showSource}
          onChange={(showSource) => updateChartContent({ showSource })}
        />
        <TextField
          label="Source"
          value={content.sourceText}
          onChange={(sourceText) => updateChartContent({ sourceText })}
        />
      </div>

      <div>
        <span className="mb-1 block text-[11px] font-medium text-[var(--studio-ink-muted)]">
          Features
        </span>
        {content.chartType !== 'pie' ? (
          <ToggleRow
            label="Gridlines"
            checked={content.showGridlines}
            onChange={(showGridlines) => updateChartContent({ showGridlines })}
          />
        ) : null}
        {content.chartType === 'line' ? (
          <>
            <SelectField
              label="Fill under line"
              value={content.areaStyle ?? 'none'}
              options={[
                { value: 'none', label: 'None' },
                { value: 'area', label: 'Area' },
                { value: 'stacked-area', label: 'Stacked area' },
              ]}
              onChange={(areaStyle) =>
                updateChartContent({
                  areaStyle: areaStyle as 'none' | 'area' | 'stacked-area',
                })
              }
            />
            <ToggleRow
              label="Point markers"
              checked={content.showMarkers}
              onChange={(showMarkers) => updateChartContent({ showMarkers })}
            />
            <ToggleRow
              label="Endpoint value labels"
              checked={content.showEndLabels}
              onChange={(showEndLabels) => updateChartContent({ showEndLabels })}
            />
          </>
        ) : null}
        {content.chartType === 'bar' || content.chartType === 'pie' ? (
          <SelectField
            label="Emphasised category"
            value={content.highlightCategory ?? ''}
            options={categoryOptions}
            onChange={(value) => updateChartContent({ highlightCategory: value === '' ? null : value })}
          />
        ) : null}
        {content.chartType === 'line' ? (
          <div className="space-y-1">
            <SelectField
              label="Callout category"
              value={content.callout?.category ?? ''}
              options={categoryOptions}
              onChange={(value) =>
                updateChartContent({
                  callout:
                    value === '' ? null : { category: value, text: content.callout?.text ?? '' },
                })
              }
            />
            {content.callout !== null ? (
              <TextField
                label="Callout text"
                value={content.callout.text}
                onChange={(text) =>
                  updateChartContent({
                    callout: { category: content.callout?.category ?? '', text },
                  })
                }
              />
            ) : null}
          </div>
        ) : null}
      </div>

      {content.chartType === 'pie' ? (
        <div className="rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3">
          <span className="mb-1 block text-[11px] font-medium text-[var(--studio-ink-muted)]">
            Centre total
          </span>
          <ToggleRow
            label="Show centre total"
            checked={pieTotal.enabled}
            onChange={(enabled) => updatePieTotal({ enabled })}
          />
          {pieTotal.enabled ? (
            <>
              <TextField
                label="Label"
                value={pieTotal.label}
                onChange={(label) => updatePieTotal({ label })}
              />
              <ColorField
                label="Value colour"
                value={pieTotal.color ?? project.theme.colors.ink}
                onChange={(color) => updatePieTotal({ color })}
              />
              <ColorField
                label="Label colour"
                value={pieTotal.labelColor ?? project.theme.colors.inkMuted}
                onChange={(labelColor) => updatePieTotal({ labelColor })}
              />
              <SelectField
                label="Font"
                value={pieTotal.fontFamily}
                options={[
                  { value: '', label: 'Theme default' },
                  ...FONT_OPTIONS,
                ]}
                onChange={(fontFamily) => updatePieTotal({ fontFamily })}
              />
              <div className="grid grid-cols-2 gap-x-2">
                <NumberField
                  label="Value size"
                  value={pieTotal.fontSize}
                  min={8}
                  max={400}
                  onChange={(fontSize) => {
                    if (Number.isFinite(fontSize)) updatePieTotal({ fontSize });
                  }}
                />
                <NumberField
                  label="Value weight"
                  value={pieTotal.fontWeight}
                  min={100}
                  max={900}
                  step={10}
                  onChange={(fontWeight) => {
                    if (Number.isFinite(fontWeight)) updatePieTotal({ fontWeight });
                  }}
                />
                <NumberField
                  label="Label size"
                  value={pieTotal.labelSize}
                  min={8}
                  max={200}
                  onChange={(labelSize) => {
                    if (Number.isFinite(labelSize)) updatePieTotal({ labelSize });
                  }}
                />
                <NumberField
                  label="Label weight"
                  value={pieTotal.labelWeight}
                  min={100}
                  max={900}
                  step={10}
                  onChange={(labelWeight) => {
                    if (Number.isFinite(labelWeight)) updatePieTotal({ labelWeight });
                  }}
                />
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3">
        <KeyValue label="Categories" value={dataset.categories.length} />
        <KeyValue label="Series" value={dataset.series.length} />
        <KeyValue label="Values" value={dataset.series.reduce((sum, series) => sum + series.values.filter((value) => value !== null).length, 0)} />
        <KeyValue label="Provenance" value={dataset.source.kind} />
      </div>
    </div>
  );
};

const TextCardMaterial: React.FC<{ project: TextCardProject }> = ({ project }) => {
  const { updateTextCardContent, textIssues } = useWorkspace();
  const { content } = project;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <TextField
          label="Title"
          value={content.title}
          onChange={(title) => updateTextCardContent({ title })}
        />
        <TextField
          label="Subtitle"
          value={content.subtitle}
          onChange={(subtitle) => updateTextCardContent({ subtitle })}
        />
        <TextAreaField
          label="Description"
          value={content.body}
          rows={6}
          onChange={(body) => updateTextCardContent({ body })}
          hint="Line breaks are kept exactly as typed. Press Enter inside the text to split a line by hand."
        />
        <TextField
          label="Footnote"
          value={content.footnote}
          onChange={(footnote) => updateTextCardContent({ footnote })}
        />
        <TextAreaField
          label="Emphasised phrases"
          value={content.emphasizedPhrases.join('\n')}
          rows={3}
          onChange={(text) => updateTextCardContent({ emphasizedPhrases: text.split('\n') })}
          hint="One phrase per line. Words inside a matching phrase pick up the accent colour and a heavier weight."
        />
      </div>

      {textIssues !== null && textIssues.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between text-[11px] uppercase tracking-[0.14em] text-[var(--studio-ink-muted)]">
            <span>Validation</span>
            <span>
              {countIssues(textIssues, 'error')} errors · {countIssues(textIssues, 'warning')}{' '}
              warnings
            </span>
          </div>
          <IssueList issues={textIssues} />
        </div>
      ) : null}
    </div>
  );
};

const TEXT_SECTION_STYLE_LABELS: Record<TextPartKind, string> = {
  title: 'Title',
  subtitle: 'Subtitle',
  body: 'Description',
  footnote: 'Footnote',
};

const TEXTURE_OPTIONS = [
  { value: 'none', label: 'No texture' },
  { value: 'grain', label: 'Grainy' },
  { value: 'distressed', label: 'Distressed' },
  { value: 'stamped', label: 'Stamped' },
];

const TEXT_TRANSFORM_OPTIONS = [
  { value: 'none', label: 'Original case' },
  { value: 'uppercase', label: 'UPPERCASE' },
  { value: 'lowercase', label: 'lowercase' },
  { value: 'capitalize', label: 'Capitalized' },
];

const RULE_STYLE_OPTIONS = [
  { value: 'accent-bar', label: 'Accent bar' },
  { value: 'accent-and-line', label: 'Accent bar + hairline' },
  { value: 'double-line', label: 'Double line' },
];

const TextSectionStyleEditor: React.FC<{
  project: TextCardProject;
  kind: TextPartKind;
}> = ({ project, kind }) => {
  const { updateTextCardLayout } = useWorkspace();
  const { layout } = project;
  const override = layout.sections?.[kind];

  const setOverride = (patch: Partial<TextCardSectionStyle>) => {
    updateTextCardLayout({
      sections: {
        ...(layout.sections ?? {}),
        [kind]: { ...(override ?? {}), ...patch },
      },
    });
  };

  const fontValue = override?.fontFamily ?? layout.fontFamily;
  const fontOptions = useMemo(
    () =>
      FONT_OPTIONS.some((option) => option.value === fontValue)
        ? FONT_OPTIONS
        : [...FONT_OPTIONS, { value: fontValue, label: fontValue }],
    [fontValue],
  );

  const texture = override?.texture ?? 'none';

  return (
    <div className="rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-2.5">
      <div className="mb-2 text-[11px] font-semibold text-[var(--studio-ink)]">
        {TEXT_SECTION_STYLE_LABELS[kind]}
      </div>
      <SelectField
        label="Font family"
        value={fontValue}
        options={fontOptions}
        onChange={(fontFamily) => setOverride({ fontFamily })}
      />
      <div className="grid grid-cols-2 gap-x-2">
        <NumberField
          label="Size"
          value={sectionSizeFor(kind, layout.fontSize, override)}
          min={8}
          max={400}
          onChange={(fontSize) => setOverride({ fontSize })}
        />
        <NumberField
          label="Weight"
          value={sectionWeightFor(kind, layout.fontWeight, override)}
          min={100}
          max={900}
          step={10}
          onChange={(fontWeight) => setOverride({ fontWeight })}
        />
      </div>
      <div className="grid grid-cols-2 gap-x-2">
        <NumberField
          label="Tracking"
          value={sectionTrackingFor(layout, override)}
          min={-30}
          max={30}
          step={0.1}
          onChange={(letterSpacing) => setOverride({ letterSpacing })}
        />
        <SelectField
          label="Case"
          value={override?.textTransform ?? 'none'}
          options={TEXT_TRANSFORM_OPTIONS}
          onChange={(textTransform) =>
            setOverride({ textTransform: textTransform as TextCardSectionStyle['textTransform'] })
          }
        />
      </div>
      <ColorField
        label="Colour"
        value={sectionColorFor(kind, override, project.theme.colors)}
        onChange={(color) => setOverride({ color })}
      />
      <div className="grid grid-cols-2 gap-x-2">
        <SelectField
          label="Texture"
          value={texture}
          options={TEXTURE_OPTIONS}
          onChange={(value) =>
            setOverride({ texture: value as TextCardSectionStyle['texture'] })
          }
        />
        {texture !== 'none' ? (
          <NumberField
            label="Strength"
            value={override?.textureStrength ?? 50}
            min={0}
            max={100}
            onChange={(textureStrength) => setOverride({ textureStrength })}
          />
        ) : null}
      </div>
      <ToggleRow
        label="Italic"
        checked={override?.italic === true}
        onChange={(italic) => setOverride({ italic })}
      />
    </div>
  );
};

const TextCardLayoutControls: React.FC<{ project: TextCardProject }> = ({ project }) => {
  const { updateTextCardLayout } = useWorkspace();
  const { layout } = project;

  const fontOptions = useMemo(
    () =>
      FONT_OPTIONS.some((option) => option.value === layout.fontFamily)
        ? FONT_OPTIONS
        : [...FONT_OPTIONS, { value: layout.fontFamily, label: layout.fontFamily }],
    [layout.fontFamily],
  );

  return (
    <div className="space-y-4">
      <SelectField
        label="Card form"
        value={layout.cardForm ?? 'title-subtitle-description'}
        options={TEXT_CARD_FORM_OPTIONS}
        onChange={(value) => updateTextCardLayout({ cardForm: value as TextCardForm })}
      />

      <SelectField
        label="Font family"
        value={layout.fontFamily}
        options={fontOptions}
        onChange={(fontFamily) => updateTextCardLayout({ fontFamily })}
      />

      <div className="grid grid-cols-2 gap-x-3">
        <NumberField
          label="Font size"
          value={layout.fontSize}
          min={8}
          max={400}
          onChange={(fontSize) => updateTextCardLayout({ fontSize })}
        />
        <NumberField
          label="Font weight"
          value={layout.fontWeight}
          min={100}
          max={900}
          step={10}
          onChange={(fontWeight) => updateTextCardLayout({ fontWeight })}
        />
      </div>

      <SegmentedControl
        label="Alignment"
        value={layout.textAlign}
        options={[
          { value: 'left', label: 'Left' },
          { value: 'center', label: 'Center' },
          { value: 'right', label: 'Right' },
        ]}
        onChange={(textAlign) => updateTextCardLayout({ textAlign })}
      />

      <div className="grid grid-cols-2 gap-x-3">
        <NumberField
          label="Line height"
          value={layout.lineHeight}
          min={0.5}
          max={3}
          step={0.05}
          onChange={(lineHeight) => updateTextCardLayout({ lineHeight })}
        />
        <NumberField
          label="Letter spacing"
          value={layout.letterSpacing}
          min={-30}
          max={30}
          step={0.1}
          onChange={(letterSpacing) => updateTextCardLayout({ letterSpacing })}
        />
      </div>

      <NumberField
        label="Max width"
        value={layout.maxWidth}
        min={100}
        max={3840}
        onChange={(maxWidth) => updateTextCardLayout({ maxWidth })}
      />

      <div className="grid grid-cols-2 gap-x-3">
        <NumberField
          label="Position X"
          value={layout.offsetX}
          step={1}
          onChange={(offsetX) => updateTextCardLayout({ offsetX })}
        />
        <NumberField
          label="Position Y"
          value={layout.offsetY}
          step={1}
          onChange={(offsetY) => updateTextCardLayout({ offsetY })}
        />
      </div>

      <ColorField
        label="Background"
        value={layout.background}
        onChange={(background) => updateTextCardLayout({ background })}
      />
      <ColorField
        label="Accent"
        value={layout.accentColor}
        onChange={(accentColor) => updateTextCardLayout({ accentColor })}
      />
      <SliderField
        label="Highlight strength"
        value={layout.highlightOpacity}
        min={0}
        max={1}
        step={0.01}
        onChange={(highlightOpacity) => updateTextCardLayout({ highlightOpacity })}
        hint="How strongly the wash sits behind highlighted text"
      />

      <ToggleRow
        label="Rules and accent bar"
        checked={layout.showRules}
        onChange={(showRules) => updateTextCardLayout({ showRules })}
      />
      {layout.showRules ? (
        <SelectField
          label="Rule style"
          value={layout.ruleStyle ?? 'accent-and-line'}
          options={RULE_STYLE_OPTIONS}
          onChange={(value) =>
            updateTextCardLayout({ ruleStyle: value as TextCardProject['layout']['ruleStyle'] })
          }
        />
      ) : null}

      <div className="space-y-3 border-t border-[var(--studio-border)] pt-4">
        <div className="flex items-baseline justify-between text-[11px] uppercase tracking-[0.14em] text-[var(--studio-ink-muted)]">
          <span>Section styles</span>
          <span>{sectionsForForm(layout.cardForm).length} shown</span>
        </div>
        {sectionsForForm(layout.cardForm).map((kind) => (
          <TextSectionStyleEditor key={kind} project={project} kind={kind} />
        ))}
      </div>
    </div>
  );
};

const PictureMaterial: React.FC<{ project: PictureProject }> = ({ project }) => {
  const { importPictureAsset, relinkPictureAsset, clearPictureAsset, pictureIssues } =
    useWorkspace();
  const fileInput = useRef<HTMLInputElement | null>(null);
  const relinkInput = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [lastImport, setLastImport] = useState<ImportedPicture | null>(null);
  const [busy, setBusy] = useState(false);
  const asset = pictureAsset(project.content, project.assets);
  const needsRelink = asset !== null && !asset.dataUrl;

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    setBusy(true);
    try {
      const result = await importPictureFile(file, project.canvas);
      if (!result.ok) {
        setImportError(result.problem);
        return;
      }
      importPictureAsset(result.result.asset);
      setLastImport(result.result);
    } catch (error) {
      setImportError(
        error instanceof Error
          ? `${file.name} could not be read: ${error.message}`
          : `${file.name} could not be read.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRelink = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    setBusy(true);
    try {
      const result = await importPictureFile(file, project.canvas);
      if (!result.ok) {
        setImportError(result.problem);
        return;
      }
      relinkPictureAsset(result.result.asset);
      setLastImport(result.result);
    } catch (error) {
      setImportError(
        error instanceof Error
          ? `${file.name} could not be read: ${error.message}`
          : `${file.name} could not be read.`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,.png,.jpg,.jpeg"
        className="hidden"
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <input
        ref={relinkInput}
        type="file"
        accept="image/png,image/jpeg,.png,.jpg,.jpeg"
        className="hidden"
        onChange={(event) => {
          void handleRelink(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <DropTarget accept="image/png,image/jpeg,.png,.jpg,.jpeg" disabled={busy} onFiles={(files) => void handleFile(files[0])} label="Drop the still">
        <button
          type="button"
          disabled={busy}
          onClick={() => fileInput.current?.click()}
          className="w-full rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)] disabled:opacity-60"
        >
          {busy ? 'Reading the still…' : asset ? 'Replace the still' : 'Choose a PNG or JPEG'}
        </button>
      </DropTarget>

      {importError ? <Notice tone="error">{importError}</Notice> : null}

      {needsRelink ? (
        <Notice tone="error">
          The embedded pixels for this still are missing from the project — the preview and export
          are blocked until they are restored. Choose the original file again to relink it. The
          camera, framing and timing are kept.
          <button
            type="button"
            disabled={busy}
            onClick={() => relinkInput.current?.click()}
            className="mt-2 block w-full rounded-sm border border-[var(--studio-danger)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)] disabled:opacity-60"
          >
            Relink the still from a file
          </button>
        </Notice>
      ) : null}

      {asset ? (
        <div className="rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3">
          <KeyValue label="File" value={asset.name} />
          <KeyValue
            label="Embedded"
            value={`${asset.width ?? '?'}×${asset.height ?? '?'} ${asset.mimeType === 'image/png' ? 'PNG' : 'JPEG'}`}
          />
          {lastImport ? (
            <KeyValue
              label="Imported from"
              value={`${lastImport.sourceWidth}×${lastImport.sourceHeight}${
                lastImport.downscaled ? ' (scaled)' : ''
              }`}
            />
          ) : null}
          <KeyValue
            label="Size"
            value={`${(((asset.bytes ?? asset.dataUrl?.length ?? 0) / 1024) | 0).toLocaleString()} kB`}
          />
        </div>
      ) : (
        <Notice>
          No still yet. The image is embedded into the project file so previews and exports stay
          repeatable, and the original file is never modified or uploaded.
        </Notice>
      )}

      {lastImport?.downscaled ? (
        <Notice>
          Large sources are scaled to {EMBED_LONG_EDGE_FACTOR}× the frame's long edge when embedded.
          The camera never zooms past what the embedded pixels can carry without a warning.
        </Notice>
      ) : null}

      {asset ? (
        <button
          type="button"
          onClick={() => {
            clearPictureAsset();
            setLastImport(null);
          }}
          className="text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted hover:text-[var(--studio-ink)]"
        >
          Remove the still
        </button>
      ) : null}

      {pictureIssues !== null && pictureIssues.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between text-[11px] uppercase tracking-[0.14em] text-[var(--studio-ink-muted)]">
            <span>Validation</span>
            <span>
              {countIssues(pictureIssues, 'error')} errors · {countIssues(pictureIssues, 'warning')}{' '}
              warnings
            </span>
          </div>
          <IssueList issues={pictureIssues} />
        </div>
      ) : null}
    </div>
  );
};

const PictureFraming: React.FC<{ project: PictureProject }> = ({ project }) => {
  const { setPictureFocalPoint } = useWorkspace();
  const { focalPoint } = project.content;

  return (
    <div className="space-y-3">
      <FramingPreview project={project} onPickFocal={setPictureFocalPoint} />
      <div className="grid grid-cols-2 gap-x-3">
        <NumberField
          label="Subject X"
          value={focalPoint.x}
          min={0}
          max={1}
          step={0.01}
          onChange={(x) => setPictureFocalPoint({ x, y: focalPoint.y })}
        />
        <NumberField
          label="Subject Y"
          value={focalPoint.y}
          min={0}
          max={1}
          step={0.01}
          onChange={(y) => setPictureFocalPoint({ x: focalPoint.x, y })}
        />
      </div>
      <button
        type="button"
        onClick={() => setPictureFocalPoint({ x: 0.5, y: 0.5 })}
        className="text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted hover:text-[var(--studio-ink)]"
      >
        Reset to the centre
      </button>
    </div>
  );
};

const PictureTreatments: React.FC<{ project: PictureProject }> = ({ project }) => {
  const { updatePictureTreatments } = useWorkspace();
  const treatments = project.content.treatments;
  const active = activeTreatmentLabels(treatments);

  return (
    <div className="space-y-2">
      <Notice tone={active.length === 0 ? 'info' : 'pending'}>
        {active.length === 0
          ? 'Every treatment is off, so the still renders exactly as imported.'
          : `Active: ${active.join(', ')}. These are non-generative: colour maths, a vignette and a seeded grain, applied to the source pixels.`}
      </Notice>

      {TREATMENT_FIELDS.map((field) => (
        <SliderField
          key={field.id}
          label={field.label}
          value={treatments[field.id]}
          min={field.min}
          max={field.max}
          step={field.step}
          suffix={field.suffix}
          hint={field.hint}
          onChange={(value) => updatePictureTreatments({ [field.id]: value })}
        />
      ))}

      <button
        type="button"
        onClick={() => updatePictureTreatments(defaultTreatments())}
        className="text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted hover:text-[var(--studio-ink)]"
      >
        Switch every treatment off
      </button>

      <TreatmentKeyframes project={project} />
    </div>
  );
};

const TreatmentKeyframes: React.FC<{ project: PictureProject }> = ({ project }) => {
  const { setPictureTreatmentKeyframes } = useWorkspace();
  const keyframes = project.content.treatmentKeyframes ?? [];
  const duration = project.canvas.durationInFrames;

  const addKeyframe = () => {
    const frame = Math.round(duration / 2);
    setPictureTreatmentKeyframes([
      ...keyframes,
      { frame, ...project.content.treatments },
    ]);
  };

  const updateKeyframe = (index: number, patch: Partial<(typeof keyframes)[number]>) => {
    setPictureTreatmentKeyframes(
      keyframes.map((keyframe, i) => (i === index ? { ...keyframe, ...patch } : keyframe)),
    );
  };

  return (
    <div className="border-t border-[var(--studio-border)] pt-2">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium text-[var(--studio-ink-muted)]">
          Animate treatments over time
        </span>
        <button
          type="button"
          onClick={addKeyframe}
          className="text-[11px] text-[var(--studio-accent)] hover:underline"
        >
          {keyframes.length === 0 ? 'Add keyframe' : 'Add another'}
        </button>
      </div>
      {keyframes.length === 0 ? (
        <p className="text-[11px] leading-snug text-[var(--studio-ink-muted)]">
          Treatments are constant across the clip. Keyframes let brightness, contrast, saturation,
          vignette, grain and blur drift as the camera moves.
        </p>
      ) : null}
      {keyframes.map((keyframe, index) => (
        <div
          key={`${keyframe.frame}-${index}`}
          className="mb-2 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-2.5"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <NumberField
              label="Frame"
              value={keyframe.frame}
              min={0}
              max={duration}
              onChange={(frame) => updateKeyframe(index, { frame })}
            />
            <button
              type="button"
              aria-label="Remove this treatment keyframe"
              onClick={() =>
                setPictureTreatmentKeyframes(keyframes.filter((_, i) => i !== index))
              }
              className="mt-4 text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted hover:text-[var(--studio-danger)]"
            >
              Remove
            </button>
          </div>
          <div className="grid grid-cols-2 gap-x-3">
            {TREATMENT_FIELDS.filter(
              (field) => keyframe[field.id] !== undefined,
            ).map((field) => (
              <NumberField
                key={field.id}
                label={field.label}
                value={(keyframe[field.id] as number) ?? 0}
                min={field.min}
                max={field.max}
                step={field.step}
                onChange={(value) => updateKeyframe(index, { [field.id]: value })}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

const ArticleMaterial: React.FC<{ project: ArticleProject }> = ({ project }) => {
  const {
    importArticleAsset,
    relinkArticleAsset,
    clearArticleAsset,
    updateArticleContent,
    articleIssues,
  } = useWorkspace();
  const fileInput = useRef<HTMLInputElement | null>(null);
  const relinkInput = useRef<HTMLInputElement | null>(null);
  const modeRef = useRef<'replace' | 'relink'>('replace');
  const [importError, setImportError] = useState<string | null>(null);
  const [lastImport, setLastImport] = useState<ImportedDocument | null>(null);
  const [busy, setBusy] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfPageCount, setPdfPageCount] = useState(1);
  const [pdfPage, setPdfPage] = useState(1);
  const asset = articleAsset(project.content, project.assets);
  const needsRelink = asset !== null && !asset.dataUrl;

  const applyResult = (result: ImportDocumentResult): boolean => {
    if (!result.ok) {
      setImportError(result.problem);
      return false;
    }
    if (modeRef.current === 'relink') {
      relinkArticleAsset(result.result.asset);
    } else {
      importArticleAsset(result.result.asset);
    }
    setLastImport(result.result);
    return true;
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    setBusy(true);
    try {
      if (fileMimeType(file) === 'application/pdf') {
        const inspected = await inspectPdf(file);
        if (!inspected.ok) {
          setImportError(inspected.problem);
          return;
        }
        setPdfFile(file);
        setPdfPageCount(inspected.pageCount);
        setPdfPage(1);
        applyResult(await importPdfPage(file, project.canvas, 1));
      } else {
        setPdfFile(null);
        setPdfPageCount(1);
        applyResult(await importDocumentFile(file, project.canvas));
      }
    } catch (error) {
      setImportError(
        error instanceof Error
          ? `${file.name} could not be read: ${error.message}`
          : `${file.name} could not be read.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePdfPage = async () => {
    if (!pdfFile) return;
    setImportError(null);
    setBusy(true);
    try {
      applyResult(await importPdfPage(pdfFile, project.canvas, pdfPage));
    } catch (error) {
      setImportError(
        error instanceof Error
          ? `Page ${pdfPage} could not be read: ${error.message}`
          : `Page ${pdfPage} could not be read.`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInput}
        type="file"
        accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
        className="hidden"
        onChange={(event) => {
          modeRef.current = 'replace';
          void handleFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <input
        ref={relinkInput}
        type="file"
        accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
        className="hidden"
        onChange={(event) => {
          modeRef.current = 'relink';
          void handleFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <DropTarget
        accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
        disabled={busy}
        onFiles={(files) => {
          modeRef.current = 'replace';
          void handleFile(files[0]);
        }}
        label="Drop the page"
      >
      <button
        type="button"
        disabled={busy}
        onClick={() => fileInput.current?.click()}
        className="w-full rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)] disabled:opacity-60"
      >
        {busy
          ? 'Reading the document…'
          : asset
            ? 'Replace the page'
            : 'Choose a PNG, JPEG or PDF'}
      </button>
      </DropTarget>

      {needsRelink ? (
        <Notice tone="error">
          The embedded pixels for this page are missing from the project — the preview and export
          are blocked until they are restored. Choose the original file again to relink it,
          including the PDF it came from. Marks, camera and timing are kept.
          <button
            type="button"
            disabled={busy}
            onClick={() => relinkInput.current?.click()}
            className="mt-2 block w-full rounded-sm border border-[var(--studio-danger)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)] disabled:opacity-60"
          >
            Relink the page from a file
          </button>
        </Notice>
      ) : null}

      {pdfFile ? (
        <div className="rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3">
          <KeyValue label="PDF" value={pdfFile.name} />
          <KeyValue label="Pages" value={pdfPageCount} />
          <div className="mt-2 grid grid-cols-2 items-end gap-x-3">
            <NumberField
              label="Page"
              value={pdfPage}
              min={1}
              max={pdfPageCount}
              onChange={setPdfPage}
            />
            <button
              type="button"
              disabled={busy || pdfPage === lastImport?.pageNumber}
              onClick={() => void handlePdfPage()}
              className="h-[34px] rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)] disabled:opacity-60"
            >
              Import this page
            </button>
          </div>
        </div>
      ) : null}

      {importError ? <Notice tone="error">{importError}</Notice> : null}

      <SegmentedControl
        label="Page rendering"
        value={project.content.layoutMode}
        options={[
          { value: 'source-image', label: 'Source page' },
          { value: 're-typeset', label: 'Re-typeset' },
        ]}
        onChange={(layoutMode) => updateArticleContent({ layoutMode })}
      />

      {project.content.layoutMode === 're-typeset' ? (
        <TextAreaField
          label="Text"
          value={project.content.sourceText}
          rows={10}
          onChange={(sourceText) => updateArticleContent({ sourceText })}
          hint="Only what you type or edit here is typeset into the frame. Nothing is transcribed or rewritten from the imported page — switching back to Source page shows the original pixels again."
        />
      ) : null}

      {asset ? (
        <div className="rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3">
          <KeyValue label="File" value={asset.name} />
          <KeyValue
            label="Embedded"
            value={`${asset.width ?? '?'}×${asset.height ?? '?'} ${asset.mimeType === 'image/png' ? 'PNG' : 'JPEG'}`}
          />
          {lastImport ? (
            <KeyValue
              label="Imported from"
              value={
                asset.kind === 'pdf-page'
                  ? `page ${lastImport.pageNumber} of ${lastImport.pageCount}${
                      lastImport.downscaled ? ' (scaled)' : ''
                    }`
                  : `${lastImport.sourceWidth}×${lastImport.sourceHeight}${
                      lastImport.downscaled ? ' (scaled)' : ''
                    }`
              }
            />
          ) : null}
          <KeyValue
            label="Size"
            value={`${(((asset.bytes ?? asset.dataUrl?.length ?? 0) / 1024) | 0).toLocaleString()} kB`}
          />
        </div>
      ) : project.content.layoutMode === 'source-image' ? (
        <Notice>
          No page yet. Import a PNG or JPEG, or pick a page from a PDF — it is embedded into the
          project file so previews and exports stay repeatable, and the original file is never
          modified or uploaded.
        </Notice>
      ) : null}

      {lastImport?.downscaled ? (
        <Notice>
          Large sources are scaled to {EMBED_LONG_EDGE_FACTOR}× the frame's long edge when embedded.
          The camera never zooms past what the embedded pixels can carry without a warning.
        </Notice>
      ) : null}

      {asset ? (
        <button
          type="button"
          onClick={() => {
            clearArticleAsset();
            setLastImport(null);
          }}
          className="text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted hover:text-[var(--studio-ink)]"
        >
          Remove the page
        </button>
      ) : null}

      {articleIssues !== null && articleIssues.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between text-[11px] uppercase tracking-[0.14em] text-[var(--studio-ink-muted)]">
            <span>Validation</span>
            <span>
              {countIssues(articleIssues, 'error')} errors · {countIssues(articleIssues, 'warning')}{' '}
              warnings
            </span>
          </div>
          <IssueList issues={articleIssues} />
        </div>
      ) : null}
    </div>
  );
};

export const LeftPanel: React.FC = () => {
  const { module, project, chartAnalysis } = useWorkspace();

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
  const isEditable =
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

  return (
    <aside className="flex w-[340px] shrink-0 flex-col overflow-y-auto border-r border-[var(--studio-border)] bg-[var(--studio-surface)]">
      {isMotionModule ? (
        // On the Edit page the beats come first, with Build right under them; pictures and elements follow.
        <PanelSection title="Beats" hint="Follow the narration">
          <MotionStoryPanel project={project} />
        </PanelSection>
      ) : null}
      <PanelSection title={isMotionModule ? 'Pictures' : 'Input material'} hint={isMotionModule ? `${project.assets.filter((asset) => asset.kind === 'image').length} added` : isEditable ? 'Editable' : 'Empty'}>
        {isChartModule ? (
          <ChartMaterial project={project} analysis={chartAnalysis} />
        ) : isTextCardModule ? (
          <TextCardMaterial project={project} />
        ) : isPictureModule ? (
          <PictureMaterial project={project} />
        ) : isArticleModule ? (
          <ArticleMaterial project={project} />
        ) : isTimelineModule ? (
          <TimelineMaterial project={project} />
        ) : isMapModule ? (
          <MapMaterial project={project} />
        ) : isVintageModule ? (
          <VintageMaterial project={project} />
        ) : isMotionModule ? (
          <MotionAssetsPanel project={project} />
        ) : isScreenshotModule ? (
          <ScreenshotMaterial project={project} />
        ) : isMatchCutModule ? (
          <MatchCutMaterial project={project} />
        ) : (
          <Notice>This module has no editable material.</Notice>
        )}
      </PanelSection>

      {isMotionModule ? (
        <>
          <PanelSection title="Elements" hint={`${project.content.elements.length} on screen`}>
            <MotionElementsPanel project={project} />
          </PanelSection>
        </>
      ) : null}

      {isMapModule ? (
        <>
          <PanelSection title="Story (follow the narration)" hint={`${project.content.story?.steps.length ?? 0} steps`}>
            <MapStoryPanel project={project} />
          </PanelSection>
          <PanelSection
            title="Badge pictures"
            hint={(() => {
              const count = new Set((project.content.badges ?? []).map((badge) => `${badge.kind}:${badge.slug}`)).size;
              return count === 0 ? 'By name' : `${count} requested`;
            })()}
          >
            <MapBadgeAssetsPanel project={project} />
          </PanelSection>
          <PanelSection title="Historical borders" hint={`${project.content.eras?.length ?? 0} imported`}>
            <MapErasEditor project={project} />
          </PanelSection>
          {/* The story makes these; editing them by hand is optional, so they stay folded away. */}
          <details className="border-b border-[var(--studio-border)]">
            <summary className="cursor-pointer px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--studio-ink-muted)]">
              Edit by hand — highlights, badges, links, areas, routes, markers, callouts, data
            </summary>
          <PanelSection
            title="Highlights"
            hint={`${project.content.highlights.length} ${project.content.highlights.length === 1 ? 'group' : 'groups'}`}
          >
            <MapHighlightsEditor project={project} />
          </PanelSection>
          <PanelSection title="Badges" hint={`${project.content.badges?.length ?? 0} placed`}>
            <MapBadgesEditor project={project} />
          </PanelSection>
          <PanelSection title="Links between badges" hint={`${project.content.connectors?.length ?? 0} drawn`}>
            <MapConnectorsEditor project={project} />
          </PanelSection>
          <PanelSection title="Areas, lines and rings" hint={`${project.content.shapes?.length ?? 0} drawn`}>
            <MapShapesEditor project={project} />
          </PanelSection>
          <PanelSection title="Routes" hint={`${project.content.routes.length} drawn`}>
            <MapRoutesEditor project={project} />
          </PanelSection>
          <PanelSection title="Markers" hint={`${project.content.markers.length} placed`}>
            <MapMarkersEditor project={project} />
          </PanelSection>
          <PanelSection title="Callouts" hint={`${project.content.callouts?.length ?? 0} placed`}>
            <MapCalloutsEditor project={project} />
          </PanelSection>
          <PanelSection title="Data map" hint={project.content.choropleth.enabled ? 'On' : 'Off'}>
            <MapDataEditor project={project} />
          </PanelSection>
          </details>
        </>
      ) : null}

      {isPictureModule ? (
        <PanelSection title="Framing" hint="Safe bounds">
          <PictureFraming project={project} />
        </PanelSection>
      ) : null}

      {isTextCardModule ? (
        <PanelSection title="Typography" hint="Layout">
          <TextCardLayoutControls project={project} />
        </PanelSection>
      ) : null}

      {isPictureModule ? (
        <PanelSection
          title="Image treatments"
          hint={activeTreatmentLabels(project.content.treatments).length === 0 ? 'Off' : 'On'}
        >
          <PictureTreatments project={project} />
        </PanelSection>
      ) : null}

      {isChartModule ? (
        <PanelSection title="Moments (point things out)" hint={`${(project.content.moments ?? []).length} moments`}>
          <ChartMomentsPanel project={project} />
        </PanelSection>
      ) : null}

      {isChartModule ? (
        <PanelSection title="Data table" hint="Parsed">
          <DataTable project={project} />
        </PanelSection>
      ) : null}

      <PanelSection
        title="Assets"
        hint={project.assets.length === 0 ? 'None' : `${project.assets.length} linked`}
      >
        {project.assets.length === 0 ? (
          <Notice>
            This project has no linked source assets yet. Import a page, still or dataset to link
            one.
          </Notice>
        ) : (
          <div className="space-y-3">
            {project.assets.map((asset) => (
              <div key={asset.id}>
                <KeyValue label="Asset" value={asset.name} />
                <KeyValue label="Kind" value={asset.kind} />
                <KeyValue
                  label="Pixels"
                  value={asset.width && asset.height ? `${asset.width}×${asset.height}` : 'unknown'}
                />
                <KeyValue label="Stored as" value={asset.dataUrl ? 'embedded data' : 'reference only'} />
              </div>
            ))}
          </div>
        )}
      </PanelSection>
    </aside>
  );
};

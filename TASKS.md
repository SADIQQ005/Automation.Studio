# TASKS

Phase-by-phase checklist for the Documentary Motion Studio MVP.
The full specification lives in `PROJECT_SPEC.md`.

Current status: **Phase 8 complete** (Map Animation Studio).

Work on one phase at a time and verify it before starting the next.

---

## Phase 0 — Repository inspection — DONE

- [x] Inspect existing project structure
- [x] Record Node and npm versions (Node 24.20.0, npm 11.19.0)
- [x] Record existing dependencies and build/test commands
- [x] Identify existing chart and rendering functionality
- [x] Confirm whether a render pipeline works in this environment
- [x] Document findings and propose the smallest viable first implementation

Findings:

- The repository held a generic Portuguese "Economic BI" dashboard shell with decorative
  placeholder charts and a leftover `out/video.mp4`. None of it matched this specification.
- Remotion was already scaffolded (`src/engine/index.ts` + an `EditorialTitle` composition),
  and the Remotion CLI can render, so no scaffold rewrite was needed.
- TypeScript 7 is installed. It removed the `esModuleInterop` and `baseUrl` compiler options,
  so `tsconfig.json` had to be corrected before anything would compile.
- Rendering failed in Remotion's default `chrome-headless-shell` mode and had to be
  diagnosed before Phase 1 could be declared complete. See `README.md` for the cause.

---

## Phase 1 — App shell and rendering proof — DONE

- [x] Create or adapt the Vite React TypeScript project
- [x] Set up the Remotion composition entry point
- [x] Create the application shell
- [x] Create one simple sample chart
- [x] Render a short MP4 locally
- [x] Verify the resulting file and report its actual path

Delivered:

- Three-column workspace (left input, centre preview, right appearance/animation/export)
  with a timeline under the preview, plus Projects and Themes views.
- Versioned project model using a discriminated union, four theme configurations, and a
  shared frame-based animation engine.
- `SampleLineChart` composition: multi-series SVG line chart with D3 scales, progressive
  path reveal, animated endpoint markers, and value labels.
- Real render: `out/sample-line-chart.mp4`, 1920x1080 H.264, 30 fps, 5.00 s.
- `npm run check:render` smoke check that decodes frames from the MP4 and asserts that the
  chart is drawn, animates, and fills a sensible area of the canvas.

Known limitations carried into Phase 2:

- Only the line chart renders. Bar and pie chart types are selectable in the data model but
  deliberately show an "arrives in Phase 2" message rather than a fake chart.
- No CSV import, no pasteable data entry, no dataset validation.
- In-app render job via the local render server (`server/`, `/api/render`). Export controls let
  you choose filename/output directory, start the render, see progress, cancel, and reveal the
  result. The manual CLI command and `render-props.json` download remain for static builds and CI.
- Projects and Themes views are read-only summaries. Saving and reopening projects is Phase 6
  (delivered there: Save/Open lives in the Projects view).
- `index.html` still loads Inter from Google Fonts, which is a network dependency at render
  time. Self-hosted bundled fonts are Phase 3 work.
- Validation and parsing are handled by the chart validators and schemas (Zod and Papa Parse
  are in use where appropriate); Zustand is intentionally not yet wired in.

---

## Phase 2 — Chart Studio — DONE

- [x] Add pasteable data input
- [x] Add CSV import
- [x] Normalise imported data into the shared internal representation
- [x] Validate missing labels, invalid numbers, empty datasets, incompatible chart types,
      missing values, duplicate categories, and unreadable value ranges, with actionable
      messages instead of silently dropping data
- [x] Implement bar charts (vertical bars, multiple series, correct scaling, growth from
      baseline, value and category labels, optional highlighted bar)
- [x] Implement pie charts (accurate proportions, animated segment reveal, names and
      percentages, optional emphasis, readable legend)
- [x] Add basic animation controls for each chart type
- [x] Add export controls

Delivered:

- Paste, CSV file and sample data sources. Paste is a textarea bound directly to the table;
  CSV is read in the browser with Papa Parse and never uploaded. Both flow into one raw string,
  which is normalised into the shared `ChartDataset` model on every keystroke.
- `src/core/chart/parse.ts` (delimiter detection, numeric cell parsing, missing-value markers)
  and `src/core/chart/validate.ts` (structural and statistical validation with actionable
  messages and suggestions). Validation errors block the preview and the export command instead
  of rendering a broken chart.
- Shared, pure geometry in `src/core/chart/geometry.ts` used by all three chart compositions.
- `ChartScene` composition dispatching to `LineChart`, `BarChart` and `PieChart`, all sharing
  the same frame (`ChartFrame`) for title, subtitle, unit, axis label and a `Data:` provenance
  footer. Chart type changes from a segmented control; per-type feature toggles, optional
  emphasised category, and an optional callout on the line chart.
- Zod schemas (`src/core/schema.ts`) validate the project model at load time and validate chart
  content before rendering, with readable `path: message` output.
- Three checked-in sample projects under `samples/projects/`, shaped as Remotion props
  (`{ "project": ... }`) so they render directly with `--props`.
- Renders verified: `out/sample-line-chart.mp4`, `out/sample-bar-chart.mp4`,
  `out/sample-pie-chart.mp4` — all 1920x1080 H.264, 30 fps, 5.00 s. `npm run render:samples`
  renders and checks all three; `npm run check:render -- --type=bar` checks one.
- 91 unit tests (`npm test`) covering parsing, validation rules, chart geometry, the project
  schema and render path validation against the sample files.

Known limitations carried into Phase 3:

- In-app rendering is implemented for the local dev server. Starting `npm run dev` serves the
  editor and a render process at `/api/render` that bundles, renders and encodes H.264 MP4s.
  Progress, cancellation and success are streamed over Server-Sent Events. Static production
  builds (`npm run build`) still fall back to the manual CLI command and `render-props.json`
  download (no Node process available). There is no queue yet (one render job at a time).
- CSV import is capped at 5 MB and reads the first sheet only. There is no column-mapping UI, so
  the first column is always the category and the first row always names the series.
- Pie charts use a single series by design; multi-series or negative data is reported as an
  error rather than guessed at.
- Image and PDF handling, saving/reopening projects, and self-hosted fonts are still ahead
  (Phases 3-6). `index.html` still loads Inter from Google Fonts.

---

## Phase 3 — Text Card Studio — DONE

- [x] Multiline text editor supporting title, body, emphasised phrases, subtitles, footnotes
- [x] Layout controls: font family, size, weight, alignment, line height, letter spacing,
      block position, maximum width, background, accent colour, optional rules
- [x] Bundle or reference correctly licensed fonts with a fallback
- [x] Reusable animation presets: fade in, slide in, mask reveal, line-by-line reveal,
      word-by-word reveal, typewriter reveal, highlight-bar reveal, animated underline
- [x] Configurable duration, delay, easing and hold time per preset
- [x] Render text cards through the shared pipeline

Delivered:

- `TextCardScene` composition with eight frame-based presets: fade in, slide in, mask reveal,
  line-by-line, word-by-word, typewriter, highlight bar and animated underline. Each preset has
  start frame, duration, easing and hold frames; the card holds its final state after the preset
  ends. Emphasis, highlight bar and underline fall back to a plain fade when there is no title.
- `src/core/text/` holds the text core: `tokenize.ts` (phrase matching, line and word splitting),
  `presets.ts` (preset catalogue and progress helpers), `metrics.ts` (the block-height estimate
  shared by the validator and the scene) and `validate.ts` (content, layout and preset checks).
- Validation splits errors from warnings. Errors (`empty`, `block-outside`, `overflow`,
  `color-invalid`) block both the preview and the export; warnings (`phrase-not-found`,
  `phrase-empty`, `max-width-wide`, `overflow-likely`, `word-by-word-long`, `typewriter-long`) are
  advisory. Preset timing is validated separately so export gating still mirrors Chart Studio.
- Multiline body with manual line breaks preserved through rendering (`white-space: pre-wrap`),
  emphasised phrases highlighted in the accent colour and a heavier weight, and a translation of
  the same text model into staggered line and word beats.
- Typography and layout controls in the left panel: bundled font family, size, weight, alignment,
  line height, letter spacing, maximum width, block position (X/Y), background and accent colour
  swatches, and a rules/accent-bar toggle.
- Self-hosted fonts through `@fontsource-variable/inter` and `@fontsource-variable/source-serif-4`
  (both SIL OFL), bundled by Vite and by the render bundle. The Google Fonts link is gone, so
  rendering no longer needs network access. The render bundle gates frames on
  `document.fonts.load` so a render never starts before the fonts are ready.
- `samples/projects/sample-text-card.json` renders to `out/sample-text-card.mp4` (1920×1080 H.264,
  30 fps, 5.00 s). `npm run render:samples` now renders and checks four samples; text-card uses
  its own frame checks (mask reveal grows, the settled card keeps its type and accent colour).
- Tests: 129 unit tests (`npm test`), including 40 for tokenising, preset maths and text-card
  validation. All eight presets were additionally rendered to still frames and measured for
  progressive content growth.

Known limitations carried into Phase 4:

- The text card renders as DOM (HTML/CSS) rather than SVG, so the exported frames depend on the
  bundled fonts being present. Custom or system-only font stacks fall back to the closest bundled
  face.
- Font weight is a single numeric value for the whole card; per-line weights are not exposed.
  Emphasis spans use weight + 300.
- The line/word/typewriter presets animate the whole card as one block. There is no per-line
  custom timing, and the word-by-word preset is best kept to short copy (a warning appears past
  sixty words).
- Text layout uses a character-width estimate for validation rather than real text measurement, so
  the overflow warnings are deliberately conservative.

---

## Phase 4 — Picture Animation Studio — DONE

- [x] Import PNG and JPEG stills, handling large sources safely
- [x] Camera movement: push-in, pull-back, left/right pan, vertical pan, custom start and end,
      optional intermediate keyframes
- [x] Focal point selection with a framing preview
- [x] Safe bounds so camera movement never reveals blank edges
- [x] Optional image treatments (brightness, contrast, saturation, vignette, grain, blur),
      disabled by default
- [x] Export MP4

Delivered:

- `PictureScene` composition: the still covers the frame at every zoom (a `cover` scale), a
  camera resolved per frame from start, end and intermediate keyframes, and a framing that is
  clamped to the safe bounds so no blank edge can ever be revealed.
- `src/core/picture/` holds the picture core: `camera.ts` (document coordinates, cover scale,
  focus range and clamping, keyframe resolution, preset geometry, preset catalogue), `treatments.ts`
  (field ranges, identity check, CSS filter string), `validate.ts` (blocking errors and advisory
  warnings), `state.ts` (derived contexts for presets and framing) and `importImage.ts` (browser
  import with a DPI-independent embed size).
- Import accepts PNG and JPEG up to 40 MB. Sources larger than 1.5× the frame's long edge are
  downscaled to that edge when embedded (PNG when the source has transparency, JPEG at quality
  0.9 otherwise) so the project file stays portable. The imported bytes are embedded as a data URL
  in the project, so a preview and an export never depend on where the original file lives, and the
  original is never modified or uploaded. Embedded assets over 12 MB raise an advisory warning.
- Six camera presets (`push-in`, `pull-back`, `pan-left-to-right`, `pan-right-to-left`, `tilt-up`,
  `tilt-down`) plus `custom`. A preset writes the start and end keyframes from the subject's focal
  point and the animation window; editing a keyframe by hand or adding/removing an intermediate
  switches the move to `custom` automatically instead of silently discarding the edit.
- Focal point selection through a live framing preview (start and end rectangles drawn over the
  still, a draggable subject marker) and numeric Subject X/Y fields. The shift-click and arrow-key
  paths are handled by the same setter, so keyboard and pointer stay in sync.
- Treatments are off by default and never alter the source file: brightness, contrast and
  saturation are colour maths, the vignette is a radial gradient and the grain is a seeded SVG
  `feTurbulence` field (fixed seed, so the same frame looks the same on every render). Blur is a
  gentle Gaussian and is capped at 20 px. A single "switch every treatment off" control restores
  identity.
- Validation: errors (`image-missing`, `image-data-missing`, `keyframe-range`, `zoom-too-low`,
  `treatment-invalid`) block the preview and the export command; warnings (`zoom-too-high`,
  `keyframe-order`, `keyframe-duplicate`, `image-dimensions-unknown`, `focus-clamped`,
  `bounds-unlocked`, `resolution-low`, `asset-large`, `treatment-out-of-range`, `treatments-heavy`)
  are advisory. The camera editor shows them live in the right panel.
- `samples/projects/sample-picture.json` (a generated 2304×1536 synthetic test pattern, embedded
  as a data URL) renders to `out/sample-picture.mp4` (1920×1080 H.264, 30 fps, 5.00 s) with a
  left-to-right pan. `scripts/make-sample-picture.mjs` regenerates it deterministically.
- The local render server accepts picture projects, so **Render MP4** works from inside the editor
  for this module too.
- Tests: 168 unit tests (`npm test`), including 36 for the picture camera geometry, framing
  resolution, preset maths, treatments and validation. `npm run render:samples picture` renders and
  checks the sample (frame coverage, no blank border, real camera movement, image present).
  `npm run check:treatments` renders the sample three ways and measures that brightness lifts the
  frame, saturation −100 flattens colour, and vignette plus grain darken the corners and raise
  pixel noise. The pictured module was also driven end-to-end in a headless Chrome session
  (20 assertions) and rendered through `/api/render` to a real MP4.

Known limitations carried into Phase 5:

- The safe-bounds clamp always applies; the `clampToBounds` flag is kept in the model for
  compatibility and disabling it only raises a warning, because a camera that reveals blank edges
  is not something the composition will draw.
- The pan and tilt presets move along one axis only. Diagonal moves need `custom` keyframes.
- Motion is a straight interpolation between keyframes (with per-keyframe easing); there is no
  curve editor and no handheld-drama drift.
- The framing preview draws the start and end rectangles and animates the current frame, but it is
  a 2D target overlay rather than a second live video of the move.
- Asset data URLs are stored inline in the project JSON, so a project with several large stills
  grows accordingly. Phase 6 shipped Save/Open as one portable file (project plus embedded assets)
  rather than a multi-file asset folder.

---

## Phase 5 — Article & Newspaper Studio — DONE

- [x] Import article images, newspaper scans and screenshots
- [x] Import PDF pages as image assets through a local workflow
- [x] Pasted article text for a separate editorial layout
- [x] Camera movement sharing the document coordinate system
- [x] Vector annotation tools: freehand ink underline, circle, rectangle, arrow, highlight band
- [x] Animate ink strokes progressively along their paths
- [x] Keep annotations aligned with the source text while the camera moves
- [x] Export MP4

Delivered:

- `ArticleScene` composition: the imported page covers the frame under the same clamped camera
  model as Picture Studio (`src/core/picture/camera.ts` is reused unchanged), and the annotation
  layer is drawn in the same camera transform so marks stay glued to the page while the camera
  moves. It throws on a blocking issue for the same reason the other compositions do.
- `src/core/article/` holds the article core: `import.ts` (PNG/JPEG import plus a local PDF page
  import through `pdfjs-dist` — the first page or a chosen page is rasterised in the browser to
  the same embedded-asset record the image path produces), `annotations.ts` (five annotation kinds,
  normalized 0..1 document coordinates, path geometry, composition hit testing, reveal timing),
  `state.ts` (article presets and keyframe helpers), `validate.ts` (blocking codes
  `no-image`, `image-missing`, `image-data-missing`, `no-text` for re-typeset mode plus animation
  and annotation checks) and 34 unit tests.
- Page rendering is explicit and never automatic: **Source page** shows the imported pixels
  untouched; **Re-typeset** appears only when the user selects it and renders pasted text over a
  plain page. Nothing is transcribed or rewritten from an imported page, and the UI says so.
- Annotation tools in the stage toolbar: Select, Freehand underline, Circle, Rectangle, Arrow and
  Highlight band. Marks are stored in normalized document coordinates inside the same camera
  transform as the page, so they track the page through every camera move. Each mark has colour,
  stroke width (in on-screen pixels at zoom 1), opacity, timing (start, duration, easing) and an
  optional persist-after flag; strokes reveal progressively along their path, arrow heads appear
  at the end of the reveal, and non-persisting marks fade out over eight frames. New marks default
  to persist-after with the mark's accent colour. The right panel lists every mark with editing
  controls; the select tool hit-tests marks on the stage.
- `samples/projects/sample-article.json` (a generated 1600×2200 synthetic document test page,
  embedded as a data URL, with five sample marks) renders to `out/sample-article.mp4`
  (1920×1080 H.264, 30 fps, 5.00 s).
- The local render server accepts article projects (`RENDERABLE_TYPES` includes `article`), so
  **Render MP4** works from inside the editor for this module; verified end-to-end through
  `POST /api/render` to `out/sample-article-api.mp4`.
- PDF import is bundled out of the main chunk (`pdfjs-dist` and its worker are code-split), and
  the worker is loaded through Vite's `?worker` import so the render bundle carries it too.
- Tests: 208 unit tests (`npm test`), including 34 for article import, annotation geometry, hit
  testing, validation and the sample project. `npm run render:samples` renders and checks all six
  samples; the article sample uses its own frame checks (document content, mark accent colour and
  progressive reveal across the clip). The module was also driven end-to-end in a headless Chrome
  session (39 assertions: import PNG/PDF, re-typeset roundtrip, drawing/selecting/removing marks,
  module round trips, no runtime errors).
- One latent workspace bug was found and fixed while testing: the stage's `ResizeObserver` never
  re-bound after a blocking-preview roundtrip unmounted and remounted the stage element, collapsing
  the preview to 1×1 px. It is now a callback ref that disconnects and re-observes on every mount.

Known limitations carried into Phase 6:

- Re-typeset mode is a plain page with pasted text — there is no OCR, and there is no automatic
  column detection or layout reconstruction. The source page is always the pixels you imported.
- PDF import rasterises pages in the browser at up to 1.5× the frame's long edge (a chosen page
  picker appears when the PDF has more than one page); there is no vector text extraction and no
  embedded-font handling — a PDF page becomes an image, exactly like a scan.
- Annotations are stored inline in the project JSON. With many freehand marks the project grows;
  Phase 6's Save/Open keeps everything in one portable file, but there is still no external
  asset/annotation store.
- Freehand ink is point-simplified on commit (a 0.0025 document-space threshold) so a long scribble
  does not explode the project file; very fine hand detail is softened by that simplification.
- Mark selection on the stage hit-tests against bounding boxes and paths, so overlapping marks
  select the most recent one; there is no lasso or multi-select.
- The article composition renders the page and marks as SVG/DOM like the other modules; very large
  embedded pages (tens of megapixels) are downscaled on embed and may look soft when zoomed past
  their embedded resolution (the camera validator warns).


---

## Phase 6 — Reliability and polish — DONE

Delivered:

- [x] Save and reopen projects, with a migration mechanism for schema changes
  - `src/core/persist.ts` (serialize/deserialize/download; `{ project }` envelope accepted on open)
    and `src/core/migrate.ts` (`applyMigrations` over a version-gated migration chain, newer-version
    refusal, current `MIGRATIONS = {}`); Projects view gained a per-row **Save** and an
    **Open project file…** picker with success/error notices. `openProject` keeps you in the
    Projects view so the confirmation notice is actually visible; the editor lands on the right
    module when you go back.
  - Tests: `persist.test.ts`, `migrate.test.ts`.
- [x] Relinking workflow for moved or missing assets
  - Picture and article material panels detect `dataUrl: null`, block preview/export with an error
    notice and offer **Relink … from a file** (PNG/JPEG or PDF page). Relink re-imports through the
    normal import path and swaps the asset under the same id, so camera, marks and timing survive.
    Store actions: `relinkPictureAsset`, `relinkArticleAsset`.
- [x] Improve error handling: unsupported formats, corrupt images, invalid CSV, missing fonts,
      missing assets, invalid animation parameters, render failures, low disk space, oversized
      images
  - Corrupt/undecodable images now return a readable problem instead of throwing
    (`decode`/`decodeImage` catch `createImageBitmap` failures); file type detection falls back to
    the file extension when `file.type` is empty (`fileMimeType`); a non-bundled font stack raises
    a `font-not-bundled` warning in text validation; the render server refuses a job when the
    output directory lacks the estimated output size plus a 200 MB floor
    (`server/diskSpace.ts`, unit-tested), with a readable message instead of a mid-encode failure;
    empty-string `<img src>` when pixels are missing was fixed in the framing preview and picture
    scene.
- [x] Add automated tests for CSV parsing and validation, project schema validation, frame
      interpolation, camera transforms, chart geometry and value scaling, annotation timing,
      project serialization
  - [x] CSV parsing and validation (`src/core/chart/parse.test.ts`, `validate.test.ts`)
  - [x] Project schema validation against the sample projects (`src/core/schema.test.ts`)
  - [x] Chart geometry and value scaling (`src/core/chart/geometry.test.ts`)
  - [x] Camera transforms and safe bounds (`src/core/picture/camera.test.ts`)
  - [x] Annotation timing and geometry (`src/core/article/annotations.test.ts`)
  - [x] Frame interpolation (`src/core/animation.test.ts`, 25 tests), project serialization and
        migration (`persist.test.ts`, `migrate.test.ts`), disk-space arithmetic
        (`server/diskSpace.test.ts`)
  - Suite: 266 tests across 18 files (`npm test`).
- [x] Check full-resolution output — `npm run check:output`
- [x] Verify compatibility with DaVinci Resolve — every render path pins
      `--pixel-format=yuv420p --color-space=bt709`, and `scripts/check-output.mjs` probes each
      sample MP4 with Remotion's bundled ffprobe: h264, yuv420p, limited-range bt709, 1920×1080,
      30 fps, the sample's exact frame count, no audio, mp4 container.
- [x] Document installation and usage — README gained "Save and reopen projects", the
      `check:output` verification, relink troubleshooting and updated limitations.

Verification run: `npm run typecheck`, `npm test` (266/266), `npm run build`,
`npm run render:samples` (all six, pixel checks green), `npm run check:output` (6/6 PASS),
and two headless-Chrome CDP sessions: the Phase 5 article baseline (39/39) and a new Phase 6
session (`ui-check-phase6.mjs`, 26/26) covering Save writing a real file, save→open round trip,
newer-schema and non-project refusal, picture and article relink round trips with no runtime
errors.

---

## Phase 8 — Map Animation Studio — DONE

- [x] Bundled world data from Natural Earth (public domain): 1:10m countries simplified with
      shared borders kept identical, 1:50m cities and rivers, rebuilt by
      `scripts/map-data/build_map_data.py` (byte-identical output)
- [x] `MapProject` in the schema (version 8, no-op migration from 7), with defaults for every field
- [x] Clean vector style with seven editable palettes, single / political / continent land
      colouring, sea, borders, coastline, grid and rivers, each with its own width and toggle
- [x] Relief style from an imported equirectangular image, reprojected to any projection and
      clipped to the world outline, with opacity, brightness, contrast, saturation and land tint
- [x] Four projections, central meridian, Antarctica on/off
- [x] Camera keyframes (frame, lon, lat, zoom) with glide or fly paths, flight height and easing
- [x] Highlights: country groups with stagger, outline, pulse, focus dimming, fade-out, labels
      (country names or custom) gated by zoom
- [x] Routes: great-circle, arc and straight, progressive draw, arrow, moving dot, dashes,
      end points, place names, fade-out
- [x] Markers: dot, ring, pin, square, pulse, labels, fade-out
- [x] Data map: pasted country/value table, linear/log/quantile, continuous or stepped, three-colour
      ramps, legend, value labels, ordered reveal; unmatched rows reported
- [x] Editor: Map Animation tab, panels for every setting, place search, timeline bars and camera
      ticks, blocking issues pause the preview and the export
- [x] In-app render accepts map projects (and timeline projects, which the render server had been
      refusing even though the editor offered the button)
- [x] Tests: `src/core/map/map.test.ts` (data, matching, palettes, choropleth, projections,
      camera, routes, timing, validation, schema defaults, duration scaling, migration) and a
      render-request test for the timeline and map samples
- [x] Render smoke check for the map sample (`npm run render:samples map`): sea and land present,
      camera moves, highlight and routes reach the MP4
- [x] Map shapes: flat fill-the-screen (cover fit, sideways wrap, short-way camera, vertical clamp),
      flat whole-world oval, and a 3D globe (orthographic, great-circle camera turns, flight
      pull-out, shading, glow, per-frame relief, level-of-detail and off-screen culling)
- [x] Highlights: fill / outline / both, and a spread ("invasion") reveal from a point or as a
      sweeping front, with ragged edge, front line, per-country stagger, on flat maps and the globe
      (`src/core/map/spread.ts`, tested for start, finish, direction and determinism)

---

## Phase 9 — Vintage Film Studio — DONE

- [x] `VintageProject` (schema version 9, no-op migration from 8) and a `video` asset kind
- [x] Image import (embedded) and video import into the project `media/` folder through
      `server/mediaApi.ts` (content-hash names, path-safe, HTTP range serving)
- [x] Six presets; tone (B&W amount, tint, brightness, contrast, faded blacks, softness); shadow
      box (box or oval, darkness, reach, softness, rounded corners); film (grain, size, flicker,
      gate weave, scratches, dust and hairs, 24/18/16/12 fps judder); framing (4:3, 1.37, full;
      fill or show all; focus; still push-in); video start, speed, sound and volume; fades
- [x] Every effect seeded by the frame, so preview and render match and re-renders repeat
- [x] PNG still export (`/api/render/still`) for converted photos
- [x] Tests: `src/core/vintage/vintage.test.ts` (film-rate holds, determinism, bounds, framing,
      fades, shadow box, presets, media path safety, upload names, byte ranges, validation)
- [x] Render smoke check for the vintage sample (`npm run render:samples vintage`)
- [x] Soft rounded picture edges (`edgeSoftness`, an SVG feathered mask) in every preset
- [x] Configurable retro title text (show/hide, two lines, top/bottom, serif/sans, decoration,
      backing shade/band, on-film or steady, fade in/out timing scaled with clip length)
- [x] Render payload limit raised from 8 MB to 96 MB (map relief images could exceed 8 MB)

## Text card — Counter tag preset — DONE

- [x] `counter-tag` text animation: the title counts up on a printed tag with a stippled offset
      shadow over seeded scattered dashes (`src/core/text/counter.ts`, `src/engine/text/CounterTag.tsx`)
- [x] Title parsing for symbols, grouping (comma/dot/space) and decimals; manual number mode
- [x] Eased count with low-digit spin, optional keep-counting rate, five entrances
- [x] Every style value configurable in the Counter tag panel; settings default in for older projects
- [x] Tests: `src/core/text/counter.test.ts`

## Map — story mode and editorial colours — DONE

- [x] `MapStory` (`content.story`, defaults filled for older projects): steps timed in seconds
- [x] Line reader (`src/core/map/story.ts`): times, countries, regions and named groups, cities,
      routes (`->`), `world`, per-line settings; problems listed, never guessed
- [x] Automatic framing on flat maps and the globe (main landmass clusters, contiguous US, cut
      polygons skipped); build writes hold/travel camera keyframes, highlights, routes and markers
      tagged `story-` so rebuilds replace only their own items
- [x] Editorial light (default) and Editorial dark palettes; accents on every palette; recolour on
      palette change; new items take the palette's accents; sample map moved to Editorial light
- [x] Tests: `src/core/map/story.test.ts`

## Charts — newsroom look and narration moments — DONE

- [x] `ChartLook` (`content.look`, default newsroom): seven palettes, colour by series or by
      category (auto: every bar its own colour with one series), accent tag, line thickness,
      end labels with series names, optional vertical gridlines, bar radius, pie slice gaps
- [x] `ChartMoment` (`content.moments`): circle, arrow, highlight and period, timed in seconds,
      with draw/let-go, dim others, push-in zoom, label side, colour and {value}/{category}/{series}
- [x] Line reader for moments; tidy x labels on long series; end labels kept apart
- [x] Clip length can be extended without stretching timings
- [x] Tests: `src/core/chart/moments.test.ts`; render check accepts the newsroom series colours

## Phase 10 — Motion Graphics, Clean Screenshot, shared background — DONE

- [x] Text Card and Article & Newspaper removed from the app (tabs, Remotion compositions,
      sample renders); their code stays so old project files still open
- [x] Shared studio background (warm grey, centre light, soft edges) as the default everywhere;
      "Use the studio background" button; `glow` background setting
- [x] `MotionProject`: image, text (plain, heading, tag, label, caption, number), stat card,
      arrow, flow ribbons, line, shape; enter/exit/loop animations in seconds; camera keys and
      slow push; echo layer; palette; per-element camera placement so pictures multiply onto paper
- [x] Story beats (`src/core/motion/story.ts`): pictures by asset name, words, stats, pins,
      arrows, lines, flows, focus/wide, hide/clear, placement and look settings, auto layout
- [x] Asset upload (PNG, JPEG, WebP, GIF, SVG), element editor, scene panel
- [x] `ScreenshotProject`: page-colour detection and whitening with soft edges, pale-box
      whitening, darken text, black only; PNG download; send to Motion Graphics; page framing
- [x] Vintage: full screen without cropping, blurred fill around a whole picture
- [x] Tests: `src/core/motion/motion.test.ts`; render checks for both new samples

## Phase 10.1 — built-in icons, white background, Picture Animation retired — DONE

- [x] 38 sketch icons drawn in code (`src/core/motion/icons.ts`), palette-coloured, found by name,
      label or related word; story falls back to them when nothing is uploaded; icon gallery
- [x] Default background: off-white `#F4F3F0`, grain 4, vignette 5, soft centre light
- [x] Picture Animation removed from the app (tab, composition, sample render)

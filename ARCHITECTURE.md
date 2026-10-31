# Architecture

How Automation.Studio is put together, and why. Read `PROJECT_SPEC.md` first for the
requirements this design has to satisfy.

## Design constraints that drive everything

1. **Deterministic frame-based animation.** An animation is a pure function of the project
   configuration and the current frame. No `Date.now()`, no unseeded randomness, no CSS
   transitions driven by wall-clock time, no browser timers inside a composition.
2. **Preview equals render.** The Remotion Player in the editor and the Remotion CLI both
   render the same React component from the same project object. There is no separate
   "preview mode" that can drift from the exported file.
3. **Local-first.** No accounts, no cloud rendering, no remote database, no paid APIs.
4. **No simulated features.** Anything not implemented says so. There are no decorative
   sliders, fake progress bars, or mock charts anywhere in the UI.
5. **Authenticity.** Source images and document pages are never regenerated or re-typeset
   unless the user explicitly chooses that. Chart values are never altered for visual impact.

## Layers

```
src/core/      data and rules — no rendering, no DOM
src/engine/    Remotion compositions — pure functions of (project, frame)
src/ui/        React workspace shell — reads and edits project state
server/        local render orchestration — Node only, served by the dev server
scripts/       local verification tooling
```

Dependencies point one way: `ui -> core`, `engine -> core`, `server -> core`. The engine never
imports from the UI, `core` imports from neither, and the render server shares `core` so the
project it validates is the same project the UI previews. That keeps compositions renderable in a
bare Remotion process with no editor around them.

### `src/core` — the shared model

| File | Responsibility |
| --- | --- |
| `types.ts` | The versioned project schema, shared types, composition labels, phase map |
| `schema.ts` | Zod models for the project plus chart, text-card, picture and article content, and the parsing entry points |
| `theme.ts` | The four theme configurations and theme lookup |
| `fonts.ts` | The bundled font stacks and the font-family options offered in the UI |
| `project.ts` | The sample projects, loaded and validated through the schema |
| `persist.ts` | Project file serialization, download and the file-open entry point (accepting a `{ project }` envelope) |
| `migrate.ts` | The version-gated migration runner applied to stored project JSON on open |
| `store.tsx` | The workspace React context: view, module, project, derived data, validation, timing, export, open/relink |
| `utils.ts` | Path validation, command building, formatting, animation and props validation |
| `render.ts` | The render contract: entry point, composition selection, props path, command builder |
| `animation.ts` | The shared frame-based animation engine (progress, easing, keyframe interpolation) |
| `chart/parse.ts` | Delimited-text parsing, numeric cell handling, dataset serialisation |
| `chart/validate.ts` | Structural and statistical dataset analysis with actionable messages |
| `chart/geometry.ts` | Pure D3 scale and shape geometry shared by every chart composition |
| `text/tokenize.ts` | Phrase matching, line and word segmentation, word counting |
| `text/presets.ts` | The preset catalogue plus the stagger, typewriter and tail-fade progress helpers |
| `text/metrics.ts` | The block-size estimate shared by the validator and the scene |
| `text/validate.ts` | Text-card content, layout and preset validation |
| `picture/camera.ts` | Document coordinates, cover scale, safe bounds, keyframe resolution and preset geometry |
| `picture/treatments.ts` | Treatment field ranges, the identity check and the CSS filter string |
| `picture/validate.ts` | Picture asset, framing and treatment validation |
| `picture/state.ts` | Derived framing contexts and the preset-to-camera translation |
| `picture/importImage.ts` | Browser file import, downscale-on-embed and the embedded asset record |
| `article/import.ts` | PNG/JPEG import plus local PDF page rasterisation into the same embedded asset record |
| `article/annotations.ts` | The five annotation kinds, normalized document coordinates, path geometry, hit testing, reveal timing |
| `article/state.ts` | Article presets and keyframe helpers |
| `article/validate.ts` | Page, re-typeset, animation and annotation validation |
| `map/data.ts` | The bundled Natural Earth countries, cities and rivers, name/code matching, place search, border/coastline split |
| `map/geometry.ts` | Projections fitted to the canvas, camera state per frame (glide or fly), route paths and progressive reveal |
| `map/choropleth.ts` | Data-map table parsing, scales, colour ramps, reveal order and legend |
| `map/timing.ts` | Staggered entrance, fade-out and pulse maths shared by every map layer |
| `map/validate.ts` | Map validation: relief image, camera keyframes, highlights, routes, markers, data rows |
| `map/palettes.ts`, `map/defaults.ts` | Palette presets and factories for new highlights, markers, routes and keyframes |
| `vintage/effects.ts` | Old-film maths: film-rate holds, flicker, gate weave, scratches, dust, picture area, fit, push-in, fades, shadow box, picture filter — all seeded by the frame |
| `vintage/presets.ts`, `vintage/defaults.ts` | Look presets and defaults |
| `vintage/media.ts`, `vintage/importVideo.ts` | Safe media paths and URLs; browser-side video metadata and upload to the media store |
| `vintage/validate.ts` | Source, trim, length and film-rate checks |
| `map/relief.ts`, `map/importRelief.ts` | Reprojecting an equirectangular relief image; embedding it on import |

`types.ts` is the single source of truth for what a saved project contains. It defines a
discriminated union — `ChartProject | TextCardProject | ArticleProject | PictureProject` — rather
than one large interface with unrelated optional fields, so a text card cannot carry chart
fields and the renderer can narrow on `compositionType`.

Every project carries `schemaVersion`. When the format changes, add a migration rather than
silently breaking previously saved projects. `migrate.ts` is the runner: `applyMigrations` walks
the registered chain up to the current version, refuses a file from a *newer* version outright
(with a message telling the user to open it in a newer editor) rather than parsing it halfway,
and refuses a version it has no migration for instead of guessing. `persist.ts` is the other half:
`serializeProject` stamps the current version, `deserializeProject` parses, unwraps a
`{ project }` envelope when present, migrates and then validates through the same `schema.ts`
models as the samples, and `downloadProjectFile` writes the whole project — embedded assets
included — as one portable JSON file. The migration map is empty while `SCHEMA_VERSION` is 1;
the mechanism exists and is tested, so the first real format change has somewhere to go.

`schema.ts` is the executable form of `types.ts`. `types.ts` types the model for the compiler;
`schema.ts` validates the same shape at runtime at the two places data enters the app — loading a
sample project, and handing chart content to a composition. It reports `path: message` strings so
a failure names the field rather than saying "invalid project".

The `chart/` modules are pure functions over text and data. `parse.ts` turns text into a grid and
individual cells into numbers or missing markers; `validate.ts` turns a grid into a validated
`ChartDataset` plus a list of issues; `geometry.ts` turns a dataset and a layout into coordinates.
None of them touch React or the DOM, which is what makes them directly testable and reusable in
both the editor and the renderer.

The `text/` modules follow the same rule. `tokenize.ts` turns card text and a list of emphasised
phrases into plain, emphasised and flagged character runs plus per-line word tokens, so the scene
never re-parses text and the validator can check phrases against exactly the haystack the renderer
highlights. `presets.ts` holds the preset catalogue and the progress maths the presets share
(staggered line/word beats, typewriter character counts, tail fades). `metrics.ts` holds the one
block-size estimate used by both sides — validation reads it to warn about overflow, and the scene
uses the same constants to lay text out — so the two cannot drift apart. The same validator also
warns (`font-not-bundled`) when a project's font stack quotes no bundled family, because only
Inter and Source Serif travel with the app and an unbundled stack can fall back differently on
another machine.

The `picture/` modules are the same kind of pure code, because the camera has to be true in three
places at once: the editor's framing preview, the composition, and validation. `camera.ts` works in
document coordinates (0..1 across the still), derives the cover scale that makes a still fill the
frame, and resolves a framing for a `{ frame, zoom, focusX, focusY }` keyframe. `resolveCamera`
clamps the focus into the safe range for the current zoom, which is what guarantees the move can
never reveal a blank edge — the preview and the render both go through it, so there is one rule, not
two. `presetCameraMove` turns a preset, a focal point and the animation window into start and end
keyframes, and it is used by the UI (to write the keyframes) and by the sample test (to prove the
stored sample matches the preset). `state.ts` builds the small derived contexts both the scene and
the panels need; `importImage.ts` is the only file here that touches the DOM (`createImageBitmap`
plus a canvas downscale) and returns a plain asset record — or a readable problem when the file
cannot be decoded or is not an accepted type, never a thrown exception, so a corrupt file fails
the import dialog rather than the panel. `fileMimeType` also falls back to the file extension
when the browser reports an empty `file.type`.

The `article/` modules reuse the picture camera rather than growing a second one: the document page
is a still, so the same cover scale, safe-bounds clamp and keyframe resolution apply unchanged. What
is new is the page and the marks. `import.ts` adds a PDF path — pdf.js rasterises a chosen page in
the browser and hands the pixels to the same embed/downscale record the image path produces, so
downstream code cannot tell a scanned page from a photographed one. `annotations.ts` stores marks in
normalized 0..1 document coordinates, the same space the camera works in, which is what lets one
`<g transform>` keep every mark glued to the page while the camera moves; it also holds the pure
geometry (bounding boxes, path construction, composition hit testing) and the reveal maths
(path-length dash progress, arrow-head timing, the persist-after fade) that the scene and the
editor's selection tool both consume. `validate.ts` follows the established severity split:
`no-image`, `image-missing`, `image-data-missing` and `no-text` (re-typeset selected with an empty
text box) are blocking; camera and annotation issues reuse the picture rules plus advisory mark
checks. Re-typeset mode is never entered automatically — the composition renders the imported
pixels unless the project explicitly says otherwise, which is the authenticity rule at the data
level rather than a UI promise.

The `map/` modules follow the same split. The world data is Natural Earth (public domain),
bundled as delta-encoded JSON by `scripts/map-data/build_map_data.py`; its simplification is
topology-aware, so two neighbours still share every border vertex and `mapLines()` can split the
outlines into land borders (drawn once) and coastline at runtime without any tolerance. A polygon
that comes out wound the wrong way is turned round on load, because d3 would otherwise fill the
whole globe except that sliver. The camera never changes the projection: `createMapProjection`
fits the world view to the canvas once, and a camera state is just a centre point in those fitted
pixels plus a zoom. That is what lets the scene build the expensive country paths once and move
them with a single transform per frame. Between keyframes the camera either eases straight (zoom
interpolated geometrically so it feels even) or follows d3's van Wijk zoom path. Everything drawn
in screen space — routes, markers, labels, legend, title — is projected through the same
transform, so it stays the same size in pixels whatever the zoom.

`highlight.ts` holds the wash maths every highlight shares, whatever the composition. A highlight is
never painted over the words: the text card puts the wash behind the text as a background on the span
itself, and the article paints a band between the page and the words, blended with `multiply`, so the
type stays exactly as dark as it was and only the paper takes the colour. The helpers turn a colour and
an opacity into the fill and the gradient stops, so the card, the article and the editor's preview
cannot drift apart in how strong or how soft a wash is.

`background.ts` decides whether a composition shows the moving texture. The setting is optional, and
the composition supplies the fallback: articles default to on, everything else defaults to off, and an
explicit choice always wins. `engine/background/textures.ts` is the catalogue of what can be drawn:
the procedural styles are generated per frame, the photographic ones are bundled with the app, and
each carries the blend it needs. `BackgroundLayer.tsx` draws them and takes a list of parts
(`texture`, `particles`, `vignette`, `moving`) so a composition can put the moving field over its
content — the article needs that, because the page covers the frame and a background behind it would
never be seen. The blends follow the ground: multiplied into a light page, screened into a dark one.

`animation.ts` is the shared frame-based animation engine required by the specification, and it
lives in `core` rather than `engine` because the camera maths needs it without pulling in Remotion.`engine/animation/index.ts` re-exports it so existing imports keep working. It provides frame-based
progress (`progressAt`), easing lookup, and the primitives every module needs: `fadeAt`, `offsetAt`,
`counterAt`, `scaleAt`, `pathRevealAt`, plus `interpolateKeyframes` for multi-keyframe motion. Each
takes the current frame and a `KeyframeTiming` (`startFrame`, `durationInFrames`, `easing`) and
returns a plain number. Chart, text, camera and annotation work all consume these same functions,
which is what keeps motion consistent across modules.

Validation is split by consequence, not by module. Chart and text-card issues both carry a severity
and a code: errors block the preview and the export command, warnings are shown but do not stop a
render. Text-card preset timing is validated on its own, next to the chart timing validator, because
it gates export rather than content.

`render.ts` is deliberately the only place that knows how a project becomes a render command.
`compositionIdFor(project)` maps a module to its composition id and throws a phase message for a
module that has none yet, so both the copyable CLI command and the in-app render server pick the
composition through one function. The UI renders that knowledge as text instead of reimplementing
it, so the command shown in the export panel is the command that runs.

### `src/engine` — the composition layer

`index.ts` is the Remotion entry point that registers the root, and `Root.tsx` declares the
compositions. Eight are currently registered:

- `ChartScene` — the chart deliverable, driven by a full `ChartProject` prop. It parses and
  validates its own content, dispatches to `LineChart`, `BarChart` or `PieChart`, then throws if
  the data is not renderable. Throwing is deliberate: a render that cannot be truthful should
  fail loudly rather than emit a misleading chart.
- `TextCardScene` — the text-card deliverable, driven by a full `TextCardProject` prop. It parses
  and validates its own content and throws on a blocking issue, then renders the card with the
  selected preset. The preset decides how the block is animated; the card itself is laid out from
  the project's typography and layout settings.
- `PictureScene` — the picture deliverable, driven by a full `PictureProject` prop. It resolves the
  camera for the current frame and positions the still so it always covers the frame, then draws the
  optional treatments over it. It throws on a blocking issue for the same reason the chart does.
- `ArticleScene` — the article deliverable, driven by a full `ArticleProject` prop. It resolves the
  same document camera and draws the page plus the annotation layer inside one camera transform;
  the source-image page renders the embedded pixels untouched, and the re-typeset page renders only
  when the project explicitly selects that mode with non-empty text. It throws on a blocking issue.
- `TimelineScene` — the timeline deliverable.
- `MapScene` — the map deliverable, driven by a full `MapProject` prop. It parses and validates its
  own content and throws on a blocking issue. Layer order inside the camera transform: sea, relief
  image (clipped to the world outline), grid, land, data-map fills, rivers, focus dimming,
  highlight fills, borders, coastline, highlight outlines. Strokes use `non-scaling-stroke`, so
  widths are output pixels at any zoom. Over that, in screen space: value labels, routes, markers,
  highlight labels, legend and title, then the shared background texture. The relief layer
  reprojects the imported image once per projection with `delayRender`, caches the result and
  draws it as an image inside the same transform.
- `VintageScene` — the vintage deliverable for a still or a video. The source sits in a picture
  area (full, 4:3 or 1.37:1 with black bars) under a grayscale/brightness/contrast/blur filter whose
  brightness carries the per-frame flicker, inside a wrapper moved by the gate weave. Over it: a
  `color`-blended tint, a `lighten` layer for faded blacks, seeded `feTurbulence` grain, scratches
  and dust, and the shadow box (an inset box shadow or a radial gradient), then the fade to black.
  A low film rate wraps the video in `Freeze` on the held frame; the sound is a separate `Audio`
  so it never stutters. Videos are fetched from the dev server's `/api/media` route, made absolute
  with the `mediaOrigin` prop the render server passes.
- `EditorialTitle` — the pre-existing scaffold composition. Kept because it was working code,
  not because anything depends on it.

`charts/` holds one component per chart type plus `ChartFrame`, the shared frame that draws the
title, subtitle, unit, x-axis label and the `Data:` provenance footer. Sharing the frame keeps
the chart types visually identical around the plot area; only the plot drawing differs.

`text/TextCardScene.tsx` renders the card as DOM text rather than SVG. Type needs real line
breaking, letter spacing and font features, which the browser already does correctly; the block,
its rules and the highlight/underline decorations are positioned relative to the same text model
the validator reasons about. The scene composes the presets from shared helpers: the whole-block
presets (fade, slide, mask) animate the container, while line-by-line, word-by-word and typewriter
walk the tokenised text, and highlight bar and animated underline decorate the title and fall back
to a plain fade when there is no title.

`pictures/PictureScene.tsx` positions the still rather than animating an element's own transform:
the camera's zoom becomes the image's displayed size and the focus becomes its offset, computed
from `resolveCamera` for the current frame. Because the focus is clamped to the safe range for that
zoom, the image always overlaps the frame, so the composition never has to guess what to put behind
it. The treatments are applied as CSS on the image (filter for brightness, contrast, saturation and
blur, a radial-gradient overlay for the vignette) and as a deterministic SVG `feTurbulence` overlay
for the grain. The grain uses a fixed seed, which is what keeps the same frame identical on every
render; nothing here samples the wall clock or an unseeded random source.

`articles/ArticleScene.tsx` composes the same camera twice, once for the page and once for the marks.
The page is a div positioned at the resolved camera rect and scaled about its top-left corner, so the
highlight bands can be painted as ordinary CSS over it; the marks are drawn in a canvas-space `<g>`
carrying the same rect as a `translate`/`scale` transform. A mark's normalized coordinates therefore
need no per-frame maths of their own — moving the camera moves the page and the marks together by
construction, and the two spaces stay in step. Stroke reveal is a `pathLength`-normalised dash offset
driven by the shared animation engine's progress, the arrow head appears past a fixed fraction of the
reveal, and marks without `persistAfter` fade over a fixed eight-frame window after their timing ends.
The highlight bands are separate from the marks for the same reason the text card keeps its washes
separate from its text: a band is painted between the page and the words, blended with `multiply`, so
the type stays exactly as dark as it was and only the paper around it takes the colour. The layer
order in the frame is page, highlight bands, moving background texture, pen marks, vignette. The same
annotation geometry module powers the editor's on-stage selection, so what is clickable in the
preview is exactly what the render draws.

Fonts are self-hosted. `engine/fonts.ts` imports the `@fontsource-variable` stylesheets so the
render bundle emits its own `woff2` assets (the render bundle is built with `publicDir: null`, so
fonts must live in the bundle rather than in `public/`), and it gates the first frame on
`document.fonts.load` so a render never races the font load. The same stylesheets are imported by
`main.tsx` for the editor.

`animation/index.ts` re-exports the shared animation engine from `core/animation.ts` so that
existing imports keep working while the maths itself stays free of Remotion.

The chart compositions use D3 for scales and shape paths (`scaleLinear`, `scaleBand`, `pie`,
`arc`, `line`, `curveMonotoneX`) and render to SVG. D3 computes; React renders. Nothing writes to
the DOM outside React.

Every dimension in a composition comes from `project.canvas`, never from the editor's window
size, so the output is identical at any preview size.

### `src/ui` — the workspace

`App.tsx` chooses between the editor and the Projects / Themes views. The editor is a
three-column layout: `LeftPanel` (input material), `EditorStage` (the Player preview, fitted
with a `ResizeObserver`), `RightPanel` (appearance, animation timing, export), with `Timeline`
beneath the preview.

Panels branch on the active module rather than on the project alone, so a module only shows the
controls it can honour. Chart Studio shows the data source, table and three phase timing editors;
Text Card Studio shows the text fields, a Typography section and a preset editor in place of the
phase editors; Picture Animation Studio shows the still material, a Framing section (the preview
plus the subject point) and an Image treatments section, with a camera editor in place of the preset
editor; Article & Newspaper Studio shows the page material (PNG/JPEG/PDF import, a PDF page picker
when the file has more than one page, and the Source page / Re-typeset control with its text box),
the shared camera editor and a Marks section listing every annotation with its timing, colour and
stroke controls. `EditorStage` previews only when the active module has a composition and its
blocking issues are empty; a module with no composition gets the planned-phase placeholder instead
of another module's preview. The timeline reads the same project: three phase bars for a chart, one
preset bar plus hold for a text card, camera keyframe ticks over the move and hold bars for a
picture, and the move plus per-mark timing bars for an article.

The article stage adds a toolbar above the preview (Select, Freehand underline, Circle, Rectangle,
Arrow, Highlight band) and a transparent SVG overlay sized to the fitted composition. Drawing
happens in canvas coordinates and is stored in normalized document coordinates, and the select tool
hit-tests through the same `compositionHitTest` helper the validation tests use. The stage element
measures itself with a callback ref that disconnects and re-observes the `ResizeObserver` on every
mount, because the blocking-preview path unmounts the stage and a once-only effect would leave the
observer bound to a detached node and collapse the preview to 1×1 px.

State lives in one React context (`core/store.tsx`) rather than a state library. It keeps one
project per module (chart, text card, picture, article), with the active module selecting which one
the workspace edits, previews and exports. Chart, text-card, picture and article validation are all
derived with `useMemo`, so the panels read issues rather than recomputing them. Phase 6 added
persistence and relinking to this same context — `openProject` loads a parsed file into the
matching module (staying in the Projects view so the confirmation notice shows), and
`relinkPictureAsset`/`relinkArticleAsset` swap a missing asset's record under the same id so
camera, marks and timing survive — one project open at a time, so a second state library still
earns nothing.

### `server` — render orchestration

A browser cannot spawn processes or write to arbitrary paths, and rendering needs exactly that:
Remotion drives Chrome frame by frame and encodes with FFmpeg. The specification already assumes a
Node-side render process beside the Vite app, so that is what `server/` is.

`renderPlugin.ts` is a Vite plugin that runs only in `serve` mode (and so never leaks into the
client bundle). It mounts one middleware for `/api/render/*` and loads `renderApi.ts` with
`server.ssrLoadModule` on the first request, which keeps the heavy Remotion renderer out of the
dev server's startup path.

`renderApi.ts` owns the job lifecycle:

- `POST /api/render` validates the project and output path, creates a job, returns a job id.
- `GET /api/render/:id/events` is a Server-Sent Events stream of `RenderUpdate` objects.
- `POST /api/render/:id/cancel` calls the renderer's `makeCancelSignal` canceller.
- `POST /api/render/:id/reveal` opens the directory of that job's finished file.

Rendering flow: bundle the entry once and cache the `serveUrl`, `selectComposition` with the id
`compositionIdFor(project)` picks for the active module, override its dimensions and duration from
`project.canvas` (never from the bundle's defaults), then `renderMedia` with `onProgress`,
`onBrowserLog`, `chromeMode: 'chrome-for-testing'`, and `pixelFormat: 'yuv420p'` with
`colorSpace: 'bt709'` pinned so every render lands in the DaVinci Resolve-friendly contract
(limited-range H.264) instead of whatever encoder default a Remotion upgrade brings. Progress is
reported as it happens — the UI shows `renderedFrames` and `encodedFrames` and never a guessed
percentage. Success is reported only after the file is confirmed present and non-empty.

`mediaApi.ts` is the video store: `POST /api/media?name=…` streams an upload into the project's
`media/` folder under a content-hash name (never anywhere else, never a client-chosen path), and
`GET /api/media/<file>` serves it back with HTTP range support so the preview and the renderer can
seek. `POST /api/render/still` renders one frame of the active project to a PNG beside its MP4
path with Remotion's `renderStill`. The project payload limit is 96 MB, because projects embed
their images.

Two safety rules are enforced here rather than trusted from the UI. `validateRenderRequest.ts`
(kept free of Remotion imports so it stays unit-testable) refuses a module with no renderable
composition, re-runs the filename and directory rules from `core/utils.ts`, and resolves the final
path, refusing a path that resolves to a directory.
And `reveal` takes no path argument at all: it can only open a file this server just rendered, so
the endpoint cannot be used to probe the filesystem.

One resource rule joins them: `diskSpace.ts` (also Remotion-free and unit-tested) checks the
output directory's free space against the estimated output size plus a 200 MB floor before the
job starts, so a nearly-full disk refuses the render with a readable message up front rather than
failing halfway through the encode.

## Data flow

```
user pastes or imports a table, or writes card text, or imports a still, or imports a document page
  -> the matching setter stores the raw input and its provenance on that module's project
     -> analyzeText parses and validates the table, validateTextCard checks the card,
        importImage/importPdfPage read and downscale the file into an embedded asset, or
        addAnnotation stores a normalized mark
        -> a validated ChartDataset is merged into the project, text/picture/article issues are
           derived, or the new mark joins the annotation list
           -> validation errors block the preview and the export command

user edits a control
  -> WorkspaceProvider updates that module's Project object
     -> EditorStage re-renders the Player from the same Project
     -> animation primitives recompute from the new frame/timing

user wants a video
  -> export panel POSTs the active project to /api/render
     -> the render server validates the project, the module and the output path
        -> renders the composition for that module with the same project object the preview used
           -> streams progress back over SSE
              -> out/<filename>.mp4, confirmed on disk before success is reported

user saves a project
  -> the Projects view serializes the active project with the current schemaVersion
     -> one .automation.json file (embedded assets included) downloads to the browser's folder

user opens a project file
  -> deserializeProject parses the text, unwraps a { project } envelope if present,
     migrates to the current schema, validates through schema.ts,
     -> openProject loads it into the matching module and keeps the Projects view showing
        the confirmation notice
```

Both paths exist. The in-app path is the normal one and the one the UI leads with. The manual path
— command plus `render-props.json` — remains for static builds, CI and anyone who prefers the
terminal, and it renders the identical composition because it goes through the same entry point.

The dataset is derived, not stored twice. The project holds the raw input text, the chart type,
the unit and the provenance; the parsed `ChartDataset` is recomputed from those with `useMemo`.
That means a chart can never show numbers that do not come from the text in the data panel, and
switching chart type re-validates instead of reusing stale values.

`render:samples` renders the checked-in sample projects directly. Because a sample file is
shaped as Remotion props (`{ "project": ... }`), the same file is both the app's sample and a
ready-made `--props` payload, so the samples exercise the real render path rather than a
special-cased one.

The editor is a browser application with no filesystem access, so the render itself runs in the
Node process the dev server starts beside it (see `server` above). The project is sent to that
process as JSON, which is what the specification's export flow requires: choose a filename, choose
a directory, start, watch progress, cancel, and open the result. The manual CLI path exists only
for environments with no Node side, and it drives the same entry point and the same project shape.

## Rendering

Remotion renders by driving a real Chrome build frame by frame and encoding with the FFmpeg
binaries it ships. All renders pass `--chrome-mode=chrome-for-testing`; the reason is documented
in `README.md` and is a Chromium ICU path-resolution issue on macOS, not a project bug.

Export defaults are MP4 container, H.264, 1920x1080, 30 fps, no audio. 60 fps and
transparent-background export are later settings, and transparency will need a format that
actually supports alpha rather than ordinary H.264.

Frame rate and duration come from `project.canvas`, so the composition declared in `Root.tsx`
and the composition the editor previews cannot disagree.

## Verification

Unit tests cover the logic that is easy to get subtly wrong and expensive to see: delimited-text
parsing, every validation rule (chart, text card, picture and article), chart geometry (axis
domains, bar placement, pie proportions, layout bounds), text tokenising and preset maths, camera
geometry (cover scale, safe bounds, clamping, preset-to-keyframe translation), annotation geometry
(hit testing, bounds, reveal timing), article import and validation, frame interpolation
(`animation.test.ts`), project serialization and the migration runner (`persist.test.ts`,
`migrate.test.ts`), the render server's path validation and disk-space arithmetic. They run
against pure functions with no DOM and no browser, so they are fast and deterministic. The picture and article sample tests also prove that each checked-in sample's stored
keyframes match what the preset generator produces, so a sample cannot silently describe a
different move from the one the preset does.

Render smoke checks go further than an exit code. A render can exit 0 and still produce a blank
video or a chart drawn off-canvas, so `scripts/check-render.mjs` decodes real frames out of the
MP4 and asserts that content is drawn, that it grows over the clip, that the accent series
appears, and that the drawing spans a sensible share of the canvas. Text cards are checked with
their own expectations: the block must grow as the preset runs and the settled card must keep its
type and accent colour. Pictures are checked with a third set: the frame must be fully covered (no
border of the scene background), the frame must carry the still's content rather than a flat fill,
the framing must change across the clip, and the still must decode at its embedded resolution.
Article pages are checked with a fourth: the document content must fill the canvas, the mark accent
colour must appear, and the marks must grow over the clip as the strokes reveal.
`scripts/check-treatments.mjs` renders the picture sample with brightness, desaturation and
vignette-plus-grain and measures the pixel consequences, so a treatment that says it does something
but does not is caught. Because these checks measure the file, not the command, they fail on a
blank or static output that "the command exited 0" would hide. Remotion's FFmpeg build has no
`rawvideo` muxer, so frames are extracted as PNG and decoded with a small built-in PNG decoder.

What exists today:

- `npm run typecheck` — strict type checking across the whole project.
- `npm run build` — type check plus production bundle (with pdf.js code-split out of the main chunk).
- `npm test` — unit tests for parsing, validation, geometry, text, camera, annotations, animation, serialization, migrations, disk space and render paths.
- `npm run render:samples` — renders every sample (three charts, one text card, one picture and one article) and checks each result.
- `npm run check:render -- <file> --type=<line|bar|pie|text|picture|article>` — checks one output.
- `npm run check:treatments` — renders the picture sample with treatments and measures the pixels.
- `npm run check:output` — probes every sample MP4 with Remotion's bundled ffprobe and asserts the
  DaVinci Resolve contract: h264, yuv420p, limited-range bt709, 1920×1080, 30 fps, the sample's
  declared frame count, no audio, mp4 container.

## Boundary choices

- **No Electron or Tauri yet.** A local Vite app plus a Node-based render process (`server/`) validates the
  architecture. The filesystem and rendering boundaries are kept narrow so a desktop wrapper
  can be added later without restructuring.
- **No database.** Project files are the storage. Required by the specification for the MVP.
- **Zod and Papa Parse are wired in.** Zod validates the project model and the chart, text-card and
  article content at the boundaries where untrusted data enters; Papa Parse handles delimiter
  detection so that commas, tabs and semicolons all work without hand-written heuristic code.
  Zustand is still not needed: one React context covers the four module projects, and Phase 6
  persistence is deliberately file-based (download and a file picker) rather than a stored
  multi-project library.
- **Fonts ship with the app.** Both bundled faces are SIL OFL, loaded from `@fontsource-variable`
  packages so the editor, the render bundle and a copied CLI command all resolve the same files
  with no network request.
- **Canvas is not used yet.** SVG covers crisp chart shapes and annotations, and the text card is
  DOM text so the browser's own line breaking and font layout are used. The picture treatments are
  CSS filters plus SVG overlays. Canvas becomes worthwhile if treatments grow to something the
  browser cannot do on the compositor, such as per-pixel displacement or real optical blur.

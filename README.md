# Automation.Studio — Documentary Motion Studio

A local-first documentary motion-graphics application for building video assets for economics
documentaries and editorial YouTube videos.

It is a conventional graphics and rendering tool, not an AI video generator. Every animation is
generated programmatically from your own source material with deterministic frame-based
rendering, and finished clips are exported as MP4 for use in DaVinci Resolve.

Status: **Phase 6 of 6 complete.** See `PROJECT_SPEC.md` for the specification and `TASKS.md`
for the phase-by-phase checklist. Chart Studio renders line, bar and pie charts from pasted or
imported data, Text Card Studio sets and animates typographic cards from eight presets, Picture
Animation Studio moves a still photograph under a clamped camera with optional image treatments,
and Article & Newspaper Studio imports document pages (PNG/JPEG/PDF), draws animated vector
annotations over them and moves the page under the same clamped camera; all four export a real
MP4 from inside the editor, and every project saves to and reopens from a single portable file.
The remaining module is marked as not implemented rather than simulated with decorative controls.

Map Animation Studio (Phase 8) adds animated world maps: country highlights, camera fly-tos,
routes and data maps, drawn as a clean vector map in any of nine editable palettes, built from a narration-timed story or over an
imported relief image. See "Animate a map" below.

## Requirements

- macOS (verified on macOS 26.2, Apple Silicon)
- Node.js 24 and npm 11 (verified with Node 24.20.0, npm 11.19.0)
- No system FFmpeg required. Remotion ships its own `ffmpeg` and `ffprobe` binaries.
- No accounts, no cloud services, no paid APIs.

## Install

```bash
npm install
```

## Run the editor

```bash
npm run dev
```

Opens the workspace on http://localhost:3000.

The centre panel renders the composition with the Remotion Player, so the preview uses exactly
the same component and timing logic as an exported render.

## Make a chart

The left panel is the input material for the active module. In Chart Studio:

1. Choose **Line**, **Bar** or **Pie**.
2. Pick a data source: **Paste** to type or paste a table, **CSV file** to import a `.csv`,
   `.tsv` or `.txt` file, or **Sample** to load placeholder data. CSV files are read in the
   browser and never uploaded. Imports are capped at 5 MB.
3. The table's first row names the series; the first column holds the category for each row.
   Commas, tabs and semicolons all work. Blank cells are treated as missing values and are
   reported, never dropped silently.

Validation messages appear under the input, and any error blocks the preview and the export
command. Fix the data and the chart returns. Render provenance is shown under every chart as a
`Data:` footer so a chart never claims a source it does not have.

**Chart look** (right panel) gives charts the newsroom finish used in economics videos: a calm
background, horizontal gridlines only, a short accent tag above a bold title, thick lines named
at their ends in their own colour (no legend), rounded bars and gaps between pie slices. Pick a
palette — Newsroom (default), Salmon paper, Explainer bold, Colour-blind safe, Classic
categorical, Documentary dark, Muted grey + one — and edit any colour. Each line, slice and (with
one series) each bar gets its own colour; for bars, "Colours follow" chooses each bar or each
series. "Use the matching clean background" sets the background the palette was designed on.

**Moments (point things out)** (left panel) follow the narration: at a time you set, the chart
circles a value with a hand-drawn loop, points a curved arrow at it, highlights it with a ring and
a label badge, or shades a period, fading everything else back and optionally pushing in on it;
then it lets go so the chart is back to normal before the next fact. Type one line per moment —
`0:03 circle 2008 | The crash`, `0:08-0:12 arrow 2010 China | {series}: {value} | zoom 1.5`,
`0:14 period 2009 to 2011 | Recovery`, `0:20 highlight 2024 | Today` — or add and edit them in
the list (kind, category, series, label, start and let-go time, draw and let-go length, how much
to fade the rest, push-in, label side and colour). Times are in seconds so they match the
narration, and are never stretched when the clip length changes.

## Make a text card

Switch to **Text Card** in the top bar. The left panel holds the card's text:

1. Fill in a **Title**, **Subtitle**, **Body** and **Footnote**. The body is multiline and keeps
   the line breaks you type exactly, so you control where lines fall.
2. List **Emphasised phrases** one per line. Every occurrence in the card's text picks up the
   accent colour and a heavier weight.
3. Set the typography and layout in the **Typography** section: bundled font family, size, weight,
   alignment, line height, letter spacing, maximum width, block position, background and accent
   colour, and whether the accent bar and rules are drawn.

Text cards use two bundled, self-hosted fonts — Inter Variable and Source Serif 4 Variable, both
SIL OFL — so a render never depends on a webfont request.

## Animate the text card

The right panel exposes the eight presets: fade in, slide in, mask reveal, line-by-line,
word-by-word, typewriter, highlight bar and animated underline. Each has its own start frame,
duration, easing and hold. Line-by-line and word-by-word work from the text you wrote: manual line
breaks set the rhythm, and empty lines still take a beat. The typewriter types the title and body,
then fades the subtitle and footnote in. Highlight bar and animated underline draw under a title and
fall back to a plain fade when the card has no title.

**Counter tag** turns the title into a number that counts up on a printed cream tag with a dotted,
offset red shadow, over a field of scattered dashes — the look of a hand-made explainer. Type the
final figure as the title (`$1,000,000,000,000`, `£4.5bn`, `12 400 km`, `€1.234,56`): the symbol,
grouping and decimals are copied from it, or switch off "Count to the number in the title" and
type the number, symbols and format yourself. The count runs over the preset's start frame and
duration with its easing, spins the last digits while it is moving fast, and can keep climbing at a
set amount per second once it lands, like a debt clock. The **Counter tag** panel sets the start
value, entrance (pop, slide up, drop, fade, cut), position and tilt, typeface, size, weight,
narrowness, letter spacing and colours, tag padding and printed roughness, shadow colour, offset and
dot density, and the dashes' colour, number, length, thickness and hand-drawn shiver. "Use the teal
background" sets the background it was designed on. A subtitle or description, if the card form
includes one, sits centred under the tag.

## Move a still photograph

Switch to **Picture Animation** in the top bar. The left panel holds the source image:

1. Import a **PNG** or **JPEG** up to 40 MB. The image is read in the browser and embedded into the
   project; nothing is uploaded, and the original file is never modified. A source larger than 1.5×
   the frame's long edge is downscaled to that edge when embedded, and the embed size is reported.
2. Set the **Subject** in the **Framing** section. The preview draws the start and end camera
   rectangles over the still and a marker where the preset will aim; click the subject in the
   still, or drag the marker, or type **Subject X** and **Subject Y**.
3. Choose a **Camera move** in the right panel: push in, pull back, pan left to right, pan right to
   left, tilt up, tilt down or custom. A preset writes the start and end keyframes from the subject
   and the animation window (start frame, duration, easing, hold). Add an intermediate keyframe to
   pass through a point mid-move; editing a keyframe by hand switches the move to **Custom** rather
   than discarding the edit.
4. Turn treatments on only if the plate needs them: **brightness, contrast, saturation, vignette,
   film grain and gentle blur**, all off by default. They are colour maths, a gradient and a
   seeded noise field applied to the source pixels — the composition never generates or alters
   subject matter.

The camera is always clamped to the safe bounds, so the move can never reveal a blank edge: at any
zoom the still covers the frame. Resolution is checked against the embedded pixels, so zooming past
what the image can carry raises a warning instead of rendering a soft frame.

Validated errors (missing image, malformed focus or treatments, a move that falls outside the
clip) block the preview and the export; advisory warnings (high zoom, unseen duplicate keyframes,
heavy treatments) are listed but do not block.

## Annotate a document page

Switch to **Article** in the top bar. The left panel holds the page:

1. Import a **PNG**, **JPEG** or **PDF** (up to 40 MB). Images are read in the browser and
   embedded into the project exactly as imported — the pixels are never regenerated or
   re-typeset. A PDF is rasterised in the browser through pdf.js; if it has more than one page a
   page picker appears so you choose which page to embed. Nothing is uploaded and the original
   file is never modified.
2. The **Page rendering** control chooses how the page is shown. **Source page** (the default)
   shows the imported pixels untouched. **Re-typeset** — only when you select it — reveals a text
   box where you can paste your own editorial layout; nothing is transcribed or rewritten from
   the imported page.
3. Draw on the page from the stage toolbar: **Freehand underline**, **Circle**, **Rectangle**,
   **Arrow** and **Highlight band**. Marks are stored in normalized document coordinates inside
   the same camera transform as the page, so they stay glued to the page through every camera
   move. The **Select** tool picks a mark on the stage; the right panel lists every mark with its
   colour, stroke width, opacity, timing (start frame, duration, easing) and a **persist after**
   flag. Strokes reveal progressively along their path, arrow heads land at the end of the
   reveal, and non-persisting marks fade out.
4. The camera is the same clamped document camera as Picture Studio: push in, pull back, pan, tilt
   or custom keyframes, always covering the frame.

Blocking validation (no page, malformed marks) pauses the preview and withholds the export, just
like the other modules. The article sample renders with `npm run render:samples` and checks that
the page content, the marks and their progressive reveal actually reach the MP4.

## Animate a map

Switch to **Map Animation** in the top bar. The map is built from Natural Earth data bundled with
the app (258 countries with their borders, 1,251 cities, 477 rivers), so it works offline and
every country, city and river is drawn from real geography, never generated. Every value below is
editable; nothing is fixed.

- **Map style** — **Clean vector** draws sea, land, borders, coastline, an optional
  latitude/longitude grid and rivers. Pick a palette (Editorial light — the default — Editorial
  dark, Warm paper, Classic atlas, Night, Blueprint, Archival, Monochrome, Political) and change
  any colour afterwards. Each palette also carries matching accents in the newsroom style: a
  neutral base, one strong highlight colour with a darker outline, a contrasting route colour, a
  short set of distinct colours for several highlights at once, marker, data-map ramp and title
  colours. Choosing a palette recolours highlights, markers, routes, data and title to match
  (switch that off to keep your own), and **Recolour items to match** does it on demand. Land can be one colour,
  **Political** (Natural Earth's colour groups, so neighbours never share a colour) or **By
  continent**, each using an editable list of land colours. **Relief image** imports a world relief
  image (a 2:1 equirectangular PNG or JPEG, such as Natural Earth NE1/NE2 shaded relief or NASA
  Blue Marble) and reprojects it to the map's projection so the borders, routes and labels sit
  exactly on it; brightness, contrast, saturation, opacity and a land-colour tint are adjustable.
  Choose the embed size (4096, 6144 or 8192 px) before importing: larger stays sharper when the
  camera zooms in, at the cost of a larger project file.
- **Map shape** — **Flat, fill the screen** (the default: the map always covers the whole frame,
  wraps round sideways so the camera can cross the Pacific, and never shows past its top or
  bottom edge; Mercator or Equirectangular), **Flat, whole world** (the oval world with the
  "outside the map" colour around it; any projection) or **Globe** (a 3D globe the camera turns
  to face each keyframe, with adjustable size, shading, glow and glow colour).
- **Projection** — Natural Earth, Equal Earth, Equirectangular or Mercator, with the centre
  longitude and Antarctica on or off.
- **Story (follow the narration)** — type one line per beat of the narration with the time it is
  said: `0:04 Germany`, `0:09 France, Belgium | spread`, `0:15 Berlin -> Moscow`, `0:21 Moscow |
  zoom 5`, `0:26 Middle East | label: The oil states`, `0:30 world`. Countries, continents,
  Natural Earth regions and common groups (EU, Middle East, Southeast Asia, Scandinavia, BRICS,
  OPEC…) become highlights, a city becomes a marker, `A -> B` becomes a route, and `world` pulls
  back. **Build** writes the camera keyframes (holding on each view until the next line is said,
  then travelling and framing the next area automatically, on flat maps and the globe), the
  highlights, routes and markers, timed to land as the camera arrives and to fade as the next beat
  starts (or stay on to build up). Pacing, colours (next palette colour each step or all one),
  how far other countries fade back, framing space and the clip length are set in the panel, and
  every generated item stays editable in the sections below. Rebuilding replaces only what the
  story made.
- **Camera** — keyframes of frame, longitude, latitude and zoom (search a city or country to aim
  at it). Between keyframes the camera either glides straight or **flies** (pulls out and comes
  back in), with an adjustable flight height and easing.
- **Highlights** — groups of countries (search, or add a whole continent or region) shown as a
  fill, an outline, or both, one after another, with pulse, a "fade other countries" focus, an
  optional fade-out, and either each country's name or one custom label. A highlight either
  **fades in** or **spreads** like an invasion: the colour advances across the country from a
  starting point (any city or coordinate, or the country's middle) or as a front line moving in a
  chosen direction, with an adjustable ragged edge and an optional front-line stroke. Labels can be held back
  until the camera is zoomed in past a chosen level.
- **Routes** — great-circle, arc or straight lines between any two places, drawn progressively
  with an optional arrow head, moving dot, end-point dots, dashes and place names.
- **Markers** — dot, ring, pin or square at any place, with a pulse and a label.
- **Data map** — paste a two-column table (country name or ISO code, value) to shade countries on
  a linear, logarithmic or quantile scale, smooth or in 2–9 steps, with low/middle/high colours, a
  legend, value labels, and a reveal that can run lowest-first, highest-first, west-to-east or in
  table order. Rows that do not match a country are listed, never guessed.

Blocking problems (relief style with no image, impossible camera keyframes) pause the preview and
withhold the export; everything else is a warning. The map sample renders with
`npm run render:samples map` and checks that the sea, land, camera move, highlight and routes reach
the MP4. The bundled data is regenerated from the Natural Earth downloads with
`python3 scripts/map-data/build_map_data.py <folder with the unzipped files>`.

## Turn a photo or video into old film

Switch to **Vintage Film** in the top bar and import an image (PNG/JPEG, embedded in the project)
or a video (MP4, M4V, MOV or WebM). A video is copied into this project's `media/` folder by the
local dev server and played back from there, so `npm run dev` must be running to import, preview
and render videos; the project file stores the path, not the video itself.

- **Presets** — 1920s silent film, 1940s newsreel, Faded photograph, Sepia archive, Clean black and
  white and Worn reel. Every value stays editable afterwards.
- **Tone** — black-and-white amount, tint colour and strength (brown for sepia), brightness,
  contrast, faded blacks and softness.
- **Shadow box** — a dark, feathered frame inside the picture (box like a projector gate, or oval)
  with darkness, reach and softness, plus rounded corners and soft edges that feather the picture
  into the black instead of a hard cut.
- **Title text** — an optional retro title at the top or bottom (show/hide), with a second line,
  classic serif or plain sans, size, colour, letter spacing, capitals, decoration (none, rules with a
  diamond, or a double box), a soft shade or dark band behind it for bright footage, distance from
  the edge, whether it is printed on the film (shakes, flickers and gets grain with the picture) or
  sits steady on top, and when it fades in and, optionally, out.
- **Film** — grain amount and size, flicker, gate weave, scratches, dust and hairs, and film speed
  (24/18/16/12 fps holds each picture for several frames, like an early projector).
- **Frame** — 4:3 film or 1.37 Academy with black bars at the sides, or full frame; fill or show all;
  a focus point; for stills a slow push in; for videos a start point, playback speed (silent films
  often ran a little fast), and whether to keep the original sound and at what volume.
- **Fades** — up from black at the start and down to black at the end.

Every effect is driven by the frame number with a fixed seed, so the preview and the MP4 match and
re-rendering gives the same grain and scratches. **Render MP4** exports the clip; **Save this frame
as PNG** writes a single frame as an image next to it, which is how a photo is converted to an aged
still. The vintage sample renders with `npm run render:samples vintage` and is checked for black and
white, black side bars and a shadow box darker at the edges than the centre.

## Export the chart to MP4

Set the **Filename** and **Output directory**, then press **Render MP4** in the export panel. The
render runs in the local render process that `npm run dev` starts alongside the app; the panel
shows real progress, offers **Cancel**, and only reports success once the file is on disk. After a
successful render, **Reveal** opens the file's location in Finder.

The output path must be absolute (`/Users/you/Movies/clip.mp4`) or project-relative (`./out/clip.mp4`).
Rendered files are written straight to that directory; the editor never overwrites anything else,
and it cannot read or reveal paths you did not just render.

If the render process is unreachable (for example when serving a production build, which has no
Node side), the panel says so and falls back to the manual path: it prints the exact Remotion CLI
command and offers a `render-props.json` download so you can run it in a terminal.

## Preview compositions in Remotion Studio

```bash
npm run remotion:preview
```

## Render every sample from the command line

```bash
npm run render:samples
```

Renders and checks the samples in `samples/projects/*.json`, writing `out/sample-line-chart.mp4`,
`out/sample-bar-chart.mp4`, `out/sample-pie-chart.mp4`, `out/sample-text-card.mp4`,
`out/sample-picture.mp4`, `out/sample-article.mp4`, `out/sample-timeline.mp4` and
`out/sample-map.mp4`. This path does not need the dev server and
is the one to use in CI. Pass a sample key to render just one, for example
`npm run render:samples picture`. The picture and article samples are generated synthetic test
pages; run `npm run make:sample-picture` or `npm run make:sample-article` to regenerate them.

## Test and verify

```bash
npm test           # unit tests for parsing, validation, geometry, camera, text, annotations, animation, serialization and render paths
npm run check:render                                       # checks out/chart.mp4
npm run check:render -- out/sample-bar-chart.mp4 --type=bar
npm run check:render -- --type=text
npm run check:render -- --type=picture
npm run check:render -- --type=article
npm run check:treatments
npm run check:output                                       # DaVinci Resolve compatibility of every sample MP4
```

`check:render` decodes real frames from the MP4 and asserts that the composition is actually drawn,
that it animates over time, and that it fills a sensible area of the canvas. Charts are checked for
a drawn, animating series; text cards are checked for a block that grows as the preset runs and
keeps its type and accent colour; pictures are checked for a frame that is fully covered (no blank
border), carries the still's content, and changes framing over the clip; article pages are checked
for document content, mark colour and progressive reveal across the clip. `check:treatments` renders
the picture sample three ways and measures that brightness lifts the frame, saturation −100 removes
colour, and vignette plus grain darken the corners and raise pixel noise. Both fail on a blank or
static output, so they catch the failure that "the command exited 0" would hide.

`check:output` verifies the container contract instead of the picture: it runs Remotion's bundled
`ffprobe` over every sample MP4 and asserts H.264 in `yuv420p` with limited-range bt709 colour,
1920×1080 at 30 fps, the exact frame count each sample project declares, no audio stream, and an
mp4 container — the combination DaVinci Resolve imports without conversion. All render paths pin
this explicitly (`--pixel-format=yuv420p --color-space=bt709`), so a Remotion upgrade that quietly
changes an encoder default fails this check rather than your timeline.

## Why renders need `--chrome-mode=chrome-for-testing`

Remotion renders by driving a real Chrome build. Its default `chrome-headless-shell` mode
crashes on macOS before any frame is drawn: the browser process aborts with
`icudtl.dat not found in bundle`.

The cause is in Chromium itself. On Apple platforms, `base::i18n::InitializeICU()` resolves the
ICU data file through `apple::PathForFrameworkBundleResource()`, which looks inside a framework
bundle's `Resources` directory. `chrome-headless-shell` ships as a bare executable with no
`.app` bundle, so child processes launched from it can never resolve `icudtl.dat`. The check
fails, `CHECK(result)` aborts, and the browser then terminates itself with
`IntentionallyCrashBrowserForUnusableGpuProcess` — which makes a missing data file look like a
GPU fault.

`Google Chrome for Testing` ships as a real `.app` bundle with the expected `Contents/Resources`
layout, so the same lookup succeeds. All render and studio scripts therefore pass
`--chrome-mode=chrome-for-testing`. The first run downloads that browser once into
`node_modules/.remotion/`.

If you run `remotion render` or `remotion studio` by hand, pass the same flag or the render
will crash.

## Rendering from the editor

`npm run dev` serves the Vite app and a local render process on the same port. The export panel
POSTs the project to `/api/render`, then follows progress over Server-Sent Events. The process:

1. validates the project and the output path against the schema — including whether the module has
   a renderable composition at all,
2. builds (and caches) an esbuild/webpack bundle of the composition entry,
3. renders frames with Chrome, driving the composition for that module (`ChartScene` for Chart
   Studio, `TextCardScene` for Text Card Studio, `PictureScene` for Picture Animation Studio,
   `ArticleScene` for Article & Newspaper Studio) and encoding H.264 with the FFmpeg Remotion
   ships,
4. confirms the file exists and is non-empty before reporting success.

Progress, cancel (`makeCancelSignal`), and failure messages all come from the renderer rather than
being estimated in the UI. Nothing is written outside the resolved output path, and **Reveal** can
only open the directory of a render this process just completed.

The same project model drives both the preview and the render, so the exported file matches what
you were watching. The render process lives in `server/` and is only active while the dev server
runs; there is no in-app render available in a static production build yet.

## Save and reopen projects

The Projects view (top right) is the file desk for the active project:

- **Save** — downloads one `<project-name>.automation.json` file containing everything the editor
  knows: schema version, canvas, theme, content, animation, and every embedded asset, including
  re-typeset page pixels. The file is written to your browser's downloads folder; nothing is
  uploaded anywhere.
- **Open project file…** — picks a `.json` file and replaces the project in the editor (save
  first if you want to keep the current one). Files written by Save reopen losslessly, and the
  wrapped sample files in `samples/projects/*.json` open directly too. A file from a newer
  schema version is refused with a readable message instead of opening broken; an older version
  is migrated on open whenever a migration exists for it.

If a project references an asset whose embedded pixels are missing (for example after a
hand-edit), the picture and article panels show an error notice and a **Relink** button.
Choosing the original file again — PNG/JPEG, or the PDF a page came from — restores the pixels
while keeping the camera, marks and timing exactly as they were. Until the pixels are back, the
preview and export stay blocked with that notice rather than rendering an empty frame.

## Project layout

```
src/
  core/        project model, themes, fonts, sample projects, state store, validation, render helpers
    chart/     data parsing, validation and pure chart geometry
    text/      tokenising, preset maths, block metrics and text-card validation
    picture/   camera geometry, safe bounds, treatments, image import and validation
    article/   article import (PNG/JPEG/PDF), annotation geometry and hit testing, validation
    map/       bundled Natural Earth data, projections, camera paths, routes, data-map scales, validation
    vintage/   old-film presets, frame-seeded wear (grain, flicker, weave, scratches, dust), media paths, validation
  engine/      Remotion entry point, root composition, fonts, animation engine, compositions
    charts/    shared chart frame plus line, bar and pie
    text/      text card scene and its eight presets
    pictures/  picture scene with the clamped camera and treatments
    articles/  article scene with the document camera and the annotation layer
    maps/      map scene: vector or relief map, camera, highlights, routes, markers, data map
    vintage/   vintage scene for stills and videos
  ui/          workspace shell, panels, timeline, editor stage, views
server/        local render process (/api/render, /api/render/still) and video store (/api/media) served by the dev server
media/         videos imported into the Vintage Film studio (created on first import)
samples/
  projects/    sample projects, shaped as Remotion props for --props
scripts/
  check-render.mjs       render smoke check for one output
  check-treatments.mjs   pixel checks for the picture treatments
  render-samples.mjs     render and check every sample
  make-sample-picture.mjs  regenerate the synthetic picture sample
  make-sample-article.mjs  regenerate the synthetic document page and article sample
  map-data/              rebuild the bundled map data from Natural Earth (Python 3, no packages)
out/                   rendered video and extracted frames (not committed)
```

## Known limitations

- Imported videos live in `media/` and are served by the dev server, so rendering a video clip with
  the manual CLI command also needs `npm run dev` running (it fetches the video from
  `http://localhost:3000`). Moving a saved project to another machine means copying `media/` too.

- One render job at a time, and no queue. Starting a second render while one is running is not
  possible yet, which matches the specification's "single active render job".
- In-app rendering needs the dev server's Node process. A static production build (`npm run build`)
  falls back to the manual CLI path.
- Export is H.264 MP4 at 30 fps, 1920×1080. 60 fps and transparent-background export are planned
  and are separate settings; H.264 MP4 cannot carry transparency.
- Re-typeset mode is a plain page with pasted text. There is no OCR and no automatic layout
  reconstruction; the source page is always the pixels you imported, and nothing is transcribed or
  rewritten from it.
- PDF pages are rasterised in the browser at up to 1.5× the frame's long edge and become image
  assets. There is no vector text extraction or embedded-font handling.
- Freehand ink marks are point-simplified on commit, so very fine hand detail is softened; mark
  selection hit-tests bounding boxes and paths, so overlapping marks select the most recent one.
- Picture camera moves interpolate straight between keyframes along one axis for the pan and tilt
  presets; diagonal moves need custom keyframes. Motion blur, parallax and a curve editor are not
  implemented. The safe-bounds clamp is always on.
- Picture assets are embedded inline in the project JSON, so a project with several large stills
  grows with them. Save and open treat that single file — project plus assets — as the unit that
  travels, so there is no separate assets folder that can go missing; a multi-file project layout
  was deliberately not introduced.
- Text cards render as DOM text, so they depend on the bundled fonts being present; a project that
  names an unbundled font stack falls back to the closest bundled face, and validation now warns
  ("font-not-bundled") when a stack quotes no bundled family. Text layout is validated
  with a character-width estimate rather than real measurement, so its overflow warnings are
  conservative.
- CSV import reads the first sheet and treats the first column as categories and the first row as
  series names. There is no column-mapping step, and imports are capped at 5 MB.
- Pie charts use one series; multi-series or negative data is reported as an error rather than
  guessed at.
- The Projects view lists the active project with Save and Open (see "Save and reopen projects");
  it does not manage a library of many projects. The Themes view remains a read-only summary.
- `npm run build` emits a ~1.4 MB main chunk plus separate chunks for `pdfjs-dist` and its worker,
  so the PDF page importer is only fetched when a PDF is actually imported.
- Zod is pinned to the exact version Remotion expects; `npm run render:samples` warns loudly if it
  is bumped.
- Unit tests cover parsing, validation, chart geometry, the project schema, camera geometry,
  annotation geometry, frame interpolation, project serialization and migration, the render
  server's disk-space arithmetic and render-path validation.

## Documentation

- `PROJECT_SPEC.md` — the specification this project is built against
- `TASKS.md` — phase-by-phase checklist and current status
- `ARCHITECTURE.md` — module boundaries, data flow and rendering decisions

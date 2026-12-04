# Automation.Studio — Documentary Motion Studio

A local-first documentary motion-graphics application for building video assets for economics
documentaries and editorial YouTube videos.

It is a conventional graphics and rendering tool, not an AI video generator. Every animation is
generated programmatically from your own source material with deterministic frame-based
rendering, and finished clips are exported as MP4 for use in DaVinci Resolve.

Sections: Motion Graphics, Chart, Timeline Animation, Map Animation, Match Cut, Vintage Film and Clean
Screenshot, chosen from the section menu at the top left. Text Card, Article & Newspaper and Picture Animation were retired from the app (their
code and old project files remain readable; a slow push on a photo is now a Motion Graphics
picture with "Slow push-in"). Every section starts on the same studio background — clean
off-white with the faintest warmth, almost no grain and barely any edge shading — and the
Background panel's "Use the studio background" brings any project back to it.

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

## Edit

The full reference for every beat is in [docs/EDIT_BEAT_GUIDE.md](docs/EDIT_BEAT_GUIDE.md).

**Edit** (first tab, formerly Motion Graphics) turns typed beats into a finished 1080p, 30 fps MP4
with no sound, ready to drop onto a Resolve timeline. Every edit uses one look: charcoal
background (#1B1C1E), off-white text (#F2EFE8), and one green (#00D45A) for every highlight,
heavy word, rule and stamp. A single texture layer (fine grain, a faint flicker, a vignette and
the odd speck) sits over everything, so stills, text and graphics read as one piece of film.

Stills are cut together with `shot` beats:

```
0:00   shot "Shenzhen 1980"
0:00.4 dateline "Shenzhen" "1980"
0:01.2 text "A fishing town of *30,000 people*." | at 50% 80%
0:04   shot "Dock worker" | dissolve
0:04.8 lower "Chen Wei" "Dock worker, Shekou port"
0:08   shot "Party official" | whip left | punch in
0:12   shot "Shenzhen 1980" | dip | pull out
0:16   shot "Dock worker" | flash | focus 30% 40%
0:19   shot "Party official" | burn | archival
```

- **Cuts:** `cut` (the default), `dissolve`, `dip` (through black), `whip left/right/up/down`,
  `push …`, `slide …`, `glide …`, `zoom through`, `flash`, `burn`. Add a length such as
  `dissolve 1.2s`.
- **Moves:** each shot picks a different slow move from the last one unless you name it:
  `push in`, `pull out`, `punch in`, `drift left`, `drift right`, `rise`, `sink`, `hold`.
  `focus 30% 40%` sets where a push heads; `handheld` adds a slight shake.
- **Grades:** `neutral` (default for shots), `archival`, `film`, `bw`, `sepia`, `warm`, `cold`.
- **End:** `end` stops the edit there, so the MP4 is exactly that long; `end | dip` fades to black.
- **Lower thirds and datelines:** `lower "Name" "Description"` and `dateline "Place" "Year"`
  stay fixed to the frame while the picture moves, and leave after a few seconds or at the next shot.
- Text that came in during a shot leaves when the next shot cuts in.

**Layouts and finishing:**

```
0:00   letterbox                                   # bars close to 2.39; "letterbox 2" for 2:1
0:00   shot "Shenzhen 1980" | focus pull | sweep
0:04   split "Dock worker" "Party official" | wipe left
0:08   grid "Shenzhen 1980" "Dock worker" "Party official" | iris
0:12   letterbox off
0:12   shot "Shenzhen 1980" | blinds | bleach
0:13   inset "Party official" | right
0:16   split "Shenzhen 1980" "Dock worker" | across | dissolve
0:19   grade faded                                 # every shot after this
0:19   shot "Party official" | wipe up | defocus
```

- **Split screens:** `split "A" "B"` (up to three) side by side; `| across` stacks them. Panels
  uncover one after another (`| stagger 0.5` changes the gap) and each keeps its own slow move.
- **Collages:** `grid "A" "B" "C" …` (up to nine) in two or three columns; tiles settle in one by one.
- **Picture-in-picture:** `inset "A"` puts a small framed photo bottom right; `| left`, `| top right`,
  `| big`. It leaves at the next shot.
- **Letterbox:** `letterbox` closes black bars over everything until `letterbox off`; lower thirds and
  datelines move inside the bars.
- **Reveals:** `wipe left/right/up/down` (soft edge), `iris`, `blinds`, alongside the cuts above.
- **Focus and light:** `focus pull` starts soft and sharpens, `defocus` goes soft before the next
  shot, `sweep` passes a band of light across once.
- **Grades:** also `faded`, `punchy`, `night`, `bleach` (bleach bypass) and `emerald` (channel green).
  `grade X` on its own line sets the grade for every shot after it.

**Maps, charts and timelines** are shots too: they cut in and out like any picture, in charcoal and
green, under the same texture layer. (The separate Map, Chart and Timeline pages are gone from the
menu; their drawing lives on inside these shots.)

```
0:04   map | dissolve                    # or: map China | names   (first beat on the same line)
0:04.3 > China | names
0:07   > Shenzhen
0:09.5 > Shenzhen -> Hong Kong
0:13   chart line "China's economy" "trillion US$" 1980=0.19 1990=0.36 2000=1.21 2010=6.09 2020=14.69 | source "World Bank"
0:20   timeline 1978 "Reform begins" 1980 "Shenzhen zone" 1992 "Southern tour" 2001 "Joins the WTO" | dissolve
0:27   chart bar "Share of world exports" "%" "1980"=1 "2000"=4 "2020"=15 | wipe left
```

- **Maps:** `map` starts a map shot; every line after it that starts with `>` is a map beat, timed
  from the edit's clock. All the map beats work: countries, regions, cities, routes
  (`A -> B`), `names`, `label: text`, `zoom 4`, `spread`, `invade | icon tanks`, `strike`,
  `[FLAG:…]` and `[PORTRAIT:…]` badges, `area`, `range`, `measure`, `era 1938` and headlines.
  `globe` instead of `map` draws a 3D globe. `| title "…"` adds a title.
- **Charts:** `chart line|bar|pie "Title" "unit"` then `label=value` pairs. Several series:
  `1980=0.19/0.30 1990=0.36/0.6 | series "China" "US"`. Quote labels with spaces. `| source "…"`.
- **Timelines:** `timeline` then years, each with an optional quoted caption; the cards stack in
  turn. `| stop 1992` lands on a year; `| strip` scrolls a year strip instead.

**Articles:** `article "Source" "Headline" | by "…" | date "…" | section "…" | tilt up` sets a
newspaper, journal or book passage on a tilted page that drifts the way it leans; `>` lines add the
paragraphs, and `*words*` or `highlight "phrase"` sweep a green marker over the lines in context.
`| paper` gives cream newsprint. See the beat guide for the full form.

`style clean` or `style notes` still switch to the older explainer looks.

## Motion Graphics (beats reference)

**Motion Graphics** (first tab) builds explainer scenes from your own pictures, icons and vectors:
pictures and sketches (white paper blends into the background), orange tags, underlined labels,
headings, caption boxes, big numbers and stat cards that count up, progress bars and ring gauges,
country flags, emphasis pulses for tense moments, bold or thin curved arrows,
weaving flow ribbons from several sources to one target, dotted pin lines, soft circles behind
things, a faded echo of the scene behind it, and camera push-ins. Every element has its own place,
size, rotation, colours, entrance (fade, rise, drop, slide, pop, zoom, wipe, draw, typewriter,
blur), exit, easing and on-screen motion (float, pulse, slow push-in), all timed in seconds so
they match the narration and never stretch when the clip length changes.

1. **Input material** — 84 built-in sketch icons (including a military set: tank, warship, aircraft carrier, submarine, fighter jet, helicopter, drone, artillery, missile, nuclear bomb, radiation, soldier, troops, paratrooper, bunker, radar, satellite) drawn by the app in the scene's colours
   (factory, office, city skyline, bank, government, house, warehouse, shop, hospital, school,
   port crane, cargo ship, truck, car, electric car, train, plane, oil barrel, oil pump, power
   plant, wind turbine, solar panel, battery, chip, gear, engine, coins, money bag, banknotes,
   rising and falling charts, globe, document, stack of papers, worker, people, wheat, shopping
   cart, scales, shield, light bulb, flag, payment, wallet, handshake, percent, borrowing,
   investment, population, poverty, conflict, power, zone, sanctions, migration, container,
   water, fire, receipt, calculator, target, warning, inflation and unemployment), so a scene
   needs no imports. Beats find them by name
   or a related word (`image central bank`, `image tariffs`, `icon ev`). You can still upload your
   own pictures (PNG, JPEG, WebP, GIF or SVG, several at once); an upload with the same name wins.
2. **Story (follow the narration)** — one beat per line, e.g.
   `0:00 image factory | center | pop | disc`, `0:01.5 tag "German industry" | below factory`,
   `0:04 arrow factory -> battery`, `0:09 stat "4.2 MILLION" "Scientists & engineers" | icon engineer`,
   `0:12 flow railway, factory, wind -> approved`, `0:14 pins "Underinvestment" "Bureaucracy"`,
   `0:15 meter "72%" "Renewables" | icon wind-turbine | segments 10`,
   `0:16 gauge "63%" "Debt"`, `0:17 flag DE "Germany" | round`, `0:18 pulse factory | beacon`,
   `0:19 focus battery | zoom 1.4`, `0:20 wide`, `0:21 clear`. "What the story understands"
   lists every command and setting. Meters, flags and pulses use the same 41-country flag set and
   thematic icons as Map Animation. Anything without a place is laid out automatically. Build
   replaces only what an earlier build made, and can set the clip length.
3. **Elements** — everything built (or added by hand) is listed back to front; open one to edit
   it, reorder, duplicate, hide or delete.
4. **Scene** (right panel, Animation) — accent, ink, card and muted colours; the echo layer;
   slow push across the clip; camera moves (arrive-at time, centre, zoom); fade up and down.

### The clean explainer look

Start a story with `0:00 style clean` for a clean, realistic explainer look: soft ivory paper with a
fine grain and a light in the middle, built-in drawings in deep teal tones, amber for money and
highlights, a vermilion pen for marks and green ticks. Objects sit on the page with soft shadows
(tiles, cards, coins, stacks), so it reads like a hand-built edit rather than flat clip art.
Everything follows the beats:

| Beat | What it shows |
|---|---|
| `box "People's Bank of China" \| above pboc` | A solid label box joined to the drawing by a short stem; long names break evenly. |
| `country China` (or `country France "FRANCE"`) | The country's shape in the main colour with its name inside (any country in the map data). |
| `figure "$156"` then `chip "GDP per person, 1978" \| below $156` | A plain dark figure, and a solid teal pill with an amber dot under it. |
| `link pboc -> china \| carry "Government bond"` | A rail between two things; the document rides along it to the far end. |
| `conditions "Condition 1" "Condition 2" … \| right of reforms` | One line from the drawing splitting into a branch per entry. |
| `fill conditions 2 "Let farmers sell surplus crops"` | That entry shows faded until this beat, then its real words. |
| `check conditions` / `check conditions 2` / `strike conditions 4` | Ticks (all in turn, or one), or a red highlighter through an entry. |
| `person "Deng Xiaoping" "1978 – 1989" \| image deng` | A portrait card: photo, name (surname bold), dates. Cards line up across the middle. |
| `balance worker bank \| size 900 \| center`, then `load scale`, then `tip scale right \| over 1.4` | A two-pan scale: the left pan takes the first drawing and the right the second; `load` fills both pans, `tip` drops one side while the other lifts, and `swap scale left money-bag` changes a pan's drawing. |
| `cross deng` / `dim deng` | A pen X across it; or fade it back to grey once the story moves on. |
| `typed "Joined the WTO in 2001" \| below jiang` | Typewritten words, typed as they are said. |
| `chain "A country that cannot feed itself" "cannot save" \| stagger 1.6` / `add chain "…"` | Statements down the middle joined by amber dots, each written in turn (`\| typewriter` for typed machine letters). |
| `arrow card -> caption` | In this look a fine curved arrow in the main colour. |
| `node "Commercial bank"` (or `\| icon bank`, `\| image Soros`, `\| round`) | A badge: the drawing that fits its name (or a black-and-white photo) on a light rounded tile with a soft shadow (a circle with `\| round`), its name on a light pill below. Badges line up across the middle. |
| `spokes pboc 6 \| icon bank` (or `spokes pboc "Bank A" "Bank B"`) | Smaller badges round a hub, each joined by a dashed line that runs out first; the space under the hub stays clear. |
| `send bank -> pboc "¥7 billion"` / `exchange bank <-> pboc "¥7 billion" "$1 billion"` | Coins carrying the currency sign travel along a dashed line, with the amount on a chip; `<->` runs a line each way. `send all -> pboc` and `send pboc -> all` use every spoke; `\| coins 5`, `\| token $`, `\| steady`. |
| `tray \| below pboc \| token $ \| as reserves` then `deposit reserves 5` | A tray joined under a badge that coins drop into; it widens, then grows a row, as they arrive. |
| `grid 19 bank \| as banks` | The same drawing many times over, popping in row by row. |
| `stamp banks` / `0:37-0:41 stamp banks` / `stamp ecb \| badge document` | A small red document badge on every tile (or on one thing); with a time range they come off again in reverse. |
| `stack 9 \| behind eu \| as fund` | Bundles of notes built up layer by layer, behind a building and above its roof (or on their own). |
| `take fund 4 \| at 52% 60% \| as loan` | Lifts the top layers off a stack and slides them to their spot; the gap stays as pale ghosts. |
| `flag France on treasury` | A small flag on a pole planted on the roof. |
| `spotlight manager` | A ring sweeps round a badge to single it out. |
| `corner "Simplified explanation"` | A quiet note in the bottom-left corner that stays through every scene. |

**Pictures are asked for in the beat.** `person "Hu Jintao" …` looks for an upload called Hu Jintao
(or name another with `| image …`). Until it is uploaded the card shows a grey "picture needed"
placeholder, and Build lists every missing picture by name. The same goes for `image "IMF building"`, and for
a badge whose name no built-in drawing fits (`node "George Soros"` asks for a picture called George Soros).

### Parallax shots (2.5D photos)

A documentary-style shot made from photographs: the first picture fills the frame far back, each
cut-out stands in front of it, and a slow camera move shifts every layer by its own depth. The
title floats between the background and the subject, and grain, drifting dust, a vignette and a
slight hand-held drift finish it.

```
0:00-0:08 parallax "Shenzhen 1980" + "Party official" right | push in | title "Shenzhen, 1980" | caption "A fishing town of 30,000 people"
0:08-0:15 parallax "Shenzhen 1980" + "Dock worker" left small + "Party official" right near | orbit | grade warm | fog
0:15-0:21 parallax "Shenzhen 1980" | pan right | grade bw
```

| Part | What it does |
| --- | --- |
| `"Background" + "Cut-out" + …` | Pictures by upload name, back to front. The first fills the frame (softly out of focus when cut-outs stand in front); later ones are cut-outs standing on the bottom edge. |
| `left` / `right` / `small` / `big` / `huge` / `near` / `far` after a cut-out | Where it stands, how tall it is, and how close to the camera (nearer moves more). |
| `push in`, `pull out`, `pan left`, `pan right`, `rise`, `sink`, `orbit`, `drift` | The camera move, spread across the shot's length (`0:00-0:08`, or until the next clear). Defaults: push in with cut-outs, drift for a single photo. |
| `grade film` / `bw` / `sepia` / `warm` / `cold` / `none` | Colour grade for the photos (film by default). |
| `depth 1.5` | How strong the move is (1 is the house amount). |
| `title "…"` / `caption "…"` | Big words floating behind the subject; a small line in the lower left. |
| `fog`, `leak`, `no grain`, `no dust`, `no shake` | Low rolling haze, a warm light leak; turn off the grain, dust or hand-held drift. |

Cut-outs are PNGs with the background removed. On a Mac: right-click the photo in Finder →
Quick Actions → Remove Background, or open it in Preview and use Tools → Remove Background. A
missing picture shows a placeholder and is listed by name when you Build.

### Text colour, filling real objects and one continuous board

**Text stays ink-coloured.** There are no orange words, and no pills, strips or boxes behind text
(tags, chips, label boxes and badge names are plain words). Two marks colour the words that matter:

| In the beat | On screen | Use it for |
| --- | --- | --- |
| `*nearly a third*` | A yellow highlighter swipe behind the words | Words that need attention |
| `!!could not keep up!!` | The words in red | Heavy words: shocking, dangerous, anxious |

They work in every text beat, chains, typed captions, badge names, amounts on links and parallax
titles and captions (over a photo the marked words turn yellow or red, rather than getting a swipe).

**Fill a real object instead of a big figure.** `portion` fills the thing itself from the bottom up,
with the amount riding the fill line and counting up:

```
0:10 portion china 31% "of everything the world manufactures"   # the country fills to 31%
0:12 portion barrel 60%                                         # fills the barrel already on screen
0:14 portion people 8 in 10                                     # a row of ten figures, eight light up
```

If the object is already on screen it fills in place; otherwise the country, uploaded picture or
built-in drawing is brought in first. Counting (`8 in 10`) draws a row of that thing, one per count.

**Make room, don't cut.** While the narration stays in the same context, what is on screen stays
in frame and makes room for what comes next:

| Beat | What happens |
| --- | --- |
| `push back` | Everything on screen shrinks, fades and softens into the background; the new things come in front of it. |
| `push up` (or `push down`) | It rises (or sinks) and shrinks a little, freeing the lower (or upper) part of the frame. |
| `slide left` / `slide right` | It moves aside, freeing the other half. |

New things without a spot then stack, centred, in the freed space; captions and labels stay with
their object. Only when the story moves to a different context does anything leave the frame:
`next` glides the camera along the board to fresh space (`next down` glides downwards) and
`clear` starts over. A `corner` note stays fixed on screen through all of it.

**Photo cards** for people and subjects: `person "Deng Xiaoping" "Leader of China, 1978–1989"` or
`subject "Golden Temple, Amritsar" "Pilgrims at the sacred pool"`. A small, centred card in the
photo's own shape, the name under it in larger italics and the description in smaller italics.
The picture is asked for by name (or `| image …`); a placeholder shows until it is uploaded.

## Fonts

The studio uses five font pairs, and nothing else. Each pair sets three roles: **display**
(titles, headlines, big figures), **body** (labels, captions, running text) and **accent**
(quotes, typed captions, chart notes).

| Pair | Display | Body | Accent | Feel |
| --- | --- | --- | --- | --- |
| Inter / Tempting | Inter | Inter | Tempting | Clean and modern, an elegant script for names and quotes |
| Avant Garde / Cooper | Cooper | Avant Garde | Cooper | Warm and retro |
| Impact / Poppins | Impact | Poppins | Impact | Loud and urgent |
| Helvetica / Courier New | Helvetica | Helvetica | Courier New | Archival, typed documents |
| Bebas Neue / Montserrat | Bebas Neue | Montserrat | Bebas Neue | Cinematic all-caps titles |

**Choosing the pair:** open **Themes** and pick a pair. It applies to every module (motion,
maps, charts, timelines, text cards) and stays when you change colour theme.

**In beats:**

```
0:00 fonts bebas/montserrat          # everything from here on uses this pair
0:12 fonts impact/poppins            # switch for a tense stretch of the story
0:30 fonts project                   # back to the project's pair
0:05 title "1978" | font bebas       # one element in one face
0:06 quote "…" | font inter/tempting # one element in another pair
```

**Where each face comes from:**
- **Bundled with the app (free, SIL Open Font License):** Inter, Poppins, Montserrat, Bebas Neue.
  After pulling this change, run `npm install` once.
- **Part of macOS:** Helvetica, Courier New, Impact.
- **Paid faces:** Tempting (RGB Studio), ITC Avant Garde Gothic and Cooper Black. If one is
  installed on the Mac it is used; until then a free look-alike stands in: Great Vibes for
  Tempting, Didact Gothic for Avant Garde and Caprasimo for Cooper. A monetised video needs a
  commercial licence for the real paid face (Tempting's free download is for personal use only).

## Clean a screenshot

**Clean Screenshot** turns a screenshot's page colour — cream, grey, blue, any colour — white.
The page colour is found from the image's edges (or picked), anything within the tolerance turns
white with a soft edge so letters stay smooth, pale boxes of any colour can go white too, the
remaining text can be darkened or made black only, and the result re-cleans as you move the
sliders. **Save PNG** downloads the white version; **To Motion Graphics** adds it to that section's
pictures. As a clip, the page sits on the whole-white frame or on the studio background as a sheet
of paper with a shadow, with fit, margin and a slow push-in towards a focus point.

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
  back. Add `| callout "4.2M" "Jobs"` for a figure card, `| meter 72% "Renewables"` or
  `| gauge 63% "Debt"` for a bar or ring, or `| flag DE` for a country flag card; they anchor to
  the beat's place and animate in with the camera. **Build** writes the camera keyframes (holding on each view until the next line is said,
  then travelling and framing the next area automatically, on flat maps and the globe), the
  highlights, routes and markers, timed to land as the camera arrives and to fade as the next beat
  starts (or stay on to build up). Pacing, colours (next palette colour each step or all one),
  how far other countries fade back, framing space and the clip length are set in the panel, and
  every generated item stays editable in the sections below. Rebuilding replaces only what the
  story made.
- **Camera** — keyframes of frame, longitude, latitude and zoom (search a city or country to aim
  at it). Between keyframes the camera either glides straight or **flies** (pulls out and comes
  back in), with an adjustable flight height and easing.
- **Callouts** — stat, meter and flag cards anchored to any place, with an icon, accent colour,
  note, width and timing. The story commands above create them automatically; the editor section
  lets you place and fine-tune them by hand.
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

### Military and historical maps

Story beats can draw everything a war or border story needs. Every shape stays with its subject like
badges do, and labels move off badges and each other on their own.

- **Routes through stops** — `Normandy -> Caen -> Paris` draws one route through every stop. A town
  the place list lacks can be named with its coordinates: `Berlin -> Lodz 51.76, 19.46 -> Warsaw`,
  and a beat can stand on one too (`0:03 Kinmen 24.45, 118.38 | zoom 175`). A stop typed as bare
  coordinates (`24.52, 118.27`) is a point on the way and gets no name on screen.
- **Marker names** sit right of the point; add `left`, `top` or `bottom` to move one clear of icons:
  `marker "XIAMEN" at 24.48, 118.09 left`.
  A marker's name stays while the story is still on that subject, and leaves on a move away, a `clear`
  or a much wider shot (where it would pile onto its neighbours). A plain named place stays on wide shots.
- **Invasions are always tanks** (three of them), whatever icon the beat names, and the spread runs ahead
  of them. Give a spread room with `for 6s` or more; the next beat waits for it.
- **Boats and ships get no line under them** — only the icons cross the water. Unnamed points on a route
  get no dot.
- **Invading a place smaller than a country** — `| invade area a; b; c; …` spreads over a region drawn as
  points (an island city such as Xiamen), cut to the coastline, framed by the region, without dimming the map:
  `24.62, 118.08 -> 24.55, 118.12 -> 24.47, 118.11 | invade area 24.565, 118.06; 24.57, 118.15; … | for 3s | icon troops`.
- **Camera only** — a beat with `camera only` moves the camera without dropping a marker on its point, so a
  shot can be framed between two places (`Xiamen Bay 24.48, 118.26 | zoom 330 | camera only`). Close-ups go
  to zoom 400; the coastline turns angular that close.
- **A typed zoom on a route wins**: `| zoom 110` on a crossing inside a lit country frames the crossing,
  not the whole country.
- **Close-ups** — the camera zooms in to 200, close enough for a 10 km crossing (Kinmen, a beach). The
  Natural Earth coastline turns angular that close, so keep very close shots short. A lit country stays
  lit while any of it is still on screen, so zooming in on its coast keeps its colour.
- **Army movement** — `| advance` draws a solid line through the stops and `| retreat` a dotted one,
  with the units on it (`icon tanks`) and a ring marking where it ends. No arrows. A move that starts
  where an earlier one left the same units carries them on, so they never show twice.
- **Areas and lines** — `| area "OCCUPIED" 51,2.4; 49.7,-1.9; 47.2,6.1 hatched`,
  `| box 38.6,124 to 37.4,129.6 "DMZ"`, `| line "FRONT" 49.3,-1.2; 49.1,-0.4 dashed` (or `dotted`),
  `| parallel 38` or `| parallel 17 from 105 to 108` (named at its western end).
- **Range rings and distances** — `| range 50 km from Seoul "ARTILLERY RANGE"` draws a true
  distance ring (km, mi or nm; without `from` it rings the beat's place).
  `| measure Taipei -> Xiamen` draws a scale bar labelled with the distance (`no label` hides it,
  a quoted label replaces it).
- **Historical borders** — keep the historical-basemaps files (`world_1938.geojson`, `world_bc323.geojson`
  and so on) in the project's `geojson` folder. `| era 1938` loads that year's borders on build (the
  nearest earlier year when there is no file for it: `era 1939` uses 1938; `era 323 BC` works too),
  brings them in and fades today's; `| era off` goes back. The borders are simplified and kept in the
  project, so rendering needs no files. Only the era's frontiers are drawn, and only on land, over the
  map's own coastline; its countries (highlights, invasions, `historic`) fill along that coastline too,
  so nothing spills into the sea. Use an era only when the borders really differed from today's. Files kept elsewhere can be imported under **Historical borders**.
  `| historic "German Reich" hatched` fills one of that era's countries.
- **Invasions** — `Berlin -> Poznan 52.41, 16.93 -> Warsaw | invade | icon tanks` pushes the colour
  into the country along the stops, as a spearhead that widens behind it, with the units (three for
  a plural) just behind the front and staying where they arrive. A later beat invading the same
  country carries the front on from where it stopped. `Poland | spread from Germany` pours the
  colour in from that side of the border; a plain `spread` comes from where the story just was.
  Every invasion pushes on at a steady pace for the whole beat, finishing just before the next one,
  so the front keeps moving while the narrator speaks; ground already taken holds still. Add
  `for 8s` (or `invade Poland for 8s`, `for 1:05`) to set exactly how long it takes: later beats then
  wait until it has finished, moving together so they keep their spacing (the build says which moved).
- **Air strikes** — `Seoul -> Pyongyang | strike` (or just `Pyongyang | strike`) sends a fighter jet in on a
  dotted track over the target; it drops the missile just before, flies on out, and the missile falls onto
  the target with a flash, two shockwaves and a scorch mark. `icon missiles` drops several.
- **Markers** — `| marker "PUSAN PERIMETER" at 35.4, 128.6` (or `site`, `pin`) marks a place with a point
  and a name: the clean choice for a region that cannot be outlined exactly. A badge on the same spot
  stands just above it.
- **Weapons and vehicles stand bare** — `[ICON:tank]`, fighter jets, warships, missiles, troops and
  the like are drawn on the map in their side's colour with no hexagon; other icons keep it.
  `hex` keeps a hexagon, `bare` drops it.
- **Names and framing** — every beat names what it shows: its countries (in capitals), its city with a
  marker, every stop of a route as the line reaches it (stops alternate above and below the line). A
  place already named on screen is not named again. `no labels` on a beat, or the story's "Name what
  each beat shows" switch, turns names off. The camera always fits the countries a beat lights whole,
  historic ones included (a typed zoom can pull back, never crop them), and a route inside a country
  the story has just lit frames that country. Lit countries are plain fills, with no edge line.
  `clear` clears everything before it, fills and routes included. Invasions, army moves and strikes
  always take the camera to them.
- Shapes can be edited by hand under **Areas, lines and rings**.

### Hexagon badges, links and the geopolitical look

Choose the **Geopolitical relief** palette (sage land, sand for distant countries, pale teal sea,
coral and steel-blue sides, black plates) and import a shaded relief image so the hills read
through the colour. Then add badges to the story beats:

```
0:01 North Korea | zoom 11 | [FLAG:north-korea] "NORTH KOREA"
0:04 Pyongyang | keep camera | [PORTRAIT:kim-il-sung] "KIM IL SUNG" at 40.6, 128.4 | [ICON:oil-barrel] at 38.6, 124.9
0:08 Pyongyang | keep camera | [ORG:united-nations] "UNITED NATIONS" at 38.6, 130.6 side b | link kim-il-sung -> united-nations | site "YONGBYON" at 39.8, 125.75
0:12 Pyongyang | keep camera | [PORTRAIT:george-bush] "GEORGE BUSH" at 38.3, 130.4 side b | dashed kim-il-sung -> george-bush | burst
```

- **Badges** — `[PORTRAIT:slug]`, `[ORG:slug]`, `[FLAG:slug]` and `[ICON:slug]` (or `portrait slug`,
  `org slug`, `badge flag slug`, `badge icon slug`), then an optional `"PLATE TEXT"`, `at <place>` or
  `at lat, lon`, `side a|b|c`, `pop|draw|drop|flip` and a size: `tiny`, `small`, `large`, `huge` or
  `size 80%` (against the usual size for its kind). **Badge size** in the story settings scales every
  badge at once, and a beat with three or more badges shrinks them (to 88%, 80%, then 72%) so they
  leave the map readable; switch that off there. Name plates keep their text size. Portraits are tinted in their side's colour,
  logos sit on the side colour with a white rim, flags have a gold rim and a soft halo, icons are
  smaller on dark brown. The plate is black with white condensed capitals and appears only when the
  beat gives a text. Several badges on the beat's own place stand side by side.
- **Links** — `link a -> b` draws a solid line (a documented link), `dashed a -> b` a dashed one
  (reported or assessed), once both badges are in.
- **Sites, pulses and plates** — `site "YONGBYON" at …` is a black star with a plain caps label;
  `pulse` or `burst` puts a dashed white ring (with ticks for a burst) on the beat's place, or
  anywhere with `burst at 28.8, 64.95`; `plate
  "CHINA"` is a large black country plate.
- **Motion** — each beat's badges arrive differently from the one before (pop, rim draws on, drop,
  flip), and plates slide, wipe or type on.
- **Staying on a subject** — what a beat adds stays while the story is still on that subject. A
  later beat in the same place that brings its own badges or site replaces them (a badge it asks
  for again at the same spot simply stays). Moving next door (North Korea to China) keeps the last
  badges, links, site and the country fill in frame, ready to come back to; when the camera pulls
  back, badges shrink with the map (down to 45%) so they do not crowd the wider shot. They clear
  when the camera moves somewhere they are not, or pulls back so far they would be specks (the
  world). Country fills stay on as long as the view shows them, and a run of beats on the same
  country keeps one fill rather than stacking them. A pulse marks a moment, so it ends with its
  beat. `clear` on a beat clears what earlier beats left; `keep previous` lets earlier badges stay
  alongside the new ones. "Earlier steps" in the story settings still offers *fade at the next beat*
  and *keep everything*. Every value is editable under
  *Edit by hand → Badges* and *Links between badges*.
- **Badge pictures** — upload files named `kind__slug` and they land in every badge that asked for
  them: `portrait__kim-il-sung.jpg`, `org__united-nations.png`, `flag__north-korea.png`,
  `icon__uranium-ore.svg`. `@1994` asks for (or names) a dated photo, `--v2` another take; the newest
  upload wins. A file with no kind (`Kim Il Sung.jpg`) is used when only one kind asks for that name.
  Near misses (two letters off) are offered for one click, never placed on their own; uploads that
  match nothing are listed as unassigned. Until a picture arrives, a person or organisation shows
  their country's flag, filling the hexagon with its emblem centred: the country the badge stands in,
  or the one named with `flag us` on the badge (an uploaded `flag__<country>` picture wins over the
  built-in one, and any country works that way). With no flag either, the badge shows its side colour
  and initials, so drafts still play, and the export panel lists what is missing.
- **Framing uploads** — pictures of any size or shape are kept at 1,200 px on the long edge and
  always cover the badge, never showing an edge. Portraits start framed a third of the way down,
  where faces usually are; **Frame** under Badge pictures sets the point kept in the middle and the
  zoom (for a wide or full-length photo), with a live hexagon preview. The framing belongs to the
  picture, so every badge using it, and every rebuild, keeps it. **Remove plain background** takes a
  flat studio or wall backdrop out of a portrait so the person sits on the side colour; a busy
  background (a room, a crowd) is left alone, and the original can be put back.
- **Replacing and clearing** — uploading a file with the same name as an earlier one
  (`portrait__kim-il-sung.jpg` again) replaces it, so swapping a photo never leaves the old one in
  the project. Each picture in the list has a bin to remove it (the badge falls back to an older
  upload, the country's flag or its initials), unassigned uploads have one too, and **Clear all badge
  pictures** removes every badge picture at once (it asks once more first) while keeping the logo
  and the relief image. Removing a picture also drops its framing.
- **Channel logo** — an upload named `logo__…` sits top left at 70% opacity (corner, size and
  opacity are editable), on maps and on the old-TV frame.

Blocking problems (relief style with no image, impossible camera keyframes) pause the preview and
withhold the export; everything else is a warning. The map sample renders with
`npm run render:samples map` and checks that the sea, land, camera move, highlight and routes reach
the MP4. The bundled data is regenerated from the Natural Earth downloads with
`python3 scripts/map-data/build_map_data.py <folder with the unzipped files>`.

## Make a match cut

Choose **Match Cut** from the section menu (top left). A match cut joins two shots on something they
share — a round shape, a skyline, a position in the frame — so the eye carries straight across the
cut.

1. **Input material** (left): import a picture or a video for **Shot A** (before the cut) and
   **Shot B** (after it). Click or drag on each picture to put the ring on the matching thing, then
   size the ring to it ("Size of the matching thing") and turn it if the shapes need lining up. At
   the cut both shots draw the ring in the same place at the same size. "Drift while held" adds a
   slow push before and after the move. Videos are copied into `media/` like Vintage Film.
2. **Animation** (right): pick a preset or set the move yourself.
   - **Style**: Zoom (punch into the point and land on it), Whip (a smeared pan), Spin (zoom with a
     turn), Iris (the next shot opens out of the matching shape) or Dissolve (a lined-up cross-fade).
   - **Cut at** and **Move length** in seconds. The cut always lands exactly on "Cut at".
   - **Speed ramp**: Slow → fast (accelerates into the cut), Fast → slow (bursts off the first shot
     and glides in), Slow → fast → slow (fastest on the cut) or Even, with **Ramp strength** for
     how hard it bites. The curve drawn under the buttons shows the speed with the cut marked.
3. **Finish** (right): motion blur that follows the speed, colour fringes, shake on landing, a
   flash on the cut, a light leak, vignette, film grain and a paper, dust or dot surface.

The timeline bar shows shot A, the move into the cut, the move out of it and shot B.

### Word match cut

Switch **Kind** to **Word match cut**. One word stays fixed in the middle of the frame while the
page around it cuts from one to the next — new text, new font, new paper.

- **The word** and its **Highlight**: a marker swipe, a box, a thick underline or just colour, in
  any colour (with quick swatches), plus the word's own colour and size. The marks are drawn as if
  by hand — two passes, uneven ends, a frayed edge — with a **Hand-drawn roughness** slider and an
  optional **boil** that redraws the edge a few times a second.
- **Text around it**: **Written for the word** builds real sentences around it — the words just
  before lead into it ("The rise of …", "Officials say …") and the words after finish the sentence
  ("… is reshaping the world economy."), while the lines above and below are sentences on the same
  subject, some naming the word again. Add **Related words** (e.g. factories, Shenzhen, yuan) to
  steer what they talk about. Or choose **My text** and paste sentences or headlines that use the
  word; each card picks one, with the word in its real place. **Shuffle** deals new text, fonts and
  pages.
- **Focus**: blur the text around the word while the word stays sharp — set the blur, whether a
  spot around the word or its whole line stays sharp, how big that sharp area is and how soft its
  edge is, plus a quick blur burst over everything as each card lands.
- **Pages**: one colour, mixed papers or dark; change the font every card (optionally keeping the
  word in one font) and a **Variation** slider for tilt, size and spacing.
- **Animation** (right): how many **Cards** over how many seconds, and the same **Speed ramp** —
  slow → fast makes the cuts come quicker and quicker, fast → slow slows them onto the last card,
  which holds to the end. The Finish panel adds a flash and a jolt on each cut, grain, texture and
  vignette.

## Turn a photo or video into old film

Switch to **Vintage Film** in the top bar and import an image (PNG/JPEG, embedded in the project)
or a video (MP4, M4V, MOV or WebM). A video is copied into this project's `media/` folder by the
local dev server and played back from there, so `npm run dev` must be running to import, preview
and render videos; the project file stores the path, not the video itself.

- **Presets** — 1920s silent film, 1940s newsreel, Archival television, Faded photograph, Sepia archive, Clean black and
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
- **Old TV window** — **Archival TV** puts the footage in a rounded window about 88% of the frame
  high on black, with a thin cream-gold border, a gentle screen curve (darker corners), the
  Archival television look, a flicker up from black at the start and a roll-and-flicker off at the
  end. Size, width, sideways shift, border, curve and both transitions are editable. A **focus box**
  draws a thin rounded box round a person or detail the narration names, a **source label** sits
  lower left on first use (full credits go in the description), and the channel logo sits top left.
  Name archival clips `footage__<slug>.mp4` so they line up with the beat script's `[FOOTAGE:slug]`.
- **Frame** — 4:3 film or 1.37 Academy with black bars at the sides, or full frame; fill or show all;
  a focus point; for stills a slow push in; for videos a start point, playback speed (silent films
  often ran a little fast), and whether to keep the original sound and at what volume.
- **Fades** — up from black at the start and down to black at the end.
- **Full screen** — "Full screen, whole picture (no crop)" fills the frame with no film bars or
  rounded corners and shows the whole picture or video; with "Show all", the space around it can
  be a blurred copy of the picture instead of black.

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

Editor exports draw frames with Chrome's software renderer, one page at a time, to avoid incomplete
GPU paints in text and vector layers. Every source pixel contributes to the flicker check's
downsampled thumbnail so thin text strokes and meter segments remain detectable. Set `RENDER_GL=angle`
to opt into GPU rendering when speed matters more than the most stable frame output.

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
    motion/    built-in sketch icons, story parsing, anchors and motion maths
    infographic/ shared flag drawings and meter, gauge and value formatting
    vintage/   old-film presets, frame-seeded wear (grain, flicker, weave, scratches, dust), media paths, validation
  engine/      Remotion entry point, root composition, fonts, animation engine, compositions
    charts/    shared chart frame plus line, bar and pie
    text/      text card scene and its eight presets
    pictures/  picture scene with the clamped camera and treatments
    articles/  article scene with the document camera and the annotation layer
    motion/    motion-graphics scene: pictures, text, stats, meters, flags and pulses
    maps/      map scene: vector or relief map, camera, highlights, routes, markers, callouts, data map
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

### Render speed

Map frames are drawn with borders, coastlines, rivers and era borders cut into map tiles, so a
close-up only draws what is in view, and the copies of a wrapping map either side are drawn only
when the camera reaches past its edge. Renders draw several frames at once (half the processor
cores, up to four); `RENDER_CONCURRENCY=1` goes back to one at a time. Every frame is still checked
for flicker and redrawn if needed before encoding.

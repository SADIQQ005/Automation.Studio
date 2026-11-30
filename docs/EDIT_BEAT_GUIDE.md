# Edit beat guide

Every beat the **Edit** page reads, in one place. One beat per line:
the time it is said, what to do, then settings after bars.

```
0:04 shot "Dock worker" | dissolve | punch in
│    │    │               └ settings, any order
│    │    └ what (pictures are found by their upload name)
│    └ the beat
└ time: 0:04, 0:04.5, 1:12, or a range 0:04-0:09 for when it leaves
```

Lines starting with `#` are notes and are skipped. Output is always 1080p at 30 fps, MP4, no sound.

## The look

- Charcoal background, off-white text, and one green (#00D45A) for everything pointed out.
- One texture layer over every frame: fine grain, a faint flicker, a vignette and the odd speck.
- In any text, `*word*` and `!!word!!` turn green. `!!word!!` is set heavier too.
- No boxes or pills behind words.
- `style clean` or `style notes` switch to the older explainer looks for the rest of the beats.

## Shots

| Beat | What it does |
|---|---|
| `shot "Name"` | One still filling the frame with a slow camera move. |
| `split "A" "B"` | Two or three pictures side by side. Add `\| across` to stack them. |
| `grid "A" "B" "C" …` | A collage of up to nine pictures that settle in one by one. |
| `map` | A map shot. The lines after it that start with `>` are its beats (see below). |
| `globe Place` | The same on a 3D globe. |
| `chart line\|bar\|pie "Title" "unit" label=value …` | A chart drawn in green. |
| `timeline 1978 "Caption" 1980 …` | Year cards dropping in, in green. |
| `parallax "Background" + "Cut-out" right` | A cut-out (PNG, no background) fixed on a background, with feathered edges; the two move as one picture. Add `\| separate` for the old 2.5D look where the cut-out floats and slides against the background. `right edge` / `left edge` push it against that side of the frame. |

A new shot replaces the one on screen using its cut. Text that came in during the old shot leaves with it.

## Cuts and reveals (on the incoming shot)

| Setting | Default length |
|---|---|
| `cut` (default) | instant |
| `dissolve` | 0.8 s |
| `dip` (through black) | 1.0 s |
| `whip left/right/up/down` | 0.36 s, with motion blur |
| `push left/right/up/down` | 0.6 s, the old shot is pushed out |
| `slide left/right/up/down` | 0.6 s, the new shot slides over |
| `glide left/right/up/down` | 0.9 s, slower push |
| `zoom through` | 0.5 s |
| `flash` | 0.5 s, a warm white flash |
| `burn` | 0.8 s, a film burn |
| `wipe left/right/up/down` | 0.7 s, soft edge |
| `iris` | 0.9 s, a circle opening |
| `blinds` / `blinds up` | 0.8 s |

Add a length to any of them, for example `dissolve 1.4s`.

## Camera moves (on a shot)

Each shot picks a different slow move from the one before unless you name one:

- `push in`, `pull out`, `punch in` (a fast push, then a slow creep)
- `drift left`, `drift right`, `pan left`, `pan right`
- `rise`, `sink`, `orbit`, `drift`, `hold`

Note: `push` on its own is the cut, so write `push in` for the move.

Other shot settings:

- `focus 30% 40%`: where the push heads.
- `handheld`: a slight shake.
- `focus pull`: starts soft and sharpens.
- `defocus`: goes soft before the next shot.
- `backdrop`: a moment after the shot opens it eases soft and darker while the camera keeps moving, so a `kicker` and `title` set over it stand out (chapter cards, big statements).
- `sweep`: a band of light passes once.
- `leak`, `fog`, `dust`: light leak, haze and floating dust.

## Grades

- Grades: `neutral` (default), `archival`, `faded`, `punchy`, `night`, `bleach` (bleach bypass), `emerald` (channel green), `film`, `bw`, `sepia`, `warm`, `cold`.
- On a shot, a grade applies to that shot only.
- On its own line, `grade archival` sets the grade for every shot after it.

## Over the shot

| Beat | What it does |
|---|---|
| `lower "Name" "Who they are"` | A lower third, bottom left: a short green rule, the name, the description. It leaves after 5 s or at the next shot. |
| `dateline "Place" "Year"` | Spaced capitals, top left, with the year in green. It leaves after 4 s. |
| `inset "Name"` | Picture-in-picture, bottom right. Use `\| left`, `\| top left`, `\| top right` or `\| big` to change it. It leaves at the next shot. |
| `letterbox` … `letterbox off` | Black bars over everything (2.39 by default; `letterbox 2` for 2:1). Lower thirds move inside them. |
| `title "Words"`, `text "Words"` | Words on the shot. `\| at 50% 82%` places them; centred places centre the words. |
| `typed "Words"` | Words typed out as they are said. `\| serif`, `\| sans` or `\| condensed` change the face; `\| bold` sets it heavy; `\| one line` keeps it on a single line (a long phrase steps down in size to fit). |
| `end` or `end \| dip` | The edit stops here, so the MP4 is exactly that long. `dip` fades to black on the way. |

Any beat can take a second time to leave early: `0:05-0:08 lower "…" "…"`. `keep` makes a lower third or dateline stay until the next shot.

## Maps

```
0:13   map | dissolve
0:13.4 > China | names
0:16   > Shenzhen | names
0:19   > Shenzhen -> Hong Kong | names
```

Map beats use the edit's clock. Everything from the old Map page works after `>`:

- **Places:** countries, regions (Europe, Middle East, BRICS…), cities, `world`.
- **Routes:** `A -> B -> C`. Add `follow` to fly the camera along the route.
- **Settings:** `names`, `label: text`, `zoom 4`, `keep camera`, `no highlight`, `colour 2`.
- **How close:** `zoom 1` is the whole world, `zoom 6` a country, `zoom 40` a province, `zoom 150` a city and `zoom 300` to `400` a bay or a pair of islands (the angular, close-up coast).
- **Spread and invasion:**
  - `spread`, or `Poland | spread from Germany`.
  - `Berlin -> Poznan 52.41, 16.93 -> Warsaw | invade | icon tanks | for 8s`.
- **Strike:** `Pyongyang -> Tokyo | strike` fires a missile along a route.
  - On a place, `Sirte | strike | keep camera` needs no start: a jet crosses in from the edge of the frame with no track behind it, and its bomb lands on the beat's own time.
  - A badge standing on the struck place (a portrait, a base) cracks in two as the bomb lands and the halves fall apart.
  - A strike leans the map back like a table under a low camera, so the target reads in 3D. Add `zoom 20` or more to be close.
- **3D tilt:** `3d` or `tilt 40` (0 to 65 degrees) leans any beat back; `flat` lays it down again. A beat with `keep camera` keeps the tilt it was given; other beats go flat.
- **Badges, sites and measures go after a bar**, never at the start of the line. The line starts with the place the camera is on:
  ```
  0:05   > Kinmen 24.45, 118.33 | zoom 300 | no highlight | site "KINMEN" at 24.44, 118.38
  0:06.5 > Kinmen 24.45, 118.33 | keep camera | keep previous | no highlight | site "XIAMEN" at 24.48, 118.09
  0:08   > Kinmen 24.45, 118.33 | keep camera | keep previous | no highlight | [ICON:ship] "LANDING BOATS" at 24.53, 118.24
  0:09   > Kinmen 24.45, 118.33 | keep camera | keep previous | no highlight | [FLAG:china] "PEOPLE'S LIBERATION ARMY" at 24.60, 118.10
  0:10.5 > Kinmen 24.45, 118.33 | keep camera | keep previous | no highlight | [ICON:troops] "9,000 SOLDIERS" at 24.56, 118.22
  0:12   > Kinmen 24.45, 118.33 | keep camera | keep previous | no highlight | measure 24.47, 118.14 -> 24.44, 118.33 "ABOUT 10 KM"
  ```
  - The quoted words become the plate under the badge, or the site's name. One site per beat.
  - `text "AROUND FIFTY VEHICLES" at 31.16, 16.53` puts words on the map in the same label style as a site, with no star or point under them (add `left`, `right`, `top` or `bottom` to set the side).
  - `fade after 4.5s` takes a beat's site or map text off that long after it comes in, while the shot carries on.
  - Zoomed in on a highlighted country, its name is printed big across the open land, lying on the map like a wall map; it fades in as the camera arrives and stays put while the camera holds.
  - On a tilted map, badges float above their place with no line down to the ground.
  - `measure A -> B` shows the distance on its own; a quoted label replaces it ("ABOUT 10 KM"); `no label` hides it.
  - A new badge on the same subject replaces the one before. Add `keep previous` to build up the shot instead, as above; `clear` takes everything off.
  - `no highlight` stops the place itself getting a dot and name, when a site names it instead.
  - Vehicles, ships, troops and weapons (`tank`, `ship`, `warship`, `troops`, `soldier`, `artillery`, `plane`…) stand on the map in cream with no hexagon. Add `hex` to put one in a hexagon.
- **Badges:**
  - `[PORTRAIT:kim-il-sung] "KIM IL SUNG" at Pyongyang`, `[FLAG:north-korea]`, `[ICON:tank]`.
  - Links: `link a -> b`, `dashed a -> b`.
- **Shapes:**
  - `area "OCCUPIED" lat,lon; lat,lon; … hatched`, `box … to … "DMZ"`, `line "FRONT" … dashed`.
  - Lines of latitude: `parallel 38` goes after a bar, as in `> Korea | names | parallel 38`.
  - `range 50 km from Seoul`, `measure Taipei -> Xiamen`.
  - `measure "ABOUT 20 MILES" A -> B dotted flow over 4s`: the line grows at an even pace over 4 s, a small light runs along it, and a dotted measure has no end bars (add `ends` to bring them back).
  - `no line` on a route moves its travellers with no line under them.
- **Old borders:** `era 1938`, `era off`, `historic "German Reich" hatched`.
- **Headlines and cards:**
  - `headline "an entire" "industrial system"`.
  - `callout "4.2M" "GDP" "2025"`, `meter 72% "Renewables"`, `flag DE`.
- **Places not in the list:** if a place is missing, give its coordinates after the name: `Kaesong 37.97, 126.55`.

In the edit, maps are charcoal with green highlights, routes, markers and badges, off-white names, and cream vehicles. Basemap names already given by a site or badge are not repeated.
Every country in view is named on the map in quiet spaced capitals (bigger countries first, smaller ones as the camera comes in); a country a beat highlights keeps its own green tag instead.
State and province names appear in small italics once the camera is in close. They come from a states file in the project's `geojson` folder: put Natural Earth's `ne_10m_admin_1_states_provinces.geojson` (or the 50m one) there and build again.

## Charts

```
chart line "China's economy" "trillion US$" 1980=0.19 1990=0.36 2000=1.21 | source "World Bank"
chart bar "Troops" "thousands" "North Korea"=135 "South Korea"=98
chart line "Two" "units" 2000=1/2 2010=4/3 2020=9/5 | series "China" "US"
chart pie "Share" "%" "Part one"=50 "Part two"=30 "Part three"=20
```

- The first quoted words are the title and the unit.
- Quote labels that have spaces in them.
- For several series, split the values with `/` and name the series with `| series`.
- The line draws, or the bars grow, over about half the shot, then hold.

## Timelines

```
timeline 1978 "Reform begins" 1980 "Shenzhen zone" 1992 "Southern tour" | stop 1992
```

- Green year cards drop in turn, with a picture and the caption.
- `| stop YEAR` lands on that year.
- `| strip` gives a scrolling year strip instead.
- `| counter` gives a big rolling year.

## Articles, papers and documents

When the source is known, put its own words on screen:

```
0:20   article "The New York Times" "Russian Says Kremlin Faked 'Terror Attacks'" | by "Patrick E. Tyler" | date "Feb. 1, 2002" | section "World" | tilt up
0:20.6 > Intensifying his battle with the Kremlin, the Russian oligarch Boris A. Berezovsky said today that ... *apartment-house explosions in September 1999* that killed more than 300 people.
0:27   article "Book excerpt" | tilt left | dissolve
0:27   > In a presidential poll taken in August 1999, Putin had garnered less than 2 percent support. ...
0:29   highlight "Putin had garnered less than 2 percent support"
0:31.5 highlight "53 percent of the vote"
```

- **The article line:** `article "Source" "Headline"`. An optional third quoted part is the first paragraph.
  - `newspaper`, `clipping`, `journal`, `document` and `excerpt` work the same.
  - Settings: `| by "…"`, `| date "…"`, `| section "…"`.
- **Paragraphs:** each `>` line after it is the next paragraph, fading in at its time.
  - Copy the text exactly as published.
- **Highlights:**
  - `*words*` in a paragraph get a green marker sweep a moment after the paragraph appears.
  - `highlight "phrase"` sweeps any words in the headline or text at that beat's time.
  - Highlighted words turn dark on the green so they stay readable.
  - `!!words!!` are set heavy in green.
- **Tilt:** `tilt up`, `tilt down`, `tilt left`, `tilt right` or `tilt flat`. The page leans that way and makes one slow, small, even drift the same way while on screen.
  - The words never move on the page: paragraphs fade in where they sit, and highlights never change how the lines break.
  - With no tilt named, articles take turns: up, left, down, right.
- **The page:** off-white words on a black page over the charcoal frame by default.
  - `| paper` gives a cream newsprint page with dark ink and a fold.
- Articles cut in and out like shots, and take `focus pull` and `defocus`.

## Samples

The Edit page has three samples under **Load a sample**:

- **Economics: Shenzhen opens up**
- **Geopolitics: the Korean front**
- **Every preset (render check)**: uses every beat above once.

Upload pictures with the names listed at the top of each sample, or a "Picture needed" plate shows in their place.

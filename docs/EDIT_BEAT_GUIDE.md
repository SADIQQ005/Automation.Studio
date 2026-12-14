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

Everything is built here. The old Vintage Film and Match Cut pages are gone: an old-film shot is a `vintage` beat and a match cut is a `matchcut` beat (see below). Old project files from those pages still open, play and render.

## Pictures folder

Drop pictures into the project's `pictures/` folder (next to `src/`) instead of uploading them one by one. When you press **Build**, every file there whose name the beats use comes into the edit on its own: `portrait__british-army-1942.jpg` fills `[PORTRAIT:british-army-1942]`, and `Bedouin tent.jpg` fills `subject "Bedouin tent"`. Badge pictures (`portrait__`, `org__`, `logo__`, `flag__`) are stored smaller, because they only show small. A picture already in the edit under the same name is kept. To swap it, delete it from Pictures and build again.

## Footage folder

Drop video clips (MP4, MOV, M4V or WebM; H.264 MP4 is safest) into the project's `footage/` folder, next to `pictures/`. When you press **Build**, every clip a beat names comes into the edit and plays from where it sits, so nothing is copied: `Port of Rotterdam.mp4` fills `shot "Port of Rotterdam"`. You can also drop clips onto the Edit page; those are copied into `media/`. Clips play with no sound, the same as the rest of the edit.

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

## Video clips

Any shot, split, collage or inset can name a video clip instead of a picture. It is found by name like a picture, and everything else on the line works the same (cuts, grades, `censor`, `backdrop`, text over it).

| Beat | What it does |
|---|---|
| `shot "Port of Rotterdam"` | The clip fills the frame and plays from its start when the shot comes in. Footage already moves, so a clip holds still unless you name a camera move (`\| push in`). |
| `shot "Port of Rotterdam" \| from 0:12` | Starts 12 seconds into the clip. |
| `shot "Oil tanker" \| speed 0.5` (or `\| slow motion`) | Plays at half speed; `speed 2` plays twice as fast. |
| `split "Port" "Tanker" \| from 0:03 0:10` | Each clip of a split or collage starts at its own point (the first time is the first clip, the second time the rest). |
| `inset "Oil tanker"` | A clip picture-in-picture. |

If a clip is shorter than its shot, it holds on its last frame. Cut-outs in a `parallax` are still pictures (a PNG with the background removed).

## Vintage film

A still or a clip in an old-film finish: grain, flicker, gate weave, scratches and dust, with an optional frame and title.

```
0:20 vintage "Tripoli 1969" | newsreel | 4:3 | title "TRIPOLI" "1969" | dissolve
0:26 vintage "Gaddafi speech" | tv | from 0:42
```

- **Looks:** `silent` (1920s, warm, 18 fps judder), `newsreel` (1940s, the default), `archival tv` (worn broadcast), `faded` (a faded photograph), `sepia`, `bw` (clean black and white), `worn` (a badly worn reel).
- **Frames:** `full` (the default, fills the frame), `4:3` (black bars at the sides), `academy` (1.37:1), `tv` (a rounded old-television window; on its own it brings the archival tv look).
- **Clips:** `from 0:42`, `speed 0.5`.
- **Stills:** a slow push in by default; `push in`, `punch in`, `pull out` or `hold`; `focus 40% 30%` sets where it pushes.
- **Title:** `title "TRIPOLI" "1969"`, an intertitle printed on the film, in capitals.
- **Source:** `source "AP Archive"`, a short label in the lower left.
- **Box:** `box 10% 30% 20% 35% at 2s` draws a thin green box round a person or detail at that second (left, top, width, height, as parts of the picture).
- Cuts (`dissolve`, `dip`, `whip left`…) work as on any shot.

## Match cuts

Two shots joined on a shape they share, or one word held still while the page around it changes.

```
0:30 matchcut "Gold coin" "Oil barrel top" | style zoom | match 48% 52% -> 50% 40% | size 30% | cut at 2.5s
0:36 matchcut word "OIL" | cards 10 | over 3s | related "barrels, tankers, OPEC"
```

- **Two shots:** `matchcut "A" "B"`. Each can be a picture or a clip; `from 0:03 0:10` sets where each clip starts.
- **Style:** `style zoom` (the default), `style punch`, `style whip left` (or right, up, down), `style spin`, `style iris`, `style dissolve`, `style archive` (a paper-textured match dissolve with a warm leak), `style dreamy`. Write `style` first, so `dissolve` on its own stays the cut into the shot.
- **The matching point:** `match 48% 52% -> 50% 40%` is the point in the first picture, then in the second (across, down). With one point, both use it. `size 30%` is how big the matching shape is, as part of the frame height. `turn 15` turns the second shot so the shapes line up.
- **Timing:** `cut at 2.5s` (seconds from the line's start; the middle of the shot if left out) and `over 1s` for how long the move lasts.
- **Word match cut:** `matchcut word "OIL"` holds the word in the middle under a green marker while the text around it cuts from card to card, off-white on charcoal. `cards 10` is how many cards, `over 3s` how long the run lasts (the last card holds), `related "barrels, tankers, OPEC"` steers the made-up sentences, and `lines "First line." ; "Second line."` uses your own sentences instead.
- The edit's own grain and vignette cover it, so it adds none of its own (except `style archive`).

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
- `censor`: the picture stays heavily blurred the whole time it is on screen. Use it on any shot that shows an act of violence or blood, so it is never seen sharp. `censor light` blurs it more softly: the objects stay readable while blood (on a towel, a cloth) stays unclear.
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
| `card "42 Years"` | A short statement on the same dark plate as the year, at the same size, high in the middle of the frame over whatever is playing. It fades after 3 s unless the beat gives its own end. `\| danger` edges it in a soft blood red. |
| `compare Libya "679,362 SQ MI" vs Alaska "665,384 SQ MI"` | Two places side by side at their true sizes (each in its own equal-area view, at one shared scale) over the darkened map: the first green, the second off-white, each named under it with its size. A country comes from the map; a state or province (Alaska) from the states shapes file. Give it its own end (`0:00.3-0:05 compare …`). |
| `hexagon "THE ARMY" \| picture libyan-soldiers-2011` (or `postcard …`) | One square portrait like a postcard in the middle of the frame over the darkened, blurred shot (a map stays faintly seen behind it): a print with a light border, a slight lean and a soft shadow settles in, the photo creeps in slowly, and the name rises in under it a moment later in large spaced italic capitals. `\| width 600` sets its size. `\| red` sets the name under it in red, for a WANTED notice. `\| picture -` gives a blank postcard with a plain figure, for someone with no photo; the name still sits under it. `\| titles "PRESIDENT OF THE REPUBLIC" at 2.8s; "COMMANDER-IN-CHIEF" at 8.3s` lists titles under one card's name (and its note), one under another, each coming in at its own second; the card sits higher to make room. Give it its own end (`1:21.6-1:24.4 hexagon …`). Two pictures stand side by side, each with its own name under it: `hexagon "GADDAFI" "THE ARMY" \| picture gaddafi-young, libyan-army-1960s \| next after 3.4s` (the first comes in alone in the middle and slides aside when the second arrives). A third and fourth quoted part are notes under each name (a title or rank), in smaller italics: `hexagon "SADDAM HUSSEIN" "AHMED HASSAN AL-BAKR" "VICE CHAIRMAN" "PRESIDENT" | picture saddam-1975, al-bakr | next after 9.3s | notes at 14.6s, 10.9s` brings each note in at its own second (counted from the line's start; without `notes at`, a second after its card). Long names and notes shrink and wrap so the two never touch. |
| `hexagon "GADDAFI" "AGE *27*" \| picture gaddafi-young \| rank "SIGNALS OFFICER" -> "COLONEL" at 3.9s` | One postcard portrait with notes: the name sits under it, the second line smaller under the name, and the rank under that. `rank` draws a red line through the old rank at the time given, then writes the new rank under it in green. Words in `*stars*` turn green. |
| `statement "DAY OF *VENGEANCE*" "OCTOBER 1970"` | Words alone, large and centred over the blurred, darkened shot (a map stays faintly seen), with the second line smaller under them. Words in `*stars*` turn green. Give it its own end. |
| `shares "SHARE OF THE PROFITS" Libya 50% vs occidental` | The country's shape and a company's logo side by side over the blurred, darkened shot, each filling from the bottom to its share, with the figure and name under each and the title above. The logo comes from `org__occidental.png` in the pictures folder. `\| then 55% at 3s` moves the split on later (55% / 45%). Give it its own end. |
| `cutoff plane "INTERNATIONAL FLIGHTS" at 1.7s; oil-pump "OIL EQUIPMENT" at 3.3s; handshake "WORLD POWERS" at 5.5s` | Icons in a row over the blurred, darkened shot, each in a dark hexagon with its name under it; at its own second (counted from the line's start) a red pen line crosses it out, and the icon and its name flicker like a failing light for under a second, then settle a little dimmer. Every icon stays on screen to the line's end. Give it its own end. |
| `icons troops "ONE ARMY" "FOR THE WHOLE CONTINENT" at 0.5s; gold "ONE CURRENCY" "BACKED BY GOLD" at 1.8s` | Icons in a row over the blurred, darkened shot, each in a dark hexagon that breathes slowly, its name under it and an optional second quoted line in smaller italics as a short description. A `videotape` icon (a video cassette) is there for a recording sent out or copied. Symbols keep their inner details (a banknote's $, a coin's rim), so use `coins`, `banknotes` or `money-bag` for money. Each comes in at its own second (counted from the line's start) and nothing is crossed out. Give it its own end. Lay a `dim` under a `statement` and an `icons` row that follow each other (`0:13.6-0:18.1 dim`) so the blur holds between them. |
| `chapter "chapter one" "THE BOY FROM THE DESERT"` | A chapter card over the blurred, darkened shot: the first line small, light and italic, kept exactly as typed (lowercase stays lowercase), the title under it large and heavy, each sliding up into place. The title is set in Aref Ruqaa, a calligraphic face drawn from Arabic lettering, and the shot behind is blurred hard and darkened so the words stand clear. The title always stays on one line: a long title is set smaller to keep a clear margin on both sides. Give it its own end (`0:00.6-0:05.4 chapter …`). Add `| blur 6` (any number of pixels; 28 is the default) for a lighter blur, e.g. over a map whose highlighted country should stay readable behind the title. With one quoted part, `chapter` is still a plain kicker. |
| `hierarchy "THE BA'ATH PARTY" \| rows 1 3 5 \| labels "LEADERSHIP" "ARMY GENERALS" "PARTY MEMBERS" \| suspect 2.1 2.3 at 8s \| replace at 14s \| cells 3 "FIVE-MAN CELLS" at 17.5s` | A party or organisation as rows of small postcards joined by thin lines over the blurred, darkened shot (a map stays faintly seen), built from the top down. `rows` counts the cards from the top; `labels` names each row (the first goes under the top card; `top "NAME"` names the top card instead). `pictures saddam-1968, -, -` puts photos on the cards in reading order (`-` keeps a plain figure; the file is `portrait__<name>`). `names "AHMED HASSAN AL-BAKR"; "ABD AL-SALAM ARIF"; …` puts a name under each card in the same order, so a card with no photo shows a blank figure with its name under it; when names are given, every row's label sits to its left, the top row's too. `new "NEW LOYALIST"` names the new members a replace flips in (they come in as blank figures). `suspect 2.1 2.3 at 8s` gives those cards (row.card) a pulsing green border at that second; `replace at 14s` flips them over to new members. `cells 3 "FIVE-MAN CELLS" at 17.5s` breaks everything under the top card into separate cells of five, each in a dashed outline, their lines up to the top cut short with a green question mark. Seconds count from the line's start. Give it its own end. |
| `tally "KHULD HALL, 22 JULY 1979" \| people 300 "SEVERAL HUNDRED SUMMONED" \| out 66 "66 ESCORTED OUT" at 0.3s \| red 22 "22 SENTENCED TO DEATH" at 2.4s \| green 12 "THE SURVIVING MINISTERS" at 8.9s \| fall at 11.1s` | A crowd of small figures counted out over the blurred, darkened shot. `people` fills a block on the left, with its words under it. At `out`, that many turn grey and are led across into their own block on the right, with its words under it. At `red`, that many of them turn red, spread through the group, and their words take the place of the ones before. At `green`, that many of those left behind turn green with a soft glow, and their words replace the first line. At `fall`, the red ones tip forward and fade. All seconds count from the line's start. `*words*` in a line turn green. Give it its own end. |
| `hall "KHULD HALL" "22 JULY 1979" \| seats 240 \| picture saddam-1979 \| camera \| call 8 from 0.9s every 1.1s` | A hall seen from above over the blurred, darkened shot: a stage at the top with a small postcard on it (`picture`), and curved rows of seats split by two aisles (`seats` sets roughly how many). `camera` stands a film camera at the back. At each call (seconds from the line's start; or `call at 1s, 2.2s, 3s`) one seat turns red with a ring and is walked out down the nearest aisle, leaving an empty seat. `dread at 6s` makes every seat still filled pulse a faint red. Give it its own end. |
| `dim` | Only the blurred, darkened frame, for something to stand on over a map. Give it its own end (`0:04-0:09 dim`). |
| `year 1969` | The year being talked about, alone, on a dark rounded plate in the top right corner. It shows for 4 s and fades (sooner if the next `year` comes first). `year 1969 \| keep` holds it until the next `year` or `year off`; a second time (`0:03-0:09 year 1969`) sets its own end. Use it whenever the narration names a year. |

The year, cards and pinned notes are kept on a steady layer of their own at whole pixels, so they never blink over a moving map in the preview or a render.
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
- **How close:** `zoom 1` is the whole world, `zoom 6` a country, `zoom 40` a province, `zoom 150` a city and `zoom 300` to `400` a bay or a pair of islands (the angular, close-up coast). Up to `zoom 2500` reaches a single street (`zoom 1800` shows a few kilometres of a city): the base map has no streets, so draw the street and river yourself with `line` and name them with `text`.
- **Spread and invasion:**
  - `spread`, or `Poland | spread from Germany`.
  - `Berlin -> Poznan 52.41, 16.93 -> Warsaw | invade | icon tanks | for 8s`.
- **Strike:** `Pyongyang -> Tokyo | strike` fires a missile along a route.
  - On a place, `Sirte | strike | keep camera` needs no start: a jet flies slowly in from just past the edge of the frame (about 3 s) with no track behind it, and its bomb lands on the beat's own time.
  - A badge standing on the struck place (a portrait, a base) cracks in two as the bomb lands and the halves fall apart.
  - A strike leans the map back like a table under a low camera, so the target reads in 3D. Add `zoom 20` or more to be close.
- **Camera pace:** `pan over 6s` makes the camera take that long to reach the beat's view, for a slow, even pan or zoom (otherwise it moves in about 1.6 s).
- **Strike on several spots:** `> Convoy 31.22, 16.05 | strike | hits 31.30, 15.55; 31.22, 16.05; 31.15, 16.55` is a bombing run: the jet passes over the spots and lets a bomb go over each in turn, so they land one after another along its path, the first on the beat's own time. Each has its own blast and scorch mark, and whatever stands on a spot fades out as its bomb lands.
- **Clearing the badges:** `clear badges` fades out every badge, token and portrait still on the map, and what is left of any strike; the country fills, lines and names stay.
- **Laying one country over another:** `lay Italy over Libya` lifts Italy's shape off its own place and glides it across onto Libya, in off-white with no outline or name. `lift Italy` on a later beat fades it away (so does `clear`). `lay the flag of Italy over Libya` covers Libya with Italy's flag instead, cut to Libya's shape and drawn down from its northern edge like a cloth laid over the land.
- **A state's border:** `outline Sirte` draws the district's border round it like a pen line, with a faint wash inside, until `lift Sirte` or `clear`. The shape comes from `geojson/ne_10m_admin_1_states_provinces_shapes.geojson`, which `scripts/state_lines.py` makes from the Natural Earth states zip. Its English name works (Sirte for Surt).
- **Cancelling a badge:** `cross 31.32, 15.95` (or `cancel 31.32, 15.95`) cancels the badge standing on that spot: it turns grey, then falls over where it stands, face first, hinging on its foot until it lies flat on the ground, and fades out there; its name and shadow go as it falls (about 1.5 s). There is no red X.
- **Water lines:** add `water` to a line (`line "" 24.20, 23.30; 25.75, 21.05; 30.76, 20.23 water dotted flow over 3s`) and it is drawn thicker in water blue, for pipelines, rivers and canals; it reads on a green country and on the dark map.
- **A blast with no jet:** `> Lockerbie 55.12, -3.36 | keep camera | keep previous | no highlight | blast | site "LOCKERBIE"` sets off an explosion on the place at the beat's time with nothing flying in (an airliner blown up). A badge moving onto the spot (`[ICON:plane] at A -> B`) breaks apart as it goes off.
- **Minerals:** `[ICON:mineral]` is a cluster of crystals on a rock, for mineral-rich ground.
- **Vehicles that move freely:** every move bends into a gentle curve instead of a ruled line. `[ICON:fighter-jet]` faces the way it flies, keeps flying speed, leaves a thin vapour trail with its shadow far below it, and once it arrives banks round in a slow circle instead of hanging still; a later move picks it up from wherever it is circling. Tanks, pickups, trucks and artillery face the way they drive, rock as they go, raise dust behind them and leave tracks along the curve they took. A few short moves one after another read as a dogfight or a chase. A strike with `hits` on spots at sea (`> Gulf of Sidra 31.30, 17.90 | keep camera | keep previous | no highlight | strike | hits 31.70, 18.95; 32.00, 16.30`) puts blasts on the water.
- **Sea areas:** a hatched `area` only shows over land, so to mark a stretch of sea draw its edge as a `dashed` line that closes on its first point, and name it with `text "GULF OF SIDRA" at …`.
- **A ribbon:** add `ribbon` to a line (`line "" 32.9, 12.1; 32.9, 13.2; … ribbon over 3s`) to draw it as a broad soft green band, like the strip of life along a coast.
- **Tents and herds:** `tent`, `camel` and `goat` are tokens (`[ICON:tent]`, `[ICON:camel] side b`).
- **Mosque, radio and protests:** `mosque`, `radio`, `radio-tower`, `crown` and `protest` (picket signs) are tokens too (`[ICON:mosque]`, `[ICON:radio-tower]`, `[ICON:protest] side b`).
- **A bar beside a badge:** add `bar` to a badge (`[FLAG:united-states] "ESSO" at 28.90, 19.90 small bar`) and a slim off-white bar stands beside it and rises from low to full, like a price or fee going up; `bar "+30¢"` puts a figure on a plate over its top. Repeat a badge already on the map with `bar` added (same flag, name and place) and that same badge gets its bar at the new beat's time, so the bars can rise one after another.
- **A flag laid over a country:** `lay the flag of libya-1969 over Libya` (or `jamahiriya`) works with any flag the badges know, not only a country's own; `lift flag of Libya` takes it off.
- **Signal waves:** add `waves` to a badge (`[ICON:radio-tower] at 30.04, 31.24 large waves`) and rings keep spreading out on the ground under it, like a broadcast going out.
- **One leader replacing another:** add `replace` to a badge (`[PORTRAIT:mebazaa] "MEBAZAA" at 36.80, 10.18 side b replace`) and whatever badge stands on that spot flips away as the new one flips in a moment later, for a ruler toppled and succeeded.
- **Taking a place:** add `capture` to a badge that moves (`[PORTRAIT:libyan-rebels-2011] at 31.45, 20.60 -> 30.76, 20.23 small side b capture | for 1s`) and whatever badge stands where it arrives fades away as it gets there, for a city or a person taken.
- **Gold:** `gold` is a stack of gold bars (bullion, gold-backed money), for the map (`[ICON:gold]`) and for an `icons` row.
- **Fading borders:** `fade borders Libya, Egypt, Syria over 6s` slowly wipes away the border lines around those countries (the coastline stays). Without `over`, it takes 4 s.
- **Light beam:** `> Sirte 31.21, 16.59 | names | beam` raises a column of light from the town, a glow and slow rings spreading from its foot, with the town's name on a plate beside it. Add `label below` (or `label above`, `label left`, `label right`) to put the name on that side, e.g. inland of a town on the coast. `label below` works on any town beat too (`> Sirte ... | names | label below`): the name is set well off the spot, clear of the badges that gather there.
- **A badge moving again:** write it at the spot its last move took it: `[PORTRAIT:x] at 31.26, 15.80 -> 31.05, 15.76`. It carries on as the same badge, at its own size.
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
  - `text "Fertile Crescent" "Plan" at 33.5, 40.0` puts words on the map on a dark rounded plate that stands upright above the map, facing the camera: the first quoted part bold, an optional second part lighter. The words show as typed. A `site` name sits on the same plate beside its point (add `left`, `right`, `top` or `bottom` to set the side).
  - `fade after 4.5s` takes a beat's site, map text and badges (flags, portraits) off that long after it comes in, while the shot carries on.
  - Every country's name is one fixed size at every zoom and angle, pinned to its own spot: it never grows, shrinks or moves as the camera comes in or leans. A highlighted country's name always shows; another's shows where it fits clear of other names and inside its own land.
  - On a tilted map, badges float above their place with no line down to the ground.
  - `measure A -> B` shows the distance on its own; a quoted label replaces it ("ABOUT 10 KM"); `no label` hides it.
  - A new badge on the same subject replaces the one before. Add `keep previous` to build up the shot instead, as above; `clear` takes everything off.
  - `no highlight` stops the place itself getting a dot and name, when a site names it instead.
  - Icons are small tokens, like counters on a war-game board: a hexagon standing on the map with its shadow under it, a light symbol on charcoal for the story's side, and a dark symbol on off-white for the other side (`side b`). Soldiers, troops, crowds, places and things (`soldier`, `troops`, `crowd`, `oil-pump`, `bunker`, `drainage-pipe`…) are tokens.
  - Vehicles and weapons (`tank`, `ship`, `warship`, `artillery`, `plane`, `missile`…) stand on the map bare, with no hexagon. Add `hex` to put one in a token, or `bare` to take a token's hexagon off.
  - A badge that already moved can move on again from where it went: `[ICON:soldier] at 31.16, 15.90 -> 31.13, 16.40`.
- **Badges:**
  - `[PORTRAIT:kim-il-sung] "KIM IL SUNG" at Pyongyang`, `[FLAG:north-korea]`, `[ICON:tank]`. `[FLAG:libya-1969]` is Libya's red, white and black flag of 1969–72 (use it when a base or place passes to Gaddafi's Libya); `[FLAG:libya-1977]` (or `jamahiriya`) is the plain green flag of 1977–2011.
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
- **Carrying on from the sequence before** (with `start close`):
  - `landed 15.6s ago` on a strike: it hit that long before the first frame, so only its mark and pulse show, in step with the sequence before.
  - `marked 42.6s ago` on a place: its marker was already up that long, so its pulse carries on in step.
- **Picking up a map:** `map | cut | start close` opens already framed on the first camera beat instead of flying in from the whole world, with that beat's tilt, highlight and badges there on the first frame. Use it when a sequence carries on a map the one before it ended on.
- **Places not in the list:** if a place is missing, give its coordinates after the name: `Kaesong 37.97, 126.55`.

In the edit, maps take an atlas look: a pale blue sea, parchment land, thin dark borders and dark serif names, with green for highlights and a pinkish red for danger. Routes, measures and rings going out from a place are near-black ink. Shaded relief (light and shadow of mountains, escarpments and dunes) lies over the land and any country's colour, so long full-screen map shots keep some texture. It comes from the project's `terrain` folder, made from Natural Earth's 1:10m Shaded Relief (SR_HR.zip) with `python3 scripts/terrain_tiles.py ~/Downloads/SR_HR.zip`. Basemap names already given by a site or badge are not repeated.
Every country in view is named on the map in spaced serif capitals (bigger countries first, smaller ones as the camera comes in); a country a beat highlights is named the same way, in dark ink on its colour, with no tag. Words laid on the map (`text`, `label: text`, measures, badge names) all use the same dark rounded tag with white letters.
- **Travel lines:** a route (`Tripoli -> Cairo`) and the line a moving badge leaves behind it are drawn as one flowing S-curve brush stroke in dark ink, thin where it sets off and swelling toward its head as it travels. Several badges leaving one place fan out on alternating curves. Vehicles on the ground still leave dotted tracks; armies, strikes and convoys keep their own lines.
- **Planes:** `[ICON:plane] "WESTERN LEADERS" at 51.47, -0.45 -> 32.72, 13.15 | for 5s` flies an airliner seen from above, nose first along a gentle arc, with no line behind it; the view follows it, and it stops where it lands. A fighter jet (`[ICON:fighter-jet]`) leaves no line either.
- **The map is never still:** the whole view breathes slowly in and out and drifts a little, and while a travel line draws, the view leans gently the way the line is going.
- **Turning countries off one by one:** light them all on one beat (`> Egypt, Iraq, Syria, Jordan | names | zoom 2.6`), then give each its own beat with `unlight` (`0:11.3 > Egypt | keep camera | keep previous | unlight`, `0:11.7 > Saudi Arabia | keep camera | keep previous | unlight` …). Only that country fades out; the others stay lit without flickering.
- **Razor and bullet:** `razor` (a blade or pocket knife) and `bullet` are tokens too (`[ICON:razor] "RAZOR BLADE"`, `[ICON:bullet] "THE BULLET"`).
- **Gunfire:** `> Gunfire 33.335, 44.396 | keep camera | keep previous | no labels | danger | burst` sets off a red burst of rings and ticks on the spot (white without `danger`).
- **Danger or tension:** add `danger` (or `tension`) to a beat and its country, town marker and rings go pinkish red instead of green; a `range` ring or `area` drawn on that beat is red too, like a cordon (`> Ad Dawr 34.47, 43.78 | keep camera | keep previous | no highlight | danger | range 24 km from 34.47, 43.78`): `0:12 > Egypt | danger`, `0:14 > Sirte 31.21, 16.59 | names | danger`. Rings going out (`waves` on a badge, a town's pulse) are black; on a `danger` beat they are red too.
- **Shapes:** people and organisations are hexagons, icons are smaller hexagons, flags are small upright squares with a white edge, and an archive photo of a place or event is a slightly bigger square: `[PHOTO:libyan-street-1956] "TRIPOLI 1956" at 32.9, 13.2` (or add `square` to a portrait badge). A `callout "6.9M" "POPULATION"` stands as a large charcoal hexagon over its place, the figure in green.
State and province names appear in small italics once the camera is in close, but only around where something is happening (a badge, a town marker or a callout on screen) and for any state a beat names. The rest of the map shows country names only. They come from a states file in the project's `geojson` folder: put Natural Earth's `ne_10m_admin_1_states_provinces.geojson` (or the 50m one) there and build again. Close in, a state whose usual name spot is off screen is named at a spot of its own land that is in view, so the states the camera is looking at are still named (the spot is fixed on the land, not slid along the edge of the frame).
State and province border lines come in with the names, thinner and quieter than the country borders, and stay as the camera pulls back out. They come from `ne_10m_admin_1_states_provinces_lines.geojson` in the same folder: download Natural Earth's "Admin 1 – States, Provinces" zip (the states, or the boundary lines) and run `python3 scripts/state_lines.py ~/Downloads/ne_10m_admin_1_states_provinces.zip` from the project folder, then build again. From the states zip, the lines are the edges two states of the same country share, so coastlines and country borders are not doubled. Only the lines near the places a map visits are kept with the shot.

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
- **Line charts** are drawn in the labelled style: smooth lines, a dot with its value on every point (the value goes under its dot when another line's dot sits just above it), light vertical guides at each label instead of a value axis, and the first series' last value ringed as the line finishes. With two or more series, a dot legend sits under the chart. Put the line you want ringed first. Add `| classic` for the old style (value axis, horizontal gridlines, names at the line ends).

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
- **Time to read:** keep each page on screen for at least 3.5 s (4 s or more for a long headline), and cut a long quote down to its key words with `…` rather than rushing it. A picture that would only flash by can sit on the page next as its own shot instead.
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

## Rendering

The render button has two modes; the choice is remembered.

- **Draft**: half size, drawn on the GPU, JPEG frames, no flicker check, a quick encode. It is for checking timing against the voice-over. It is written beside the final as `<name>-draft.mp4`, never over it. A stray half-drawn frame is possible in a draft.
- **Final**: full size, drawn in software, every frame checked for flicker and redrawn if broken. This is the one to upload.

Render each sequence as its own clip. A sequence whose beats, pictures, clips and mode have not changed since its last render (and the app's code has not changed either) is not drawn again: the clip made last time is copied to the output in a second or two. Renaming the output file does not count as a change. **Render again anyway** under Export draws it fresh. The last 40 clips are kept in the project's `.render-cache/` folder, which you can delete at any time to free space.

## Samples

The Edit page has three samples under **Load a sample**:

- **Economics: Shenzhen opens up**
- **Geopolitics: the Korean front**
- **Every preset (render check)**: uses every beat above once.

Upload pictures with the names listed at the top of each sample, or a "Picture needed" plate shows in their place.

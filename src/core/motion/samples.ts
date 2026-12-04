/**
 * Sample edits for the Edit page: two short segments in the channels' styles, and a tour that
 * uses every preset once (it is also the script the render check runs). Pictures are named, not
 * bundled: upload pictures with these names, or a "Picture needed" plate shows in their place.
 */

export interface EditSample {
  id: string;
  name: string;
  note: string;
  script: string;
}

const CHINA = `# Economics sample: how a fishing town became a factory city (about 50 s).
# Upload pictures named: Shenzhen 1980, Shekou port, Deng Xiaoping, Factory floor, Shenzhen today.
0:00 shot "Shenzhen 1980" | focus pull | archival
0:00.6 dateline "Shenzhen" "1980"
0:01.5 text "A fishing town of *30,000 people*." | at 50% 82%
0:05 shot "Shekou port" | dissolve | drift right
0:05.6 lower "Shekou" "The first industrial zone, 1979"
0:09 inset "Deng Xiaoping" | left
0:13 map | dissolve
0:13.4 > China | names
0:16 > Shenzhen | names
0:19 > Shenzhen -> Hong Kong | names
0:23 split "Factory floor" "Shekou port" | wipe left
0:23.6 text "Cheap land. *Cheap labour.* Open doors." | at 50% 86%
0:28 chart line "Shenzhen's economy" "billion yuan" 1980=0.27 1990=17 2000=219 2010=958 2020=2767 | push left | source "Shenzhen Statistics Bureau"
0:35 timeline 1979 "Shekou zone" 1980 "Special zone" 1992 "Deng's tour" 2001 "China joins the WTO" | dissolve
0:42 shot "Shenzhen today" | flash | punch in | sweep
0:42.5 lower "Shenzhen today" "A city of 17 million"
0:48 end | dip
`;

const KOREA = `# Geopolitics sample: the first days of the Korean War (about 50 s).
# Upload pictures named: Korean border 1950, Soldiers advancing, Syngman Rhee, Kim Il Sung, Refugees, Harry Truman.
0:00 letterbox
0:00 grade bleach
0:00 shot "Korean border 1950" | focus pull | handheld
0:00.8 dateline "38th parallel" "25 June 1950"
0:05 map | dip
0:05.3 > North Korea | names | parallel 38
0:10 > Pyongyang -> Kaesong 37.97, 126.55 -> Seoul -> Daejeon | invade | icon tanks | for 8s
0:19 split "Kim Il Sung" "Syngman Rhee" | whip left
0:19.5 text "Two leaders, *one peninsula*" | at 50% 86%
0:24 shot "Soldiers advancing" | burn | push in
0:24.6 lower "Korean People's Army" "Crossing the parallel at dawn"
0:28 grid "Refugees" "Soldiers advancing" "Korean border 1950" "Refugees" | iris
0:33 shot "Harry Truman" | dissolve | archival
0:33.5 inset "Refugees" | right
0:34 lower "Harry Truman" "Sends US forces on 27 June"
0:38 letterbox off
0:38 chart bar "Troops in Korea, July 1950" "thousands" "North Korea"=135 "South Korea"=98 "United States"=15 | wipe up | source "US Army Center of Military History"
0:45 shot "Korean border 1950" | dissolve | defocus | night
0:49 end | dip
`;

const TOUR = `# Every preset once: moves, cuts, reveals, grades, layouts, text, maps, charts and timelines.
# This is also the render check: each line should draw without a "could not be drawn" plate.
0:00 shot "Photo A" | push in
0:00.5 dateline "Place" "Year"
0:02 shot "Photo B" | dissolve | pull out
0:04 shot "Photo C" | dip | punch in
0:06 shot "Photo A" | whip left | drift left
0:08 shot "Photo B" | whip right | drift right
0:10 shot "Photo C" | whip up | rise
0:12 shot "Photo A" | whip down | sink
0:14 shot "Photo B" | push left | hold
0:16 shot "Photo C" | push right | orbit
0:18 shot "Photo A" | push up | pan left
0:20 shot "Photo B" | push down | pan right
0:22 shot "Photo C" | slide left | drift
0:24 shot "Photo A" | slide right | handheld
0:26 shot "Photo B" | slide up | focus 30% 40%
0:28 shot "Photo C" | slide down | focus pull
0:30 shot "Photo A" | glide left | defocus
0:32 shot "Photo B" | zoom through | sweep
0:34 shot "Photo C" | flash | film
0:36 shot "Photo A" | burn | bw
0:38 shot "Photo B" | wipe left | sepia
0:40 shot "Photo C" | wipe right | warm
0:42 shot "Photo A" | wipe up | cold
0:44 shot "Photo B" | wipe down | archival
0:46 shot "Photo C" | iris | neutral
0:48 shot "Photo A" | blinds | faded
0:50 shot "Photo B" | blinds up | punchy
0:52 shot "Photo C" | dissolve 1.4s | night
0:54 shot "Photo A" | cut | bleach
0:56 shot "Photo B" | dissolve | emerald
0:58 split "Photo A" "Photo B" | dissolve
1:00 split "Photo A" "Photo B" "Photo C" | wipe left
1:02 split "Photo B" "Photo C" | across | dip
1:04 grid "Photo A" "Photo B" | dissolve
1:06 grid "Photo A" "Photo B" "Photo C" | iris
1:08 grid "Photo A" "Photo B" "Photo C" "Photo A" | blinds
1:10 grid "Photo A" "Photo B" "Photo C" "Photo A" "Photo B" | dissolve
1:12 grid "Photo A" "Photo B" "Photo C" "Photo A" "Photo B" "Photo C" "Photo A" "Photo B" "Photo C" | dissolve
1:14 shot "Photo C" | dissolve
1:14.3 inset "Photo A" | right
1:15 inset "Photo B" | top left
1:16 letterbox
1:16 shot "Photo A" | dissolve
1:16.5 lower "Name" "Who they are"
1:18 letterbox off
1:18 shot "Photo B" | dissolve
1:18.3 title "A *green* mark and a !!heavy!! word" | at 50% 45%
1:20 map | dissolve
1:20.2 > China | names
1:21.5 > Shanghai -> Hamburg | names
1:24 globe Japan | dissolve | title "Japan"
1:26 map | dip
1:26.2 > Berlin -> Poznan 52.41, 16.93 -> Warsaw | invade | icon tanks | for 3s
1:30 chart line "Line chart" "units" 2000=1 2005=3 2010=2 2015=6 2020=9 | dissolve | source "Sample"
1:33 chart line "Two series" "units" 2000=1/2 2010=4/3 2020=9/5 | series "One" "Two" | dissolve
1:36 chart bar "Bar chart" "%" "First"=12 "Second"=30 "Third"=21 | dissolve
1:39 chart pie "Pie chart" "%" "Part one"=50 "Part two"=30 "Part three"=20 | dissolve
1:42 timeline 1970 "One" 1980 "Two" 1990 "Three" 2000 "Four" | dissolve
1:46 timeline 1970 1980 1990 2000 | counter | dissolve
1:50 timeline 1970 1980 1990 2000 | strip | dissolve
1:54 article "Source" "A headline as it was printed" | by "Writer" | date "Date" | section "Section" | tilt up | dissolve
1:54.5 > The paragraph goes here exactly as it was printed, with *the words in context* marked.
1:56 article "Book excerpt" "The second article" "A second page, leaning the other way on cream newsprint." | tilt left | paper | whip left
1:57 highlight "leaning the other way"
1:58 shot "Photo C" | dissolve
2:00 end | dip
`;

export const EDIT_SAMPLES: EditSample[] = [
  { id: 'china', name: 'Economics: Shenzhen opens up', note: 'Stills, a dateline and lower thirds, a map, a line chart and a timeline, about 50 seconds.', script: CHINA },
  { id: 'korea', name: 'Geopolitics: the Korean front', note: 'Letterbox, bleach grade, a map invasion with tanks, a split screen, a collage and a bar chart.', script: KOREA },
  { id: 'tour', name: 'Every preset (render check)', note: 'Each move, cut, reveal, grade, layout, text style, map, chart, timeline and article once, about two minutes.', script: TOUR },
];

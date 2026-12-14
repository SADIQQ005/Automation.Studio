import { continueRender, delayRender } from 'remotion';
// Faces bundled with the app (all under the SIL Open Font License).
import '@fontsource-variable/inter';
import '@fontsource-variable/source-serif-4';
import '@fontsource-variable/montserrat';
// Real italics for the photo-card captions (fonts without them get a gentle slant instead).
import '@fontsource-variable/inter/wght-italic.css';
import '@fontsource-variable/montserrat/wght-italic.css';
import '@fontsource/poppins/400-italic.css';
import '@fontsource/poppins/600-italic.css';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
import '@fontsource/poppins/800.css';
import '@fontsource/bebas-neue';
// Free stand-ins for the paid faces (Tempting, Avant Garde, Cooper). When the real face is
// installed on the Mac it comes first in its stack and these are never used.
import '@fontsource/great-vibes';
import '@fontsource/didact-gothic';
import '@fontsource/caprasimo';
// Chapter-card titles (Aref Ruqaa, SIL Open Font License), bundled from src/assets/fonts.
import './chapterFont.css';

const handle = delayRender('Waiting for bundled fonts');

const FACES = [
  '"Inter Variable"',
  '"Source Serif 4 Variable"',
  '"Montserrat Variable"',
  'Poppins',
  '"Bebas Neue"',
  '"Great Vibes"',
  '"Didact Gothic"',
  'Caprasimo',
  '"Aref Ruqaa"',
];

// Faces on the Mac itself (Impact, Helvetica, Courier New, and any installed paid face) need no loading.
// The italics (town and province names on maps, photo-card captions) and the heaviest weight (the big
// country names printed on maps) are loaded too: a face first asked for mid-render arrives a few frames
// late, and those frames are drawn in a stand-in font.
const ITALIC_FACES = ['"Inter Variable"', '"Montserrat Variable"', 'Poppins'];
Promise.all([
  ...FACES.flatMap((face) => [document.fonts.load(`400 1em ${face}`), document.fonts.load(`700 1em ${face}`)]),
  ...ITALIC_FACES.flatMap((face) => [document.fonts.load(`italic 400 1em ${face}`), document.fonts.load(`italic 600 1em ${face}`)]),
  document.fonts.load('900 1em "Montserrat Variable"'),
])
  .then(() => continueRender(handle))
  .catch(() => continueRender(handle));

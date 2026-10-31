import { continueRender, delayRender } from 'remotion';
import '@fontsource-variable/inter';
import '@fontsource-variable/source-serif-4';

const handle = delayRender('Waiting for bundled fonts');

Promise.all([
  document.fonts.load('400 1em "Inter Variable"'),
  document.fonts.load('700 1em "Inter Variable"'),
  document.fonts.load('400 1em "Source Serif 4 Variable"'),
  document.fonts.load('700 1em "Source Serif 4 Variable"'),
])
  .then(() => continueRender(handle))
  .catch(() => continueRender(handle));

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import '@fontsource-variable/inter';
import '@fontsource-variable/source-serif-4';
// The studio's font pairs (see src/core/fonts.ts), so the editor preview matches the render.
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
import '@fontsource/great-vibes';
import '@fontsource/didact-gothic';
import '@fontsource/caprasimo';
import './engine/chapterFont.css';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

PROJECT SPECIFICATION: DOCUMENTARY MOTION STUDIO
1. Project objective
Build a local-first documentary motion-graphics application for creating high-quality video assets for economics documentaries and editorial YouTube videos.
The application must let a user import data, text, articles, newspaper scans, PDF pages, and still images, animate those assets using precise, configurable motion controls, and export finished MP4 clips for use in DaVinci Resolve.
This is a conventional graphics and video-rendering application. It is not an AI video generator.
All core animations must be generated programmatically from the user's source material, using deterministic frame-based rendering.
Core production modules
1. Chart Studio — line charts, bar charts, and pie charts.
2. Text Card Studio — animated editorial typography and statistics.
3. Article & Newspaper Studio — pan, zoom, document navigation, and drawn annotations.
4. Picture Animation Studio — controlled camera movement and subtle image treatments.
All four modules must share the same project model, visual theme system, animation primitives, preview conventions, and video-rendering pipeline.
2. Non-negotiable design principles
Visual authenticity
- Do not generate or invent source photographs, news articles, newspaper scans, charts, or historical documents.
- Preserve the original pixels and layout of imported images and document pages unless the user explicitly applies an adjustment.
- Do not automatically add film grain, vignettes, scratches, shadows, or decorative effects to every scene.
- Make textures and effects optional, adjustable, and disabled by default unless a preset explicitly enables them.
- Use real font files and deliberate typographic layouts.
- Use consistent spacing, line weights, axes, and labels.
- Keep motion restrained, purposeful, and easy to read.
- Never distort chart values for visual impact.
- Never silently rewrite imported article text or supplied statistics.
- Do not add AI-generated content to the rendering pipeline.
Animation quality
- Use deterministic frame-based animation.
- Avoid reliance on wall-clock timers, uncontrolled CSS transitions, or browser-recording workflows for exported video.
- Use explicit start frames, durations, easing functions, and animation parameters.
- Ensure that rendering the same saved project twice produces equivalent visual output.
- Ensure preview and rendered output use the same composition and timing logic.
Local-first operation
- Run the development application on the user's Mac.
- Render video locally.
- Store project metadata and settings locally.
- Allow users to choose an output directory.
- Do not require user accounts, cloud rendering, a remote database, or paid external APIs for the core features.
- Clearly communicate missing dependencies and rendering failures.
3. Recommended technology stack
Use the following architecture unless inspection of the existing repository identifies a compelling reason to adapt it.
- React for the user interface.
- TypeScript with strict type checking.
- Vite for frontend development.
- Remotion for frame-based video compositions and preview.
- Remotion Player for interactive playback.
- Remotion Renderer and CLI for local video rendering.
- D3.js for chart scales, axes, geometry, and data visualization.
- SVG for crisp chart shapes, text annotations, and vector drawing.
- Canvas only when it offers a practical advantage for effects or image processing.
- Zod for validating project data and user inputs.
- Papa Parse for CSV import.
- Zustand for shared client-side state if needed.
- Lucide React for interface icons.
- Node.js for local file access and render orchestration.
- FFmpeg as required by the selected video-rendering pipeline.
Use mutually compatible versions of Remotion packages. Check their current installation requirements and licensing before committing to dependencies.
Do not add Electron or Tauri in the first milestone. A local Vite application with a Node-based render process is sufficient to validate the architecture. Design the filesystem and rendering boundaries so a desktop wrapper can be added later.
4. Application layout
Build a clean desktop-first workspace.
Main navigation
Provide four primary sections:
- Charts
- Text Cards
- Articles
- Pictures
Also provide access to:
- Projects
- Themes
- Export history or recent renders, if implemented without unnecessary complexity.
Workspace layout
Use a three-column editor where practical:
- Left panel: input material, data, layers, or assets.
- Center panel: composition preview.
- Right panel: appearance, animation, and export settings.
Place a compact timeline beneath the preview when the selected module needs it.
The UI should feel like a restrained professional editing tool, not a generic AI dashboard.
Design system
Default theme:
- Background: warm off-white, approximately #F7F5F0.
- Primary text: near-black, approximately #202020.
- Accent: restrained orange, approximately #D97736.
- Secondary colors: neutral gray.
- Fine gridlines and understated separators.
- Consistent spacing and typography.
Support additional themes:
- Minimalist economics documentary.
- Bold editorial typography.
- Archival document treatment.
Themes should be editable configurations, not separate implementations of the same components.
5. Shared project model
Define a versioned TypeScript schema for saved projects.
Every project must contain:
- Unique project ID.
- Project name.
- Schema version.
- Composition type.
- Canvas width and height.
- Frame rate.
- Duration in frames or seconds.
- Theme configuration.
- Source assets and their local references.
- Module-specific content.
- Animation settings.
- Export configuration.
Use a discriminated union for the different composition types. Do not represent every module using a single enormous interface filled with unrelated optional fields.
Proposed structure:
Project
  ├── id
  ├── schemaVersion
  ├── name
  ├── compositionType
  ├── canvas
  ├── theme
  ├── assets
  ├── content
  ├── animation
  └── exportSettings


Define separate typed models for:
- ChartProject
- TextCardProject
- ArticleProject
- PictureProject
Create shared types for:
- Canvas settings.
- Asset references.
- Theme settings.
- Animation presets.
- Keyframe timing.
- Easing.
- Camera transforms.
- Annotation shapes.
- Export settings.
Include a project schema version and validation. If the format changes later, provide a migration mechanism instead of silently breaking old projects.
6. Chart Studio
Inputs
Support both:
- Pasting tabular data.
- Importing CSV files.
Normalize imported data into a shared internal representation.
Validate:
- Missing labels.
- Invalid numeric values.
- Empty datasets.
- Incompatible chart types.
- Missing values and duplicate categories.
- Unusually large values or ranges that could make the chart unreadable.
Show actionable validation messages instead of silently dropping invalid data.
Chart types
Implement:
1. Line chart.
2. Bar chart.
3. Pie chart.
Line chart features
- Multiple series.
- Configurable axes.
- Labels and units.
- Optional markers.
- Optional gridlines.
- Progressive line drawing.
- Animated endpoint or value labels.
- Optional annotation callouts.
Bar chart features
- Vertical bars initially.
- Multiple series where applicable.
- Correct numeric scaling.
- Animated growth from the baseline.
- Value labels.
- Category labels.
- Optional highlight of a selected bar.
Pie chart features
- Accurate segment proportions.
- Animated segment reveal.
- Category names and percentages.
- Optional emphasis of a segment.
- A readable legend when required.
Never invent data, units, sources, or historical values.
Chart appearance
Use consistent typography, margins, colors, and labels across all chart types.
All dimensions must be independent of the editor's screen size. Render compositions at the configured video resolution.
7. Text Card Studio
Input
Provide a multiline text editor.
Support:
- A title.
- Body text.
- Emphasized phrases.
- Optional subtitles.
- Optional source footnotes.
Allow manual line breaks and word or phrase emphasis.
Layout controls
- Font family.
- Font size.
- Font weight.
- Text alignment.
- Line height.
- Letter spacing.
- Text block position.
- Maximum text width.
- Background color.
- Accent color.
- Optional graphic rules and simple shapes.
Bundle or reference appropriately licensed fonts. Do not depend on fonts that happen to be installed on the developer's machine without a fallback.
Animation presets
Implement:
- Fade in.
- Slide in.
- Mask reveal.
- Line-by-line reveal.
- Word-by-word reveal.
- Typewriter reveal.
- Highlight-bar reveal.
- Animated underline.
Presets must use shared frame-based animation primitives.
The user must be able to configure duration, delay, easing, and hold time.
Do not automatically animate every word independently. Default animations should be restrained and suitable for documentary narration.
8. Article & Newspaper Studio
Supported source material
Initial version:
- PNG and JPEG images.
- Scanned newspaper images.
- Screenshots of articles.
- PDF pages converted into image assets through a suitable local workflow.
- Pasted article text for a separate editorial layout.
Later versions may add:
- OCR-assisted text selection.
- Direct PDF text extraction.
- Multi-page document sequences.
- More advanced annotation tools.
Preserve the original imported document as the visual source. Do not rebuild an imported newspaper from generated text unless the user explicitly selects a re-typeset layout.
Camera controls
Implement:
- Start and end camera positions.
- Zoom level.
- Pan position.
- Duration.
- Easing.
- Optional intermediate keyframes.
- Safe bounds to prevent unintended blank edges.
Use a consistent document coordinate system for camera transforms and annotations.
Annotation tools
Implement:
- Freehand ink underline.
- Circle.
- Rectangle.
- Arrow.
- Highlight band.
Annotation properties should include:
- Position or points.
- Color.
- Stroke width.
- Start frame.
- Duration.
- Optional persistence after drawing.
Ink strokes must be animated progressively along their paths. A circle or underline should look like it is being drawn, rather than simply appearing as a completed shape.
Use vector strokes with optional, subtle edge variation. Avoid excessive wobble or cartoon-like drawing.
Highlights should remain aligned with the source text when the camera moves.
OCR
Treat OCR as a later enhancement, not a blocker for the initial release.
If implemented, OCR should identify text regions and help the user select them. The original image must remain the authoritative visual source.
OCR failures must be recoverable through manual selection and drawing tools.
9. Picture Animation Studio
Inputs
Accept still-image assets such as:
- PNG.
- JPEG.
- WebP, if supported by the chosen rendering path.
Handle large source images safely and preserve adequate resolution for the selected output.
Camera movement
Implement:
- Slow push-in.
- Pull-back.
- Left-to-right pan.
- Right-to-left pan.
- Vertical pan.
- Custom start and end positions.
- Optional intermediate keyframes.
Use smooth, deterministic easing. Prevent visible black edges or unintended empty regions when moving the camera.
Let the user choose the focal point or subject area. Provide a preview of the framing.
Image treatments
Optional controls:
- Brightness.
- Contrast.
- Saturation.
- Vignette.
- Film grain.
- Gentle blur, where appropriate.
- Optional parallax in a later release.
All effects must be adjustable. Keep them disabled by default.
Preserve the source image without generative alteration. Do not synthesize new background areas or invent details beyond the original photograph.
Parallax is a later feature because it may require user-created masks or depth information.
10. Shared animation engine
Build a reusable animation layer for all modules.
It must provide:
- Frame-based progress calculations.
- Interpolation.
- Easing functions.
- Delay and duration handling.
- Start and end values.
- Optional keyframes.
- Fade and transform primitives.
- Camera movement.
- SVG path reveal.
- Numeric counters.
- Layer ordering.
Every animation should be a pure function of the project configuration and current frame wherever possible.
Avoid using Date.now(), random unseeded values, CSS animations driven by real time, or browser timers inside exported compositions.
If procedural grain or other randomized effects are implemented, use a deterministic seed so repeated renders remain visually consistent.
The preview and renderer must consume the same animation definitions.
11. Rendering and export
Use Remotion to render actual video files locally.
Initial export requirements
- MP4 container.
- H.264 video.
- 1920 × 1080 resolution.
- 30 frames per second.
- User-configurable duration.
- No audio unless explicitly supplied.
- Correct output file extension.
- Selectable output location.
Make 60 fps an optional later setting after 30 fps is reliable.
Rendering behavior
The user must be able to:
1. Choose an export filename.
2. Choose the output directory.
3. Start rendering.
4. See rendering progress.
5. Cancel where supported by the rendering pipeline.
6. Receive a clear error if rendering fails.
7. Open the resulting file location.
Do not report success before the renderer confirms that the file has been produced.
Use temporary directories for intermediate assets and clean them up safely.
Never delete or overwrite source assets without explicit user consent.
Validate all filesystem paths and prevent arbitrary path operations from UI input.
Transparent export
Plan for transparent-background exports as a later feature. Use a format that supports alpha, such as an appropriate ProRes variant or WebM configuration, rather than promising that ordinary H.264 MP4 preserves transparency.
12. Local project and asset management
Provide a local project workflow.
Each project should have:
- Project configuration.
- An assets directory.
- Optional generated preview files.
- Export history or metadata if useful.
Preserve the distinction between:
- Original source assets.
- Derived or cached assets.
- Rendered output files.
Prefer project-relative asset references so projects can be moved between folders where practical.
If assets are moved or missing, show a relinking workflow instead of silently replacing them.
Do not require a database for the MVP.
13. Error handling and quality
Handle:
- Unsupported file formats.
- Corrupt images.
- Invalid CSV data.
- Missing fonts.
- Missing source assets.
- Invalid animation parameters.
- Render failures.
- Insufficient disk space when detectable.
- Large images that exceed practical memory limits.
Errors should tell the user what happened and what to do next.
Add unit tests for:
- CSV parsing and validation.
- Project schema validation.
- Frame interpolation.
- Camera transforms.
- Chart geometry and value scaling.
- Annotation timing.
- Project serialization and loading.
Add rendering smoke tests using short sample compositions.
14. Performance
- Keep preview rendering separate from expensive export rendering.
- Avoid rerendering the entire application for every frame.
- Use efficient SVG and canvas operations where appropriate.
- Avoid loading full-resolution images repeatedly.
- Reuse cached assets where safe.
- Report rendering progress without overwhelming the interface.
- Start with a single active render job; implement a queue only when needed.
15. Explicit non-goals for the first version
Do not initially implement:
- AI image generation.
- AI video generation.
- Cloud rendering.
- User accounts or collaboration.
- A full multitrack video editor.
- Automatic online article scraping.
- Automatic OCR-driven annotation placement.
- Complex 3D scenes.
- Automatic creation of historical facts or sources.
- A general-purpose compositing suite.
These may be considered after the core workflow is reliable.
16. Required development phases
Work incrementally.
Phase 0: Repository inspection
Inspect the existing repository and environment.
Identify:
- Existing project structure.
- Node and npm versions.
- Existing dependencies.
- Current build and test commands.
- Any existing chart or rendering functionality.
Do not overwrite existing work without understanding it.
Document the findings and propose the smallest viable first implementation.
Phase 1: App shell and rendering proof
- Create or adapt the Vite React TypeScript project.
- Set up the Remotion composition entry point.
- Create the application shell.
- Create one simple sample chart.
- Render a short MP4 locally.
- Verify the resulting file and report its actual path.
This phase is complete only when a real video file is successfully rendered.
Phase 2: Chart Studio
- Add pasteable data input.
- Add CSV import.
- Implement line, bar, and pie charts.
- Add basic animation.
- Add export controls.
Phase 3: Text Card Studio
- Implement typography and layout controls.
- Add reusable animation presets.
- Support titles, emphasized phrases, and footnotes.
- Render text cards through the shared pipeline.
Phase 4: Picture Animation Studio
- Import images.
- Implement camera movement.
- Add focal point controls.
- Add optional image treatments.
- Export MP4.
Phase 5: Article & Newspaper Studio
- Import article images and document pages.
- Implement camera movement.
- Add vector annotation tools.
- Animate annotations in sync with the camera.
- Export MP4.
Phase 6: Reliability and polish
- Save and reopen projects.
- Improve error handling.
- Add automated tests.
- Check full-resolution output.
- Verify compatibility with DaVinci Resolve.
- Document installation and usage.
Complete and verify one phase before beginning the next. If a phase exposes an architectural issue, fix it before building additional features on top of it.
17. Required deliverables
Maintain these repository documents:
- PROJECT_SPEC.md — this specification.
- TASKS.md — phase-by-phase checklist.
- README.md — installation, startup, and export instructions.
- ARCHITECTURE.md — module boundaries, data flow, and rendering decisions.
Include:
- Working application source.
- Typed project schemas.
- Sample data and a sample project.
- Automated tests for critical logic.
- A working MP4 export workflow.
- Documented known limitations.
18. Definition of done
The MVP is not complete merely because the interface looks finished.
It is complete when a user can:
1. Run the application locally on a Mac.
2. Enter or import data and create a chart.
3. Create an animated text card.
4. Import a still photograph and animate its camera.
5. Import an article or newspaper image and add animated annotations.
6. Preview each composition.
7. Export real MP4 files locally.
8. Open those files in DaVinci Resolve.
9. Save and reopen a project without losing its configuration.
Features that are not implemented must be marked as incomplete, not simulated by decorative controls.
19. Instructions to the coding agent
Act as a senior frontend and rendering engineer.
Before making changes, inspect the current repository and report your findings.
Create a phased implementation plan and maintain TASKS.md.
Work on the smallest verifiable feature first.
Use TypeScript types rather than any wherever practical.
Follow official dependency documentation and check package compatibility.
Do not fabricate test results, successful renders, or implemented features.
Run the available tests and build commands after meaningful changes.
If a feature cannot be completed because of an environment limitation, explain the limitation and provide a concrete next step.
At the end of each phase, report:
- What was implemented.
- Which files were created or changed.
- Which tests and builds were run.
- Whether a real MP4 render succeeded.
- Any known limitations.
- The next recommended task.
Begin with Phase 0 and Phase 1 only. Do not attempt to implement every studio in one enormous change. take it step by step. Wait for my confirmation before moving to next step and first align the ui with the app functionality. 

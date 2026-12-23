# Yashika Varshney · Product Designer

The repository root and this standalone Astro project both serve this page. Root commands write to `dist/` and commands here write to `site/dist/`. Only the selected output directory is needed for hosting. For subdirectory hosting, set `SITE_URL` to the full URL including a trailing slash when building and previewing.

From this directory, run `npm ci`, `npm run check`, `npm run build`, then `npm run preview -- --port 4356`. With Playwright Chromium installed, run `npm test` in another terminal in this directory. Override `PREVIEW_URL` for another port or base path.

## The 3D studio

`src/world.ts` draws the page's scene in real time with Three.js. The page opens and closes on Yashika in a charcoal studio; in between, the light turns to paper and each project comes on stage. Scrolling moves the camera between the stops in `plan()`, one for each section.

`src/flight.ts` plays a recording of the same scene in desktop browsers without hardware WebGL. After changing the scene, run `npm run record` to refresh `public/flight`. Add `?live` to the address to force the real-time version.

`node studio/crop.mjs` prepares the artwork in `public/work` from her earlier media. Post screenshots are cropped to the artwork because their headers name an employer.

`node studio/poses.mjs` cuts out Yashika's poses. Put each one in `../source/poses` as a PNG on solid green, framed like `reference.png` there.

Earlier versions are kept in `studio/archive`.

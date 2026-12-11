# Renderer overhaul

The hybrid preview runs at `http://127.0.0.1:8000/`. Add `?renderer=dom` to compare its SVG foliage path. The original site is available locally at `http://127.0.0.1:8001/` and in the branch `reference/renderer-before-overhaul` at `376da75`. The first optimization pass is in `performance/dom-optimization`. The separate `experiment/pixi-renderer` branch also retains the PixiJS particle trial.

Drag, swipe, scroll, or use the arrow keys to pan. Pinch or use Ctrl+wheel to zoom around the gesture. Use + and − to zoom from the keyboard and 0 to reset. Enter or Space opens the focused tile. Escape closes the panel and returns focus. Reduced motion keeps the wall still between camera moves and disables the environmental responses.

## Rendering changes

- The native hex grid, offsets, tile content, and panel remain HTML and CSS. The coplanar substrate paints as one group. Reusable blurred hex images replace repeated tile-shadow filters. The existing seeded engraving, material, and vegetation generators still supply the art.
- Foliage builds in small batches after the wall accepts input. Springs start near equilibrium and share the same state across the WebGL and SVG renderers. The camera uses elapsed-time easing and inertia. Decoration runs on a separate budget inside the same scheduler and pauses when the document is hidden or a panel is open.
- PixiJS packs the generated leaf and stem SVG artwork into reusable texture atlases. It draws articulated foliage and its moving silhouettes, with viewport culling and capped render resolution. The SVG scene covers startup, reduced motion, unavailable WebGL, and context loss. The wall substrate stays in CSS so the browser keeps the exact procedural surface and mortar edges without a large raster download. [PixiJS application guide](https://pixijs.com/8.x/guides/components/application)
- Cursor movement creates short-lived gusts that feed the branch springs, individual leaf hinges, and spores. The existing perspective puts foliage ahead of the wall, with a smaller additional offset for spores. Ambient sway combines phases and rates per plant. Light movement, tile lift, and the panel entrance are intentionally restrained.
- The four Chiroptera photos are the original JPEG bytes, requested only through the project panel. PDFs remain on-demand links. Google Fonts keeps the existing families and axes and loads its stylesheet without blocking the wall script.

## Measurements

The table uses a 3.6-second camera path driven through Chrome DevTools and frame timestamps from Playwright. First scene frame is the second animation frame after input handlers are attached, measured from navigation. The first frame is available before the deferred foliage atlas finishes loading.

| Profile | Original → hybrid average FPS | Original → hybrid p95 frame time | Original → hybrid first scene frame |
|---|---:|---:|---:|
| Desktop, 1440×900 at 1× | 19 → 51 | 83 → 33 ms | 1,159 → 475 ms |
| Mobile, 390×844 at 2× | 29 → 59 | 50 → 17 ms | 911 → 422 ms |
| High-DPI desktop, 1440×900 at 2× | 21 → 56 | 67 → 33 ms | 1,085 → 497 ms |

A separate renderer-only comparison with the new effects enabled measured 44 → 59 FPS at high DPI when switching from SVG to PixiJS. After consolidating GPU texture loading into one SVG decode per atlas, the final WebGL run averaged 58 FPS at desktop 1×, 60 FPS on mobile, and 57 FPS at desktop 2×. The corresponding p95 frame times were 17.1, 16.9, and 18.0 ms. Under 4× CPU throttling, the final SVG and WebGL paths averaged 14 and 18 FPS. That stress case still falls short of 60 FPS.

The desktop trace showed 2,503 → 869 ms of compositor layer preparation, 262 → 69 ms of style updates, and 407 → 17 ms of main-thread paint over the drag. It recorded 81 ms of layout in the original path and no main-thread Layout event in the hybrid path. Scripting rose from 81 to 573 ms as the new solver and GPU submission took on more work. The trace touched 543 → 446 layer IDs over the interval. That count includes layer changes over time. The GPU atlas itself occupied about 4 MiB at 1× and 8 MiB at 1.5× resolution, excluding framebuffers, effects, and driver allocations.

The mounted scene went from 54,977 DOM nodes and 53,856 SVG nodes to 10,167 and 9,110 respectively. Desktop wall generation measured 59 → 77 ms. Plant construction moved from one 162 ms startup block to around 110 ms of measured CPU work spread across batches. The startup spring warm-up went from 400 integration steps and 5.4 ms to zero steps. During the desktop drag the solver used 34.5 ms across 75 updates in the original scene and 55.9 ms across 255 substeps in the hybrid.

The original desktop document transferred about 280 kB locally, with the four JPEGs embedded. The hybrid document transferred about 177 kB. Both used the same font requests, about 186 kB in this cold Chrome run. Neither requested separate JPEGs or PDFs on the opening view. The WebGL path then loaded about 920 kB of uncompressed, cacheable JavaScript after the first usable frame. The deferred download is a tradeoff for GPU rendering.

In the paired Lighthouse runs with provided throttling, first contentful paint improved from 2.42 to 1.62 seconds, while total blocking time rose from 92 to 485 ms and the performance score fell from 94 to 87. The main remaining cold-load cost is WebGL initialization. An isolated timing probe attributed roughly one second to creating and initializing the renderer on this machine. The SVG fallback draws the wall while GPU setup loads, and setup waits when a drag or panel interaction is active.

In the isolated spore test, PixiJS saved about 0.1 ms of CPU submission time on desktop and was slightly slower on the mobile profile. The hybrid therefore keeps the existing Canvas 2D glow sprites on the shared wind and camera timeline. [PixiJS particle container guide](https://pixijs.com/8.x/guides/components/scene-objects/particle-container)

## Validation

Playwright compared the source data for all 36 tiles, their rendered sizes and positions, all 630 polygon pairs, plant anchors, and wall bounds. It opened every project via its hash, compared every panel link, and requested all 17 local link targets. It checked the gallery and PDFs, keyboard focus and Escape, panning, wheel and keyboard zoom, touch pinch and tap, wind response, reduced motion, and both WebGL load failure and context loss. The cross-renderer screenshots used three fixed camera positions and matching poses. The largest share of pixels changing by more than 12 levels on any color channel was about 0.66% between the final SVG and GPU foliage shots. The differences are concentrated around foliage edges and shadows.

Raw Chrome traces, Lighthouse reports, Playwright scripts, measurements, and screenshots are in `%TEMP%\portfolio-review`. Start with `review-performance.json`, `release-hybrid-results.json`, and `final-validation.json`. The performance runs used headless Chrome on Windows with AMD Radeon graphics. Mobile and 4× CPU throttling are emulations. Browser-specific performance on actual phones, Firefox, and Safari remains unmeasured.

## Portfolio update and first-frame handoff

The first-frame handoff trial was reverted after the owner reported worse startup lag on the local preview. The site again uses the original SVG-to-Pixi startup path. The measurements below record the trial.

Chrome traces of the original wall and paired runs of the 38-tile wall showed the opening camera in place by the first sampled wall frame. The production fonts completed during startup and the SVG plants appeared in batches while the wall was usable. Deferred foliage construction and atlas preparation accounted for more elapsed time than `Application.init()` on this run. The repeatable visual glitch was a frame with both SVG and GPU foliage visible. It occurred in all 30 paired baseline WebGL navigations across the desktop, mobile, and high-DPI profiles.

During the trial, the Pixi canvas stayed hidden while setup ran. The scene scheduler used the current camera, viewport, and solver state to draw a complete frame, then revealed the canvas and hid the SVG holders in the same callback. Setup waited for camera movement, panels, and hidden tabs. Context loss restored the current leaf and joint transforms in the SVG faces and shadows before the canvas was removed. The paired startup samples captured zero frames with doubled foliage or a blank handoff. The trial used the original camera placement, font loading, deferred SVG batches, viewport culling, atlas resolution, and animation settings.

### Matched Chrome runs

Headless Chrome 158 on Windows, with production fonts and the local Pixi module. Each row has five interleaved cold-context or warm-reload samples per version. The first desktop and mobile samples also captured Chrome trace filmstrips. Before and after both include the two new tiles. First usable is the second animation frame after input setup, as above. Stable means all SVG generation and initial font loading have completed and the chosen foliage layer is visible. The blocking column sums the portion beyond 50 ms of main-thread long tasks starting between first contentful paint and stable scene time. This is a startup-window measure. Times are milliseconds. Brackets show the observed range. With five samples the nearest-rank p95 is the upper endpoint.

| Profile | Cache | First usable median [range] | Stable median [range] | Startup blocking median [range] |
|---|---|---:|---:|---:|
| Desktop 1440×900, 1×, GPU | Cold | 206 [174–247] → 200 [179–211] | 2105 [1928–2697] → 2056 [1861–2507] | 578 [471–720] → 481 [378–773] |
| Desktop 1440×900, 1×, GPU | Warm | 186 [176–206] → 174 [160–206] | 1026 [995–1367] → 978 [961–1262] | 281 [253–431] → 212 [193–342] |
| Mobile 390×844, 2×, GPU | Cold | 182 [176–189] → 201 [178–216] | 1148 [1131–1275] → 1125 [1070–1284] | 277 [261–367] → 226 [220–278] |
| Mobile 390×844, 2×, GPU | Warm | 114 [110–121] → 117 [112–119] | 678 [676–725] → 685 [649–694] | 184 [182–209] → 149 [137–169] |
| Desktop 1440×900, 2×, GPU | Cold | 174 [171–193] → 177 [170–178] | 1993 [1898–2071] → 1966 [1828–2126] | 474 [417–532] → 430 [355–540] |
| Desktop 1440×900, 2×, GPU | Warm | 178 [171–218] → 176 [171–246] | 1052 [1015–1177] → 1034 [1001–1185] | 238 [210–260] → 178 [157–218] |
| Desktop 1×, SVG | Cold | 177 [166–192] → 190 [173–202] | 1383 [1304–1722] → 1449 [1342–2004] | 138 [102–257] → 155 [123–373] |
| Desktop 1×, SVG | Warm | 188 [179–225] → 200 [184–254] | 621 [564–737] → 614 [571–904] | 0 [0–0] → 0 [0–0] |
| Mobile 2×, SVG | Cold | 198 [175–212] → 183 [180–192] | 694 [654–784] → 681 [659–874] | 15 [0–65] → 20 [0–97] |
| Mobile 2×, SVG | Warm | 115 [110–123] → 113 [110–134] | 324 [314–362] → 342 [315–377] | 0 [0–0] → 0 [0–0] |
| Mobile 2×, SVG, 4× CPU throttle | Cold | 1347 [1312–1433] → 1338 [1271–1384] | 4981 [4820–5912] → 5118 [4763–5234] | 1964 [1682–2193] → 1869 [1759–2239] |
| Mobile 2×, SVG, 4× CPU throttle | Warm | 1041 [952–1260] → 1041 [1011–1260] | 2693 [2577–4978] → 2596 [2587–3001] | 427 [262–1338] → 430 [287–848] |

On desktop 1× cold loads, median wall construction was 103 → 101 ms, deferred SVG generation elapsed in 1183 → 1193 ms, module import took 110 → 111 ms, WebGL initialization took 37 → 49 ms, atlas creation took 359 → 321 ms, and the first render took 91 → 53 ms. On mobile the first render was 50 → 33 ms. Startup timings varied by profile and cache state. Every GPU profile had lower median startup blocking, while the mobile cold run's median first usable frame took 19 ms longer. The raw samples also record first contentful paint and the long task durations.

The 3.6-second drag used mouse input on desktop and touch input on mobile. Across five warm runs, median per-run p95 frame times were 33 → 33 ms on desktop 1× GPU, 33 → 33 ms on desktop 2× GPU, and 17 → 17 ms on mobile GPU. SVG medians were 117 → 117 ms on desktop, 17 → 17 ms on mobile, and 84 → 84 ms on the 4× throttled mobile profile.

Chrome trace resource events recorded 1,106,426 → 1,108,259 local bytes on cold WebGL loads, plus 187,033 bytes of Google Fonts traffic on each version. Warm reloads transferred 181,358 → 182,427 local bytes and reused the cached fonts and renderer modules. These figures include the test timing probes and use the uncompressed local server.

### Portfolio and renderer validation

- The original 36 tiles kept their rendered positions, text, and artwork. All 703 pairs of CSS-rounded tile polygons cleared, including the supplied offsets. The new tiles cleared all other faces at their focus positions on the desktop, mobile, and high-DPI profiles. The Melittin and Bio-AI Ethics seams measured 3.00 and 3.36 CSS px against their named neighbors in wall coordinates. Both captions fit at the existing font sizes. The pre-existing coverage warning was identical in both versions.
- The substrate, all 25 cavity cells, and the hashes of all 49 plant anchors and artwork matched. The content screenshot differences were localized to the new faces and their shadows. Nine fixed-pose GPU screenshot pairs compared the two startup paths with matching camera, initial spore positions, leaf and joint angles, and loaded fonts. At most five pixels differed in any pair, each by at most 12 levels on every color channel.
- Chrome opened all 38 hashes and verified panel targets, Escape and keyboard focus, mouse panning and zoom, touch taps and pinch, cursor lighting, wind, and spores. All 19 local panel targets returned successfully. Each new PDF was requested on link activation and matched the exact bytes from the supplied ZIP. The report has 9 pages and the essay has 30 pages.
- First-frame WebGL readback contained rendered foliage with the canvas still hidden. Reduced motion, blocked fonts, SVG-only mode, rejected module import, unavailable WebGL, an injected first-render exception, and WebGL context loss during setup, first draw and active rendering were exercised. Desktop and mobile startup tests included a hash panel, drag, resize and tab visibility changes while setup was pending.

The follow-up placements move Bio-AI Ethics and Melittin farther from Period Futures and Madabhushi. After the final moves and Foveate-size adjustments, all 703 wall polygon pairs and 222 screen-projected comparisons passed on desktop, high-DPI desktop, and emulated mobile. All 25 cavities and 49 plant artwork and anchor hashes matched the initial layout. The startup measurements above used the initial placements.

The filler strip adds ten substrate hexes between the two groups. Desktop, high-DPI desktop, and emulated mobile checks matched all 124 existing substrate and cavity faces, with the right side translated by one hex. The 49 plant artworks matched, the 703 tile polygon pairs passed, and Chrome reached the far-right tile at the widened pan bounds. The overview is `filler-column-desktop.png`.

Recordings, filmstrips, steady-state screenshots, trace data, and raw timing and validation JSON are in `%TEMP%\portfolio-two-works-review`. Open `review.html` for the visual comparisons. The mobile and CPU throttle results use Chrome emulation.

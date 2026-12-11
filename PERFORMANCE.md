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

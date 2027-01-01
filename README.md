# lumadisplay — Generative Visual Art Studio

A desktop-first generative visual art playground. Create, explore, combine, animate and export procedural artwork in real time — no GLSL required.

lumadisplay is a local-first creative instrument: twenty-five curated procedural presets across four genuinely different rendering systems — including fourteen showcase shaders (a lensed black hole, a plasma storm, prismatic stained glass, a warp-gate tunnel, a 4D quaternion Julia fractal, a fireworks finale over a reflecting bay, a convective star with prominence arches, a rain-slick neon avenue you can drive down, a bioluminescent jellyfish shoal, a meshing brass orrery, a ray-marched 3D gyroscope relic reflected in a liquid mirror, an endless self-similar stained-glass cathedral zoom, a banked supercell chase with forked lightning and a twilight starling murmuration) plus two dedicated 3D GPU particle centrepieces (**Stellar Maelstrom**'s flythrough and **Snowfall**'s polar-night snowstorm) — typed controls generated from schemas, a real layer stack, constrained randomization, four-up **Variations**, **Snapshots** with A/B compare, autosaved projects in IndexedDB, clean high-resolution PNG (and experimental WebM) export, and an optional **OpenCode** creative assistant that produces validated, previewable visual recipes.

![lumadisplay studio](docs/screenshots/studio-home.png)

---

## 1. Quick start

**Requirements**

- Node.js 20+ and npm (built and verified with Node 25.3.0 / npm 11.6.2)
- A modern desktop browser with WebGL 2 (developed and verified in Chrome)
- No account, no API key and no AI setup are needed to use the studio

### Option A — one-click launch (no terminal needed)

| Platform | How to start |
| --- | --- |
| **Windows** | Double-click **`run-lumadisplay.cmd`** |
| **macOS** | Double-click **`run-lumadisplay.command`** (first time: right-click → Open, or run `chmod +x run-lumadisplay.command run-lumadisplay.sh`) |
| **Linux / macOS terminal** | `./run-lumadisplay.sh` (run `chmod +x run-lumadisplay.sh` once if needed) |
| **Any terminal** | `npm run launch` |

The launcher does everything for you and opens the studio in your default browser:

1. Checks that Node.js is installed (the `.cmd` / `.command` files show a friendly message if not).
2. Runs `npm install` the first time (or when `package.json` is newer than the installed packages).
3. Creates the production build on first run, or automatically rebuilds when anything in `src/`, `server/` or `public/` changed.
4. Starts the compiled server, which hosts both the studio and the local AI bridge, then waits until it is healthy.
5. Opens `http://127.0.0.1:8787` in your browser. If port 8787 is already busy with something else it automatically uses the next free port (8787–8798); if lumadisplay itself is already running it just opens the existing window.
6. Keep the console window open while you create. Press `Ctrl+C` (or close the window) to stop.

Useful flags (all work after `node scripts/launch.mjs` or in the launcher):

| Flag | npm shortcut | Effect |
| --- | --- | --- |
| `--rebuild` | `npm run launch:rebuild` | Force a fresh production build before starting |
| `--mock` | `npm run launch:mock` | Start with the clearly-labeled **mock** AI provider (simulated responses, development only) |
| `--no-browser` | — | Start the server without opening a browser tab |

> The one-click launch runs the production build (`npm start`-style). For development with hot reload, use Option B.

### Option B — development mode

```bash
npm install
npm run dev
```

Open **http://localhost:5173**. This command starts:

- the Vite dev server on `localhost:5173` (hot reload), and
- the small local Node bridge on `127.0.0.1:8787` (serves the optional AI assistant; the studio works fully without it).

If you only want the studio without the AI bridge, run `npm run dev:web`.

### Manual production build

```bash
npm run build      # typecheck + Vite production bundle + compiled server (dist/ and dist-server/)
npm start          # serves the built app AND the AI bridge from http://127.0.0.1:8787
```

In production mode the Node bridge serves the static `dist/` folder, so a single process hosts both the studio and `/api/ai/*`.

### All npm scripts

| Script | What it does |
| --- | --- |
| `npm run launch` | One-click launcher: install/build if needed, start server, open browser |
| `npm run launch:rebuild` | Same, forcing a fresh production build |
| `npm run launch:mock` | Same, using the development mock AI provider (clearly labeled) |
| `npm run dev` | Dev studio (Vite 5173) + local AI bridge (8787) |
| `npm run dev:web` | Dev studio only |
| `npm run dev:server` | Local AI bridge only (`tsx watch server/index.ts`) |
| `npm run build` | Typecheck, Vite client build, compile server to `dist-server/` |
| `npm start` | Serve `dist/` + `/api` from the compiled bridge |
| `npm run typecheck` | TypeScript check for client and server |
| `npm test` | Vitest unit tests (66 tests) |
| `npm run test:e2e` | Playwright core studio tests (self-contained; starts/stops servers) |
| `npm run test:e2e:ai-mock` | AI + snapshots e2e against the mock provider (self-contained) |
| `npm run test:e2e:opencode-fake` | Manual OpenCode server SDK path against a protocol-compatible fake server |
| `npm run test:e2e:opencode-service` | Simple OpenCode app service path (`@opencode/client`) against a protocol-compatible fake desktop service |
| `npm run fake-opencode` | Runs the fake OpenCode protocol server manually on `127.0.0.1:4096` |
| `npm run fake-opencode-service` | Runs the fake OpenCode desktop service manually on `127.0.0.1:4097` (writes a registration file) |
| `npx tsx scripts/check-real-opencode.ts` | Manual live check against a running bridge + the real OpenCode app service (uses a little model usage) |

---

## 2. Screenshots

| | |
| --- | --- |
| **Chromatic Current** (default) | **Liquid Silk** |
| ![Chromatic Current](docs/screenshots/presets/chromaticCurrent.png) | ![Liquid Silk](docs/screenshots/presets/liquidSilk.png) |
| **Nebula Bloom** | **Aurora Veil** |
| ![Nebula Bloom](docs/screenshots/presets/nebulaBloom.png) | ![Aurora Veil](docs/screenshots/presets/auroraVeil.png) |
| **Tidal Interference** | **Kaleido Bloom** |
| ![Tidal Interference](docs/screenshots/presets/tidalInterference.png) | ![Kaleido Bloom](docs/screenshots/presets/kaleidoBloom.png) |
| **Topographic Reverie** | **Particle Constellation** |
| ![Topographic Reverie](docs/screenshots/presets/topographicReverie.png) | ![Particle Constellation](docs/screenshots/presets/particleConstellation.png) |
| **Organic Cells** | **Gargantua** |
| ![Organic Cells](docs/screenshots/presets/organicCells.png) | ![Gargantua](docs/screenshots/presets/gargantua.png) |
| **Voltaic Tempest** | **Prism Cathedral** |
| ![Voltaic Tempest](docs/screenshots/presets/voltaicTempest.png) | ![Prism Cathedral](docs/screenshots/presets/prismCathedral.png) |
| **Hyperspace** | **Infinite Bloom** |
| ![Hyperspace](docs/screenshots/presets/hyperspace.png) | ![Infinite Bloom](docs/screenshots/presets/infiniteBloom.png) |
| **Firework Finale** | **Sunforge** |
| ![Firework Finale](docs/screenshots/presets/fireworkFinale.png) | ![Sunforge](docs/screenshots/presets/sunforge.png) |
| **Neon Rain** | **Abyssal Drift** |
| ![Neon Rain](docs/screenshots/presets/neonRain.png) | ![Abyssal Drift](docs/screenshots/presets/abyssalDrift.png) |
| **Clockwork Cosmos** | **Aetherium** |
| ![Clockwork Cosmos](docs/screenshots/presets/clockworkCosmos.png) | ![Aetherium](docs/screenshots/presets/aetherium.png) |
| **Infinite Descent** | **Storm Chaser** |
| ![Infinite Descent](docs/screenshots/presets/infiniteDescent.png) | ![Storm Chaser](docs/screenshots/presets/stormChaser.png) |
| **Murmuration** | **Stellar Maelstrom** |
| ![Murmuration](docs/screenshots/presets/murmuration.png) | ![Stellar Maelstrom](docs/screenshots/presets/stellarMaelstrom.png) |
| **Snowfall** | **Variations** |
| ![Snowfall](docs/screenshots/presets/snowfall.png) | ![Variations dialog](docs/screenshots/variations.png) |
| **Music reactivity** | **Studio at 1280 × 720** |
| ![Music reactivity dialog](docs/screenshots/music-reactivity.png) | ![Studio 1280x720](docs/screenshots/studio-1280x720.png) |
| **Layers + particle overlay** | **Fullscreen preview** |
| ![Layers and particle overlay](docs/screenshots/layers-stack.png) | ![Fullscreen preview](docs/screenshots/fullscreen.png) |

More: [Fullscreen preview](docs/screenshots/fullscreen.png) · [OpenCode app connection](docs/screenshots/ai-opencode-app.png) · [Layers + particle overlay](docs/screenshots/layers-stack.png) · [1280 × 720 layout](docs/screenshots/studio-1280x720.png)

All screenshots are real renders captured from the running app in headless Chrome (hardware WebGL via ANGLE/D3D11, with software WebGL as fallback). Animations are live; the screenshots simply freeze a moment.

---

## 3. What you can do

### Artwork & rendering

- Real-time Three.js `WebGLRenderer` (WebGL 2) with custom GLSL shaders and an `EffectComposer` post chain (restrained `UnrealBloomPass` + custom final grade pass with filmic highlight rolloff, contrast, saturation, vignette, film grain and dithering).
- HDR half-float composition buffers, ping-pong layer compositing, additive particle rendering with offscreen-free trails, and display-referred colour handling that is identical between preview, thumbnails and PNG exports.
- **Quality** setting (`Low` / `Balanced` / `High`, top bar + Settings) that changes real GPU cost: preview render scale, DPR cap, bloom on/off, particle count, trail segments and vector-field integration steps.
- Canvas **pointer interaction** (toggle in Settings): move to bend light / pull particles / swell cells, click to emit a pulse ring. **Recentre & reset interaction** in Settings. Interaction is intentionally subtle and never chaotic.
- **Safe guides** (rule-of-thirds + centre) — never included in exports.
- **Automatic motion** (Composition panel, stored in the project recipe): **Breathing zoom** pushes the framing in, holds at the top, pulls back out and holds at the base; **Breath cycle** sets roughly how long one breath takes and is snapped to whole breaths per loop so the loop never jumps. **Colour cycle** slowly rotates every hue in the frame (turns per loop; 0 = fixed, 1 = one full trip around the colour wheel per loop). Both are deterministic functions of the loop phase, so they freeze when paused, appear in PNG stills at the playhead, play through in WebM loop recordings and mirror to the second-screen window. Defaults are 0 (off).
- **Music reactivity** — the top-bar **Music** button opens a dialog that makes the artwork react to music playing on the computer (system/tab audio, an audio input such as Stereo Mix, a local audio file, or a built-in demo loop), with a choice of reaction style (zoom pulse, shape + light, or light pulse). See [Music reactivity](#music-reactivity-audio-reactive-mode).
- **Fullscreen preview** (`F` or the top-bar button): hides all chrome, shows a minimal play/pause control that fades away when idle; `Esc` exits.
- **Second-screen output window** (monitor button in the top bar): opens a clean, chrome-free display window (`?output=1`) that mirrors the current artwork live over `BroadcastChannel` — edits, play/pause, speed, compare/draft previews and music reactivity included. When a second display is attached (and the browser's Window Management permission is granted) it is placed there automatically. Double-click or `F` toggles fullscreen, `Space` toggles playback in the studio, `Esc` closes; the small HUD fades when idle.

### Presets (25 across 4 visual systems and 11 categories)

| Preset | Category | System | What it is |
| --- | --- | --- | --- |
| **Chromatic Current** | Flow | Procedural field | Luminous ribbons following the streamlines of a domain-warped flow field (violet → cyan → white-hot cores) over deep indigo negative space. |
| **Liquid Silk** | Fluid | Procedural field | Shaded height-field folds lit like glossy liquid metal with two studio lights, cool shadow bounce, travelling sheen and specular highlights. Default warm palette; switch to *Glacier Silk* for a cool variant. |
| **Nebula Bloom** | Flow | Procedural field | Layered billowing clouds orbiting a compact luminous core, carved by dust lanes, with parallax star fields. |
| **Aurora Veil** | Flow | Procedural field | Vertical aurora curtains with a crisp glowing hem and drifting rays hanging over layered mountain silhouettes. |
| **Tidal Interference** | Patterns | Wave pattern | Symmetric wave sources interfering into thin glowing caustic filaments, a secondary moiré family and glassy interference cells. |
| **Kaleido Bloom** | Geometry | Wave pattern | Dihedral polar mandala: mirrored petal curves, beaded rings, radial spires, jewel core and palette cycling. |
| **Topographic Reverie** | Patterns | Wave pattern | Glowing contour lines, index contours, terraced elevation tinting and hillshade relief drifting over an imaginary terrain. |
| **Particle Constellation** | Particles | Particle system | GPU particle ribbons integrating a deterministic, time-periodic vector field (differential swirl + gradient-noise curl + pointer gravity + pulse push) with gradient-faded trails and head flares. |
| **Organic Cells** | Organic | Cellular organic | Deterministic cellular tissue shader: two scales of warped Voronoi membrane fields, pulsing nuclei and fine tissue networks. **Labeled accurately:** this is a cellular/Voronoi approximation, not a ping-pong PDE reaction–diffusion solver. |
| **Gargantua** | Cosmic | Procedural field | A supermassive black hole: a pitch-black event horizon ringed by a razor-thin photon ring, a Doppler-beamed accretion disk whose far side is lensed into a blazing arch over the shadow, lensed starlight dragged into Einstein arcs, and twin polar jets. |
| **Voltaic Tempest** | Light | Procedural field | A blinding plasma orb spitting jagged, forking electric tendrils across lightning-lit storm clouds, with a thrumming corona, crackling forks and drifting static sparks. |
| **Prism Cathedral** | Light | Procedural field | A shattered nave of dichroic glass: Voronoi shards that each disperse light into a travelling spectrum, framed by glowing seams, diamond glints, internal caustics and god rays around a central starburst. |
| **Hyperspace** | Cosmic | Procedural field | A plunging warp-gate tunnel: segmented rings/polygons and comet-like star streaks rush past spiralling plasma walls toward a blazing vanishing point. Hovering steers the tunnel. |
| **Infinite Bloom** | Fractal | Procedural field | A living 2D slice through a 4D quaternion Julia set. The slice plane tumbles through four dimensions over the loop, so the fractal folds and re-forms with glowing escape contours and orbit-trap lacework. |
| **Firework Finale** | Light | Procedural field | A night fireworks show over a rippling bay: rockets climb above a city skyline and burst into peonies, rings, drooping willows and crossettes with crackling trails, shimmering water reflections and a click-to-launch firework. |
| **Sunforge** | Cosmic | Procedural field | A living star seen up close: two scales of Voronoi convection granules and cool, drifting sunspots boil across the photosphere, braided magnetic prominence arches leap off the limb, and the corona throws wispy streamers and solar-wind sparks into deep space. |
| **Neon Rain** | Worlds | Procedural field | A rain-slick cyberpunk avenue in one-point perspective: lit towers, buzzing neon glyph signs, hover traffic and an eclipsed neon moon are mirrored in rippling puddles while rain streaks downward. **Forward motion** (Hovering / Cruising / Racing / Blitz) flies the camera down the periodic eight-block streetscape, looping seamlessly. |
| **Abyssal Drift** | Organic | Procedural field | A bioluminescent jellyfish shoal drifting through god rays, drifting murk and sparkling plankton: pulsing translucent bells with glowing scalloped rims and radial canals trail ruffled oral arms and fine swaying tentacles. |
| **Clockwork Cosmos** | Geometry | Procedural field | A brass orrery of skeletonised meshing gears with brushed-metal sheen, bevels, rivets, unique teal timing studs and jewel bearings. An engraved astrolabe ring with 72 ticks, twelve hour jewels and an ornate golden rule circles behind the train; clicks send a gilded shockwave. |
| **Aetherium** | Worlds | Procedural field | A genuine 3D ray-marched relic: a faceted crystal octahedron burns inside four precessing, rippling chrome rings orbited by glowing satellites. The camera dollies around it under a **fixed** ringed ice giant, while a liquid black mirror floor reflects the whole artifact through animated ripples. |
| **Infinite Descent** | Fractal | Procedural field | An endless, self-similar fall through a stained-glass Gothic cathedral in log-polar space. Every level repeats the same bays at 2.2× scale — pointed arches, leaded panes, rose medallions, apex oculi, fluted columns and transom rings — so the architecture rushes outward forever with no seam. Spiral twist, view roll, flow speed and glass-colour cycling are tunable. |
| **Storm Chaser** | Worlds | Procedural field | A banked chase-plane flight around a rotating supercell at dusk: a log-spiral mesocyclone churns overhead, a swaying condensation funnel descends a wet highway into a swirling debris cloud, forked lightning strikes on a seamless four-per-loop schedule **and on click**, and wind-driven rain streaks down across the banked horizon. |
| **Murmuration** | Particles | Procedural field | A twilight starling murmuration pouring across the sky like a living river: thousands of golden wings stream through a serpentine ribbon that bends, forks and sweeps past a low sun over a marsh. Three flock forms (Serpent river, Double tide, Rising wing), stream speed, flock density, serpentine bend, bird size, wing glints and twilight haze are tunable; the pointer parts the flock like wind and clicks blow it outward. |
| **Stellar Maelstrom** | Particles | 3D GPU particles | A true 3D GPU particle flythrough with two camera flights. **Flythrough 3D** (default) glides the camera along a closed 3D knot that laps a glowing vortex, banking and barrel-rolling through a river of comet particles, five spiral dust arms and a halo of deep stars, with camera-relative trails, head flares and a nebula backdrop that tracks the vortex core. **Simple swirl** keeps the calmer orbiting view of the braided tunnel. |
| **Snowfall** | Particles | 3D GPU snowfall | A true 3D GPU snowstorm drifting over a polar night: thousands of world-space flakes fall and stream toward the camera, curling in wind gusts and tumbling into six-armed crystals, soft mid-distance dots and a few soft out-of-focus near puffs. Behind them an aurora sweeps over a haloed moon, snowy mountain ridges, a hazy far forest belt and misty mid-distance spruce groves rooted in a moonlit snowbank, with tiny warm cabin lights; pointer steers the drift and click puffs the snow outward. |

**Showcase presets in more detail**

- **Gargantua** — tunable horizon size, disk tilt, rotation (still / orbiting / whirling), plasma turbulence, Doppler beaming, gravitational lensing, photon ring, polar jets and lensed starfield. The pointer acts as a small wandering light; clicking sends a pulse ring. With music: bass swells the horizon and disk, mids churn the turbulence, highs make the lensed stars sparkle, and beats flash the photon ring and send a light-echo shockwave rippling outward.
- **Voltaic Tempest** — tunable arc count, tendril reach, electric turbulence, fork crackle, core size, glow and storm-cloud visibility. Tendrils bend toward the pointer like an electrode and click pulses crackle outward. With music: beats surge the arcs, core and forks and fire a shockwave ring; bass swells arcs and clouds; mids sway the tendrils.
- **Prism Cathedral** — tunable shard scale, colour flow (still / flowing / surging palette cycles), seam glow, god rays, starburst and sparkle. The pointer becomes a second light in the glass. With music: beats flash the seams, central starburst and a shock ring through the shards; highs drive glints and caustics.
- **Hyperspace** — tunable warp speed (four steps that change how many gates rush past per loop), gate density, gate geometry (rings, squares, hexagons, octagons), tunnel twist, energy walls, gate glow, star streaks and core blaze. The vanishing point leans toward the pointer and clicks emit a pulse ring. With music: beats flash the gates/core and launch a shock ring down the tunnel; bass swells core and walls; highs sharpen star streaks.
- **Infinite Bloom** — tunable zoom, 4D tumble rate, colour flow, filigree detail and contour bands, with the quaternion constant gently jittered by the layer seed so different seeds explore neighbouring fractals. With music: bass wobbles the 4D slice plane, beats flare the escape glow and send a shock ring; highs brighten the trap lace.
- **Firework Finale** — tunable shells per loop (3–7), burst size, gravity droop, spark trail length, crackle & glitter, rocket brightness, city skyline and water reflection. Burst type (peony/chrysanthemum, ring, willow, crossette), colours, timing and placement all come from the seed; rockets climb from the horizon trailing flickering beads of sparks before detonating. Hovering leaves a small sparkler ember; **clicking the canvas launches a firework right at the pointer**, complete with its own reflection. With music: beats flare every burst and the sky's ambient pulse, bass swells shells and spark brightness, highs speed up crackle and rocket twinkle, and the water reflections flash with them.
- **Sunforge** — tunable star size, convection detail, sunspot coverage, magnetic activity, prominence-arch count (2–6), corona streamers, lens flare and rotation (still / turning / rapid). Two animated Voronoi cell scales are domain-warped to boil across a limb-darkened sphere; sunspot groups carry dark umbrae and lane-textured penumbrae, and each prominence is a wobbly flux rope with a second braided filament that sways and breathes. The pointer adds a hot active region; clicking sends a coronal shockwave and boosts every arch. With music: beats fire the surface, arches and corona and pulse the shock rings; bass swells the star and arch growth; mids churn convection; highs brighten faculae, spicules, flare spikes and solar-wind grains.
- **Neon Rain** — tunable forward motion (Hovering / Cruising / Racing / Blitz), street wetness, rainfall, neon intensity, hover-traffic count (0–4) and street haze. The city is an analytic one-point perspective of two wall planes with towers that step back into crowns, per-building window grids, shopfronts, awnings, vertical glyph signs and neon tubes; wet streets reflect the sky, walls, signs and vehicles through wobbling puddles. All façades, puddles, dashes, ripples and glints are periodic over the 20-unit city circuit, so forward travel advances whole circuits per loop with no seam. Rain streaks accelerate **downward** (toward the ground), not upward. Hovering lifts the wet reflections; clicking ripples the road and flashes the signs, and beats pump the neon. With music: beats flare signs and reflections, highs brighten rain and traffic, mids add shimmer.
- **Abyssal Drift** — tunable jellyfish count (2–6), bell size, pulse rhythm (1–3 pulses per loop), tentacle length, current sway, bioluminescence, god rays and plankton. Each jellyfish is an analytic translucent dome that contracts on its own heartbeat: apex glow, radial canals, concentric ribs, a scalloped skirt, glints and a bright rim sit above ruffled ribbon oral arms and fine haloed tentacles that sway with the current. Plankton sparkles with marine-snow and foreground bokeh; clicking sends a pressure wave that nudges every jellyfish outward and lights its rim. With music: beats and bass swell the bells, mids drive the god rays, highs make plankton and rims shimmer.
- **Clockwork Cosmos** — tunable mechanism scale, spin speed (Seized / Steady 1× / Whirling 2× default / Frenzy 3×), brass polish, relief & shadow, astrolabe engraving, gilded glow and gold dust. **All nine gears turn:** a 24-tooth sun gear drives four 16-tooth satellites in reverse at 1.5×; each side carries a 12-tooth gear turning with the sun gear and a 6-tooth pinion in reverse at 2×. Tooth phases are solved analytically along each centre line (`cwMeshRot`) so peaks meet gaps and the train stays in mesh throughout the loop. Every gear has an anisotropic brushed sheen, bevels, rivets, a jewel bearing and a unique off-centre teal timing stud so rotation always reads clearly. The engraved astrolabe dial (ticks, hour jewels and arcs) is fixed in place so the large background ring no longer spins; only the ornate golden rule sweeps once around the dial per loop while the mechanism is running. Clicking fires a gilded shockwave and flashes every jewel; beats wake the bevels and gold dust. With music: beats and bass lift the brass, highs sparkle the dust and jewels.
- **Aetherium** — tunable artifact scale, camera orbit (Still / Orbiting / Sweeping), ring precession (Still / Turning / Whirling), crystal-core size, ring luminance, chrome polish, floor mirror and deep-space sky richness. Every pixel ray-marches a real 3D signed-distance field (four torus rings with travelling radial ripples, an elongated octahedral crystal core and four orbiting satellites), shade-maps it with fresnel chrome, warm and cool studio-light lobes, fine speculars, ambient occlusion and a crystal core glow, then traces one reflection ray off a rippling mirror floor (analytic floor intersection, no post trick). The ringed ice giant is fixed on the world sky dome, so it stays put in the scene and drifts across frame only because the camera orbits. Clicking pulses the mirror, flares the crystal and lights the floor; beats launch a screen shock ring. With music: bass and beats swell the crystal, highs sharpen ring edge light and satellites.
- **Infinite Descent** — tunable descent speed (Drift / Glide / Plunge / Abyss = 1–4 whole cathedral levels per loop), cathedral bays (5–14), spiral twist (counter-twist through triple twist), view roll (counter roll / steady / slow roll / barrel roll), glass colour flow (Fixed / Flowing / Prismatic), stained-glass glow, singularity blaze and light motes. The geometry is genuinely log-polar: radius is measured in levels of 2.2× and wrapped, bay angle carries a whole number of bays of twist per level, and tile ids repeat every descent-speed levels — so zooming, rolling, twisting and flowing glass all wrap with zero seam. Each bay is built analytically from an arc-pointed Gothic arch, diamond-quarry leaded panes, a rose medallion with rotating petals, an apex oculus, fluted columns, capitals, plinths, archivolts and double transom rings; the core fades into a swirling white-gold blaze with anamorphic flare and ghost reflections. Light motes streak outward in log-polar cells. Pointer offset steers the vanishing point, clicks pulse the core and nudge the view; bass, mids, highs and beats push the zoom, glass, motes and shock ring. With music: beats flare the core and glass and send a ring racing outward; bass surges the fall; highs sparkle the tracery and motes.
- **Storm Chaser** — tunable chase motion (Hover / Circling / Turbulent), cloud deck, storm turbulence, funnel size, lightning power, sunset glow and rainfall. The camera bank and pan roll the whole world, including a distant layered horizon, a two-lane wet highway with centre dashes streaming toward the viewer (three whole cycles per loop) into the storm, and a swaying condensation funnel textured with rotating helical cloud bands and wedged into a swirling debris skirt. Four scheduled forked cloud-to-ground lightning strikes per loop (fade-enveloped so the loop is seamless) plus a click-triggered strike at the pointer light the cloud bodies, funnel, road and fields; branches peel off each main channel analytically. The sky combines a log-spiral mesocyclone built from warped fbm + ridged noise, a lowering wall cloud, sunset-lit cloud rims, ragged scud, stars hidden by the storm, and slanted rain sheets that fall downward. Clicking drops a lightning bolt and flashes the scene; hovering adds a warm pointer glow. With music: beats flash the storm and launch a pressure ring, bass breathes the funnel and camera, mids drive banking, highs brighten rain and lightning.
- **Murmuration** — tunable wing stream (Gliding / Sweeping / Rushing = 1–3 full river lengths across the sky per loop), flock form (Serpent river / Double tide / Rising wing), flock density, serpentine bend, bird size, sunset glow, wing glints and twilight haze. The flock is a horizontally periodic stream (period 3.4 world units): every bird lives in a cell of a streaming coordinate and is advected a whole number of periods per loop, so the river crosses the frame forever without a seam. Ribbon membership comes from a periodic serpentine centreline and width (with a forked lobe in Serpent river or a braided second stream in Double tide); membership softens over each cell's hash so wings join and leave the river gracefully. Each layer samples a 3×3 neighbourhood around the pixel, with one bird placed at a random point, random size, tilt and wing beat inside every cell — enough to let large tilted birds cross cell borders and to break any lattice pattern. Birds bank along the local ribbon tangent, so the whole flock leans into every bend. Three layers draw far motes, mid comet-streaks and near flapping gull-wing silhouettes over a twilight marsh of low sun, ember afterglow, streamed clouds, layered hills, shimmering water and reeds. Pointer input bends the stream around the cursor like wind through a flock, clicks blow it outward in a pressure wave, bass and beats breathe the ribbon wider and narrower, mids densify the mist and highs ignite wing glints. With music: beats blow the flock outward and send a ring across it, bass opens the ribbon, highs sparkle the wings.
- **Stellar Maelstrom** — the first dedicated **3D GPU particle** preset and the only `particleField` layer with its own vertex/fragment/haze shader pair (`src/effects/glsl/stellarMaelstrom.ts`). The **Camera flight** setting chooses between two real 3D camera rigs:
  - **Flythrough 3D (default)** — the camera physically flies along a closed 3D knot that laps the vortex axis **Warp speed** times per loop (Drift / Rush / Surge / Overdrive = 1–4 whole laps), breathing in and out, weaving up and down, leaning toward the vortex core and banking into every turn, while **Camera roll** adds whole barrel rolls (Counter roll 2× / Counter roll / Held / Barrel roll / Double barrel roll). Three analytic particle populations share one world space: **river comets** riding and orbiting the flight tube (they slide along the knot 1–3 times past the camera per loop at tube radii down to 0.16, producing close flybys), **five logarithmic spiral dust arms** orbiting the central vortex, and **deep-space star dust** in a wide halo. Every particle is transformed through the moving camera basis into view space (wide 1.18 focal perspective) before projection; trail slices evaluate each particle and the camera at earlier phases, so trails are genuinely camera-relative and stretch into long comet streaks during fast passes, while heads are billboarded flares with depth fog at both ends. The nebula backdrop shader mirrors the flight rig (path, tangent look, roll, pointer steering and pulse roll) and projects the real vortex origin to screen, so the spiralling fbm nebula, bright core, anamorphic streak and panning star dust track the core and roll with the flight. The pointer steers look yaw/pitch and roll; clicking pushes the swarm outward, flashes the core and sends a pressure ring; with music bass and beats swell the tube/arm radii and flares, highs flicker the stars, mids add shimmer and beats brighten the nebula.
  - **Simple swirl** — the calmer orbiting view kept from the first version: the camera holds station near the vortex (small orbital dolly, weaving yaw/pitch and whole-turn barrel rolls) while five braided dust arms and outer stars stream toward it through a snaking depth tunnel; the hazy nebula stays centred behind the swirl with the same pointer, click and music response.
  - Shared controls: **Vortex twist** (arm winding), **Swarm width**, **Comet trails**, **Particle size**, **Particle density** and **Nebula glow**, with the **Comet Aurora** palette (space ink → royal violet → electric violet → electric cyan → warm starlight gold). Every animated term is analytic and time-periodic (integer laps, integer orbits, integer rolls, fract-wrapped phase), so scrubbing, snapshots, thumbnails and exports are deterministic and the 14-second loop closes without a seam in either mode. Unlike the procedural-field shaders, it runs at 2.1× the base particle budget in instanced particle geometry (billboarded heads + trail segments) with additive HDR blending.
- **Snowfall** — the second dedicated **3D GPU particle** preset (`src/effects/glsl/snowfall.ts`), rendered as head sprites only (no trail geometry) at **9× the base particle budget**: about 3,800 snowflakes at the default balanced quality and 0.9 density, and over 5,000 on High. Tunable **Wind** (Calm / Breeze / Gusts / Blizzard = 1–4 whole falls and toward-camera streams per loop, plus stronger gusts), **Camera glide** (0 holds a fixed frame; up to 1.5 drifts and sways the camera through the snow), **Wind swirl** (lateral gust curl, flake flutter and aurora sway), **Flake size**, **Snow density**, **Snow glints** (twinkle, sparkle and four-point glints) and **Aurora haze**, with the **Polar Dusk** palette (night ink → polar navy → glacier teal → ice cyan → warm snow cream). Every flake lives in a wide world-space volume around the gliding camera: whole integer falls per loop wrap top to bottom, whole integer streams carry it toward the lens (biased to the foreground with soft edge and far curtains so wrapping flakes never pop), layered periodic gust waves curl the whole snowfield sideways and up/down, and individual flakes flutter on their own spiral. Flakes are perspective-scaled and shaded by their on-screen size: tiny far flakes are soft dots, mid-size flakes resolve into rotating six-armed crystals (spokes, curved side twigs, bright core, inner ring) with occasional four-point glints, and the few flakes that drift very close to the lens dissolve into soft, rimless out-of-focus puffs (capped at 64 px so no hard-edged orbs ever dominate the frame). The fullscreen backdrop mirrors the camera rig (position, yaw, pitch, roll and pointer/pulse offsets) and paints a polar night: layered fbm aurora curtains that sway and respond to mid/beat, a cratered moon with a breathing halo, thin drifting cloud bands, two parallax layers of moonlit snow ridges with rim light, and a glowing valley. Below the ridge sits a layered procedural forest: a hazy far belt of tiny spires fading into the mist, and mid-distance spruce groves built one tree at a time by an analytic `conifer()` silhouette (tapered spire, sawtooth bough tiers, slight lean and sway, soft antialiased edges and snow-laden branch rims on the moonlit side). Grove clustering leaves natural open gaps that reveal the far belt and valley, a continuous rolling forest floor roots the trees, and a wind-sculpted foreground snowbank with a moonlit crest frames the bottom; a handful of tiny warm amber cabin lights twinkle along the tree line. The pointer steers the camera and adds a frost glow; clicking puffs the snow outward and sends an icy pressure ring; bass/beats/highs swell flakes, flicker glints, pulse the aurora and moon and twinkle the cabin lights. Every animated term is analytic and time-periodic (integer falls, streams, camera frequencies and tumble turns; fract-wrapped volume flow), so scrubbing, snapshots and exports are deterministic and the 14-second loop closes without a seam.

The fourteen showcase presets introduced the **Cosmic**, **Light**, **Fractal** and **Worlds** categories (eleven categories in total) and thirteen curated palettes: **Gargantua** (deep space → plum → burgundy → molten orange → cream), **Spectral Glass** (navy → teal → electric blue → violet → cream), **Prism Noir** (ink → violet → magenta → amber → ivory), **Quasar Jade** (abyss → deep teal → jade → gold → ivory), **Festival** (night navy → deep blue → magenta → orange → cream), **Solar Forge** (charred umber → blood orange → gold → cream), **Neon Monsoon** (midnight ink → deep violet → hot pink → electric cyan → cream), **Abyssal Bloom** (abyss → cobalt → turquoise → orchid pink), **Orrery Brass** (ink teal → patinated teal → bronze → gold → ivory), **Aetherium** (space black → navy → cobalt-silver → ice cyan → warm ivory), **Violet Singularity** (space black → indigo → azure blue → neon orchid → champagne cream), **Tempest Dusk** (storm ink → slate teal → steel → sunset amber → lightning cream) and **Starlight Amber** (night ink → indigo → electric blue → golden amber → warm starlight); **Stellar Maelstrom** adds a fourteenth, **Comet Aurora** (space ink → royal violet → electric violet → electric cyan → warm starlight gold), and **Snowfall** adds a fifteenth, **Polar Dusk** (night ink → polar navy → glacier teal → ice cyan → warm snow cream), bringing the library to **27 curated palettes**. They are ordinary layers: randomize, variations, locks, layering with blend modes, snapshots, undo/redo, AI recipes, PNG/WebM export and music reactivity all apply. The heavier showcase shaders (Gargantua's two disk noise fields, Infinite Bloom's 42 quaternion iterations, Voltaic Tempest's per-filament loop, Firework Finale evaluating its show twice, Sunforge's two Voronoi cell scales plus six prominence loops, Neon Rain evaluating wall shading twice for puddles, Clockwork Cosmos' nine gears with layered shading, Aetherium's 72-step ray march for object and reflection rays, Infinite Descent's stained-glass bay evaluation, Storm Chaser's warped/ridged mesocyclone + funnel fbm + four lightning schedules, and Murmuration's three streaming bird layers sampled over 3×3 cell neighbourhoods + cloud fbm) cost more GPU time than the original presets — use the **Low** quality tier or smaller windows on weak GPUs. Stellar Maelstrom runs 2.1× the base particle budget (about 790 particles at the default balanced quality and 0.9 density, each drawn as a billboarded head plus nine trail slices), Snowfall draws about 3,800 head-only sprites (no trail geometry) at the same default settings, and both measured ~100 rAF callbacks/s while playing on the RTX 3060.

Every preset has its own parameter schema, seed, duration, default curated palette and thumbnail rendered with the real engine.

### Editing

- **Generic schema-driven inspector** — every layer control is generated from typed descriptors (`number`, `boolean`, `color`, `select`, `palette`, `seed`). No per-preset form code.
  - Sliders with live numeric readouts, direct numeric entry (Enter/blur to commit, ↑/↓ to step, Esc to cancel).
  - Curated **palette selector** + 2–5 stop **colour ramp editor** (add/remove stops, native colour pickers, gradient preview).
  - **Per-parameter reset** + **Reset layer** + **Reset composition** + **Reset all**.
  - **Per-parameter lock** (padlock) for variation generation, including a seed lock.
- **Composition controls** clearly separated from selected-layer controls: intensity, contrast, saturation, bloom, bloom threshold, bloom radius, vignette, film grain, zoom, breathing zoom, breath cycle, colour cycle, global warp and backdrop colour. Zoom (base, breathing and the music zoom pulse) is shared by the backdrop, field layers and particle layers alike.
- **Composition stack (Layers tab)**:
  - Add layers from a grouped menu covering all approved presets (new layers default to Screen at 85% so they composite nicely).
  - Enable/disable, move up/down (reorder), duplicate, remove (last remaining layer is protected), double-click to rename.
  - Per-layer opacity and blend modes: **Normal, Add, Screen, Multiply** (all four are meaningful for every layer combination via the compositor).
  - Up to 8 layers per composition.
- **Undo/redo** for recipe edits (slider drags coalesce into one step), with `Ctrl/⌘+Z`, `Ctrl/⌘+Shift+Z` and `Ctrl+Y`.

### Discovery: Randomize, Variations, locks, Snapshots, Compare, Revert

- **Randomize** (`R` or transport): constrained, aesthetically biased variation of all unlocked controls and seeds. Numeric values move within curated "variant" sub-ranges, options/palettes are selected from curated sets, and locked values are never touched.
- **Variations** (`V` or transport): four named, deterministic directions rendered as thumbnails — *Subtle drift*, *Colour shift*, *Bold remix*, *Fresh seed*. Locks are respected. **Re-roll** generates a fresh set; **Apply** commits one with undo.
- **Snapshots**: capture the full recipe, seed, palette and playhead time into the project (named or auto-named), with an async thumbnail. Rename, delete, **Restore** (with undo).
- **Compare**: A/B preview any snapshot on the canvas without touching the project. The compare bar lets you *Apply this version* (with undo) or *Exit compare*. `Esc` exits compare.
- **Revert**: the top-bar **Revert** button returns to the last saved/committed checkpoint. The checkpoint is set when a project is opened/created and whenever you press **Save** (`Ctrl/⌘+S` or the save-status pill). Autosave persists working changes continuously without moving the checkpoint.

### Transport

- Play/pause (`Space`).
- Playback speed: `0.25×`, `0.5×`, `1×`, `2×`, `4×`.
- Presets are loop animations, so there is no scrubber, clock, restart, loop toggle or duration picker. Each preset keeps its own built-in loop length (used by WebM recording and snapshot metadata).
- All shader motion is periodic over the loop (using circular time offsets and integer cycles) so animated presets loop cleanly. PNG export freezes the current playhead frame exactly.
- **Keyframes are intentionally not implemented in v1**; transport is intentionally minimal.

### Projects & persistence

- **IndexedDB** (via Dexie) stores full project documents (recipe, layers, typed params, seeds, timeline settings, snapshots with thumbnails). localStorage is used only for tiny UI preferences (quality, guides, interaction toggle, favourites).
- A curated starter project is created on first launch and opens directly into the finished studio.
- **Autosave** (debounced ~650 ms) with a visible status pill (`Saving…` / `Saved HH:MM` / errors surfaced).
- New project, rename (inline project title), duplicate, open recent, delete with confirmation dialog. Deleting everything regenerates a starter project.
- **Backup JSON** (portable `*.lumadisplay.json` project file — not an image; artwork export lives in the top-bar **Export** dialog) and **Import backup** with validation and migration. Invalid files produce a clear inline error + toast and never crash or overwrite anything.
- **Renamed from LumaForge to lumadisplay:** exported files now use the `lumadisplay.project` wrapper and `*.lumadisplay.json` extension; older `*.lumaforge.json` files still import. The underlying IndexedDB database and localStorage preference keys keep their legacy identifiers so existing local projects, snapshots and UI preferences carry over untouched.
- Schema validation rejects unknown presets, unknown parameter names, mismatched effect types, unsupported blend modes/blend values, bad palettes; clamps numeric ranges; migrates legacy v0 documents (missing schemaVersion/render/canvas/snapshots); skips corrupt snapshots instead of discarding a project.

### Export

- **PNG stills** rendered at exact target dimensions through the same full-quality pipeline, completely clean (no interface, guides, handles or overlays).
  - Aspect: **Current framing**, **16:9**, **1:1**, **9:16**.
  - Resolution: **1×** (long side 1440 px) or **2×** (long side 2880 px). 2× is automatically disabled with an explanation if it would exceed the safe 4096 px WebGL render-target limit.
  - Uses the current playhead time; shows busy state, errors and a success result.
- **WebM loop recording** *(experimental)*: records one full loop in real time at 1280 px long side via `MediaRecorder` + a dedicated offscreen renderer, with progress, cancel and download. Video-only (no audio), captured in real time at whatever frame rate the machine sustains. If the browser lacks canvas `MediaRecorder` support, the UI explains it and PNG export keeps working. Transparent export is not offered or claimed.


### Music reactivity (audio-reactive mode)

Play music on your computer and the artwork moves with it. Click **Music** in the top bar (music-note button) to open the Music reactivity dialog.

**Sources** (all analysed locally with the Web Audio API — nothing is recorded, stored or uploaded)

- **Computer audio (system / tab sound)** — uses the browser's screen-share picker with audio. Keep the browser's **Share system audio** (or **Share tab audio**) switch ON. The video track is kept alive but disabled (no frames are processed or shown) so the browser's capture session — and with it the shared audio — is not torn down while you use other windows. Choosing **Entire screen** keeps capturing even if other windows open or close; sharing a single window or tab ends when that surface closes (the dialog warns about this and offers a one-click **Reconnect**). Chrome/Edge on Windows can capture system audio (*Entire screen* + *Share system audio*) or a single tab playing music. Chrome on macOS cannot share system audio this way — use a loopback input or an audio file instead.
- **Audio input** — pick any input device: **Stereo Mix** (enable it in Windows sound settings to loop the PC's output back in), a virtual loopback device (BlackHole / Loopback / VB-Cable), or a microphone.
- **Audio file** — choose an MP3, WAV, OGG, M4A or FLAC file; it plays in-app with Play/Pause, restart and loop controls while driving the artwork.
- **Built-in demo loop** — a synthesized 112 BPM groove (kick, snare, hats, bass, pad, sparkle arpeggio) generated in the browser so you can preview the reactivity instantly without sharing anything.

**What reacts**

- Master **Music reactive mode** switch, **Reactivity intensity** (0.2×–2×) and a **Reaction style** picker live in the dialog. While a source is connected and reactivity is on, the artwork keeps reacting even if the transport is paused. The top-bar button shows a pulsing live dot while active.
- Real-time analysis: five bands (bass 20–140 Hz, low 140–400 Hz, mid 400 Hz–2 kHz, high 2–8 kHz, air 8–16 kHz) with adaptive automatic gain, an overall loudness envelope, spectral flux and bass-onset beat detection. The dialog shows live meters for all of it, plus a beat indicator.
- **Reaction styles** (stored in browser preferences and mirrored to the second-screen window):
  - **Zoom pulse** (default) — beats punch the whole frame in through a shared framing zoom (beat + bass + loudness terms, capped for stability), while each preset's own shape reaction runs at 30 % so particles and layered scenes stay clean instead of wobbling apart. Works identically for field layers, **Particle Constellation**, **Stellar Maelstrom**, **Snowfall** and their haze backdrops.
  - **Shape + light** — the classic look: full per-preset geometry, ripple, sparkle and flash reactions plus the bloom/exposure response. Strongest on fields, busiest on particles.
  - **Light pulse** — framing and geometry stay still; only bloom, exposure and saturation swell with the music (15 % layer response for a little twinkle).
- Style-independent polish: bloom strength swells on beats, bass and loudness (capped so it never washes out), exposure lifts with loudness/bass and the highs add a touch of saturation.
- Per-preset shape reactions (full strength in Shape + light, gently present in Zoom pulse): **Chromatic Current** pushes its streamlines and flashes hot cores/ripples; **Liquid Silk** ripples its height field and sparkles its gloss; **Nebula Bloom** swells its core and sends shockwaves through clouds/stars; **Aurora Veil** bends and brightens curtains with beat lighting on the hem; **Tidal Interference** frequency-modulates its waves and emits beat rings; **Kaleido Bloom** breathes its petals, flashes its jewel and sparkles beads; **Topographic Reverie** ripples contours and beat-lights peaks; **Organic Cells** pulse membranes/nuclei with tissue excitation waves; **Particle Constellation** pushes its orbits outward on bass, adds turbulence on highs, sizes heads with beats and brightens trails; **Stellar Maelstrom** and **Snowfall** pulse their 3D flow, glints and beat rings.
- **PNG export** freezes the current audio state (and the active reaction style) into the still when music reactivity is live (set at export time); thumbnails, variations and snapshots stay deterministic with no audio. **WebM loop recording** does not capture audio reactivity.

**Browser / OS notes:** system-audio capture depends on the browser picker and OS (Chrome/Edge on Windows is the most capable; tab audio works broadly). The Audio input and Audio file sources work wherever Web Audio does. Microphones pick up room sound — use a lower intensity. Clicking **Stop audio** (or the browser's "Stop sharing" control) ends capture immediately.

**Connection resilience:** the analysis loop runs on a timer instead of `requestAnimationFrame`, so it keeps running when another window has focus or the studio is not painting (and the second-screen output keeps receiving audio frames); the `AudioContext` auto-resumes after OS audio-device changes, sleep or other suspensions; a lost **Audio input** track (USB unplug, driver restart, default-device change) is rebuilt automatically with backoff, falling back to the system default device if the original stays unavailable; and if **Computer audio** capture ends, the dialog shows a one-click **Reconnect** button (with a hint when a single window or tab was shared) instead of silently dropping to "no source".

**Verification:** the audio DSP, built-in demo generator, Web Audio engine, dialog UI, all twenty-five presets with live audio (including the fourteen showcase shaders and Stellar Maelstrom's and Snowfall's dedicated 3D particle shaders), paused-canvas reactivity, reactivity toggle, Stop, and WAV file decode/play/pause were verified in headless Chrome (`scripts/check-audio.mjs` plus the music reactivity test in `e2e/studio.spec.ts`). Actual OS-level system-audio sharing through the browser's screen-share picker cannot be automated headlessly, so that picker flow uses standard browser APIs but is not covered by automated tests. Connection resilience (timer-driven analysis, automatic `AudioContext` resume after suspension, and automatic audio-input rebuild after the live track is ended) was verified in headless Chrome with a fake audio device.

---

## 4. AI creative assistant (OpenCode)

The AI panel is an optional collaborator. Everything else works without it; when disconnected it explains exactly how to connect.

### Two connection paths (simple path first)

**1. OpenCode app local service (recommended, zero configuration) — `@opencode/client`**

This is the same simple approach used by small local OpenCode apps such as Storymaker:

- The bridge uses `Service.discover()` from `@opencode/client/service`, which reads the OpenCode service registration file (`~/.local/state/opencode/service.json`, or `$XDG_STATE_HOME/opencode/service.json`) and verifies the running service through `GET /api/info`.
- Models are listed with `client.model.list({ types: ['chat'] })`; the default comes from `client.model.default()`. The picker groups them by provider just like the OpenCode app: **OpenCode Go (subscription)** vs **OpenCode API (credits / free — not Go)**, with tags such as `free`, `beta`, `API credits`. Disabled and deprecated models are hidden. If the selected model exposes effort/reasoning variants, an **Effort / variant** picker appears.
- Generations are single stateless calls: `client.experimental.generate.text({ prompt, model: { providerID, id, variant? } })`. No sessions are created, no tools are used, no chat history is touched, and your existing OpenCode login/subscription is reused.
- **How to use:** open the **OpenCode app** on this computer and sign in, then open the **AI** tab in lumadisplay and press **Test connection** (or use the refresh icon). That is all — no URL, no password, no `opencode serve` needed.
- When connected this way the panel says **OpenCode connected** with the app version and default model, shows a green note that no URL/password is needed, and lists models grouped by provider. Billing / free-limit / training-opt-in errors from OpenCode are translated into plain guidance.

**2. Manual local server (fallback) — `opencode serve` + `@opencode-ai/sdk`**

If you prefer a headless server or the desktop app is not installed:

1. In a terminal start a server: `opencode serve` (default `http://127.0.0.1:4096`). If it requires authentication, start it with `OPENCODE_SERVER_PASSWORD=...` and enter the same password under **Connection & model → Manual server**.
2. Start lumadisplay (`npm run dev` / `npm start`).
3. The bridge probes `OPENCODE_SERVER_URL`, the configured URL, then the default `http://127.0.0.1:4096`, verifying each candidate through the SDK (`GET /config`). A `needs-password` state is shown when a server answers 401. This path opens a sandboxed session, calls `session.prompt()` with tool overrides, retries once on invalid JSON, and deletes the session afterwards.

**Selection order:** an explicitly configured server URL (`OPENCODE_SERVER_URL` or the Manual server URL in the AI panel) is tried first, then the OpenCode app's local service, then the default local-server probe. With no explicit URL, the bridge always prefers the zero-config OpenCode app service.

```
Browser (React) --/api/ai/*--> Local Node bridge (127.0.0.1:8787)
                                   |-- @opencode/client --> OpenCode app local service (auto-discovered)
                                   '-- @opencode-ai/sdk  --> manual `opencode serve` (optional URL/password)
```

**Bridge environment variables**

| Variable | Meaning |
| --- | --- |
| `LUMADISPLAY_OPENCODE_SERVICE_FILE` | Alternate OpenCode service registration file (defaults to the standard `service.json` path). Used by tests / portable installs. |
| `LUMADISPLAY_DISABLE_LOCAL_SERVICE=1` | Skip OpenCode-app service discovery (useful when testing only a manual server). |
| `OPENCODE_SERVER_URL` | Explicit manual server URL (skips probing the default). Still verified through the SDK before use. |
| `OPENCODE_SERVER_PASSWORD` | Password for a password-protected `opencode serve` (HTTP Basic auth `opencode:<password>`). |
| `OPENCODE_TIMEOUT_MS` | Per-request timeout (default `75000`). |
| `BRIDGE_PORT` | Bridge port (default `8787`, always bound to `127.0.0.1`). |
| `LUMADISPLAY_AI_MODE=mock` | Enables the clearly-labeled development mock provider (simulated responses, no model). |
| `LUMADISPLAY_AI_MODE=opencode` | Default. |

**API usage:** the simple path uses `Service.discover()`, `Service.headers()`, `OpenCode.make()`, `client.server.info()`, `client.model.list()`, `client.model.default()` and `client.experimental.generate.text()` from `@opencode/client`. The manual fallback uses `@opencode-ai/sdk`: `config.get()`, `config.providers()`, `session.create()`, `session.prompt()`, `session.abort()`, `session.delete()`. Every request has a timeout and can be cancelled from the UI.

### What the assistant does

- **Create** — prompt → typed recipe; previewed on the canvas as a draft before anything changes.
- **Modify** — edits only the selected layer via a validated patch; other layers are never rewritten. Locked parameters are preserved (stripped server-side and re-asserted client-side). Same-family preset swaps are allowed; changing effect family is rejected.
- **Variations** — four complete alternative recipes, previewed as a 2×2 selectable thumbnail grid.
- **Explain** — plain-text explanation of the layers, glow and motion in the current composition.
- **Directions** — three concrete creative directions.

**Draft workflow:** every AI recipe change appears as a **draft preview** (cyan bar over the canvas + draft card in the AI panel) with **Apply / Discard / Try again**. Applying pushes undo history. Applying never happens automatically.

### Validation & safety

- The browser sends an **approved catalog** (presets, parameter descriptors with min/max/steps/options, curated palettes, blend modes, max layers) with each request. Approved effect families are the only things the model may choose.
- The bridge validates the model's JSON structurally against that catalog (unknown presets/types/parameters/blend modes/palettes are rejected, numeric values clamped, locked params stripped, variation count must be 4). Invalid replies trigger one automatic repair turn (on the stateless service path the repair request repeats the original prompt plus the rejected reply); still-invalid replies return a clear error with **Try again**.
- The browser re-validates and canonicalizes everything with the same schema used for project imports (`sanitizeRecipe`) and builds recipes through `src/features/ai/recipeBuilder.ts` before previewing.
- **No AI output is ever executed as code/GLSL.** Models only select presets and parameter values.
- Prompts and relevant recipe context (layer settings — no files or personal data) are sent only when you press Generate, either to your OpenCode app's local service or the configured manual server/provider. A privacy note is shown in the panel.
- Passwords (manual server path only) are held in bridge memory, never returned to the browser (the UI only receives `hasPassword`), never logged, and never written into projects. The bridge binds to `127.0.0.1` and only echoes CORS headers for localhost origins.

### Manifest of the AI files

- `server/opencode/localservice.ts` — simple `@opencode/client` integration: service discovery, model mapping/tagging, friendly error translation
- `server/opencode/provider.ts` — backend selection (app service → manual server → mock), prompts, validation/repair, cancel/timeouts
- `server/opencode/service-discovery.ts`, `server/opencode/prompts.ts`, `server/opencode/mock.ts` — manual-server discovery/auth, prompts, development mock provider
- `server/opencode/routes.ts`, `server/index.ts` — Express bridge (`/api/health`, `/api/ai/status|test|config|models|recipe|explain|cancel`)
- `server/schemas.ts` — server-side structural validation of model output
- `src/features/ai/*` — typed client API, AI store, catalog builder, recipe builders/diffing
- `src/components/inspector/AIPanel.tsx` — AI panel UI (grouped model picker, variant picker, service note, manual server section)
- `scripts/fake-opencode-service.mjs` — protocol-compatible fake of the OpenCode desktop service (verification only)
- `scripts/fake-opencode.mjs` — protocol-compatible fake of a manual OpenCode server (verification only)

### Honest verification status of OpenCode

- The **simple app-service path** was verified two ways: (1) deterministically in the automated suite against a protocol-compatible fake desktop service, and (2) **live against the real OpenCode background service (v2.7.0) running on the build machine**. With the compiled production bridge and no environment overrides, `Service.discover()` found the real service automatically (`backend: service`, version 2.7.0, default model `DeepSeek V4.1 Flash 1214` from `opencode-go`) and listed **33 real chat models** (24 `opencode-go`, 9 `opencode`) with their variants. A real create request through `/api/ai/recipe` produced a validated two-layer recipe — **"Teal Violet Quiet Aurora"** (Chromatic Current + Aurora Veil in Screen at 45%) — and a real `/api/ai/explain` request returned HTTP 200 text. One earlier create call hit a transient service error `502 Model not found: opencode-go/deepseek-v4.1-flash` that succeeded on immediate retry (direct SDK calls worked meanwhile); lumadisplay surfaces such errors with **Try again** instead of hiding them.
- **Simple app-service e2e** — `npm run test:e2e:opencode-service` runs the real `@opencode/client` code in the bridge against `scripts/fake-opencode-service.mjs` (registration file + Basic auth + `/api/info`, `/api/model`, `/api/model/default`, `/api/experimental/generate/text`, with a deliberately invalid first JSON reply to exercise the repair retry). It covers: zero-config discovery, version/default-model status, the "no URL/password needed" note, provider-grouped models with free / API-credit tags, deprecated/disabled filtering, variant picker, variant sent in the stateless request, create → repair → draft → apply → undo, modify with repair → apply, and plain-text explain. All passed.
- **Manual server path** (`opencode serve` + `@opencode-ai/sdk`) — the CLI was not on PATH in the build environment, so this path was verified end-to-end against `scripts/fake-opencode.mjs` (password required) via `npm run test:e2e:opencode-fake`: needs-password state, wrong password error, correct password, model listing, create/modify/repair/explain. All passed.
- **Mock provider** — `npm run test:e2e:ai-mock` covers create, modify with locks, four-variation drafts, explain/directions and snapshots with `LUMADISPLAY_AI_MODE=mock` (always labeled "Mock · simulated"). Passed.
- Real-model output quality depends on the model you pick in OpenCode; the validation layer guarantees safety and schema correctness regardless.

---

## 5. Architecture overview

```
src/
  app/App.tsx                  App shell, modals, global shortcuts
  app/OutputApp.tsx            Clean second-screen output window (?output=1)
  components/
    layout/                    TopBar, LeftPanel
    library/                   PresetLibrary, ProjectList
    stage/                     Stage (overlays, fullscreen, bars), StageCanvas (renderer owner)
    inspector/                 Inspector, ControlsPanel, LayersPanel, AIPanel, ParamControl
    timeline/Transport.tsx     Play/pause, speed, Randomize/Variations/Snapshot
    dialogs/                   ExportDialog, VariationsDialog, SnapshotsDialog, SettingsDialog, AudioDialog
    common/                    Modal, Toasts, Logo
  effects/
    registry.ts                Preset definitions, parameter descriptors, shader lookup
    palettes.ts                27 curated palettes + helpers
    factory.ts                 Layer/recipe/project builders
    renderControls.ts          Global composition control descriptors + ranges
    glsl/                      common utilities + one shader per preset + particle shaders
  graphics/
    renderer/ArtRenderer.ts    WebGL renderer: layer runtimes, compositor, bloom, grade, clock, pointer/pulse, playback, export stills, cleanup
    renderer/motion.ts         Pure loop-phase motion: breathing zoom envelope + colour-cycle hue turns
    renderer/particleGeometry.ts  Deterministic instanced particle attributes
    renderer/shaders.ts        Backdrop, composite, field template, final pass (hue rotation, lift, saturation)
    renderer/bridge.ts         UI ↔ active renderer bridge (reset interaction)
    export/offscreen.ts        Shared offscreen renderer: thumbnails, stills, PNG, WebM recording
  features/
    audio/                     Music reactivity: audioBus, pure DSP (bands/AGC/beat/demo loop), Web Audio engine, audio store, reaction styles (reaction.ts)
    variations/engine.ts       Constrained randomization + local variation strategies
    ai/                        AI store, API client, catalog builder, recipe builder/validator
    presets/thumbnails.ts      Real-render preset thumbnails (memory + sessionStorage cache)
    output/                    Second-screen sync: BroadcastChannel protocol, output-window launcher, studio sync hook
  schemas/recipe.ts            Zod + semantic validation, clamping, sanitization, migration, file parse/export
  state/store.ts               Zustand store: project, recipe history, layers, snapshots, variations, UI, autosave
  storage/db.ts                Dexie IndexedDB repository
  types.ts                     Core typed data model
  utils/                       Seeded RNG, ids, formatting
server/                        Express bridge + OpenCode provider (local app service + manual server) + validation + mock
tests/                         Vitest unit tests
e2e/                           Playwright specs
scripts/                       One-click launcher, E2E runners, fake OpenCode server/service, audio + visual QA scripts
run-lumadisplay.cmd / .command / .sh   Double-click / one-command launchers (Windows, macOS, Linux)
docs/screenshots/              Captured screenshots referenced above
```

**Key engineering decisions**

- The renderer is a plain class, not React state. It is created once per mount and receives store updates via subscription. High-frequency values (playhead clock, smoothed pointer, pulse decay, trail simulation) stay inside the GPU loop; React is only notified ~14×/s for the transport time display and never re-renders layers per frame.
- Layer GPU materials are keyed by layer id + preset; sliders only update uniforms. Removing/replacing layers disposes materials, geometries and runtimes. Renderer disposal releases render targets, composer passes and GL resources; WebGL context loss shows a recoverable overlay and a "Reload renderer" action remounts the canvas.
- Determinism: every procedural structure is derived from the layer's integer seed; seeds are saved. The particle system is stateless and deterministic in time (each trail vertex integrates the flow field analytically from phase 0), so scrubbing, snapshots, thumbnails and exports all reproduce the same frame.
- Rendering when paused is demand-driven (no GPU work when nothing changed); `dt` is clamped to avoid jumps when the tab is hidden. Music reactivity wakes rendering while a source is live: the audio analysis loop updates a shared bus object at 60 fps, the renderer reads it every frame (no React re-renders), and the dialog meters read it directly.
- All rendering work (compositing, bloom, grading, export) runs in display-referred space with explicit highlight rolloff and dithering, so preview and PNG exports match without colour-management surprises.
- Project documents are pure JSON; no GPU objects or class instances are persisted.
- The OpenCode integration is two-layered: the bridge prefers `@opencode/client` service discovery for the zero-config OpenCode desktop app path, and falls back to the existing `@opencode-ai/sdk` sandboxed-session path for a manually started `opencode serve`. Both feed the same validation/repair pipeline and the same client-side recipe builder, so the UI is independent of the provider implementation.

---

## 6. Testing & verification

### Commands

```bash
npm run typecheck                 # client + server TypeScript
npm test                          # Vitest unit tests
npm run build                     # typecheck + production client + compiled server
npm run test:e2e                  # Playwright core studio incl. music reactivity and all 25 presets (9 tests)
npm run test:e2e:ai-mock          # Playwright AI + snapshots with mock provider (4 tests)
npm run test:e2e:opencode-fake    # Playwright manual OpenCode server SDK path vs fake server (2 tests)
npm run test:e2e:opencode-service # Playwright OpenCode app service path vs fake desktop service (1 test)
```

The e2e runners are self-contained: they start the required dev stack (and fake OpenCode server / fake desktop service) when the ports are free, wait until ready, run Playwright, and clean up. The core and manual-server modes set `LUMADISPLAY_DISABLE_LOCAL_SERVICE=1` so a real OpenCode app on your machine cannot change those deterministic tests; the new `opencode-service` mode points `LUMADISPLAY_OPENCODE_SERVICE_FILE` at the fake service's registration file. Playwright is configured to use the locally installed **Google Chrome** channel with hardware GPU WebGL (`--enable-webgl --ignore-gpu-blocklist --enable-gpu`, ANGLE/D3D11 on Windows) so tests run at real GPU speed; Chrome falls back to software WebGL only on machines with no usable GPU. If you don't have Chrome, install Playwright's Chromium (`npx playwright install chromium`) and remove `channel: 'chrome'` in `playwright.config.ts`.

### Unit test coverage (66 tests, 7 files)

- `tests/recipe.test.ts` — registry integrity (25 presets / 4 families / 11 categories, descriptor sanity; the fourteen showcase presets have curated palettes, shader sources and full parameter sets; Stellar Maelstrom's and Snowfall's dedicated particle/haze shaders, palettes and whole-cycle controls are checked separately), recipe building for every preset, strict validation (unknown presets/types/params/blends/palettes rejected), clamping, palette consistency, lock-key filtering, duplicate-id handling, recipe structure limits, project round-trip, legacy migration, malformed files, corrupt snapshot skipping, curated palette ordering.
- `tests/randomize.test.ts` — determinism, lock enforcement (numeric/seed/palette/full-layer), value bounds across all presets, palette consistency, multi-layer independence, four distinct named variations, input immutability.
- `tests/aiValidation.test.ts` — catalog validity, server structural validation (clamping, rejections, locked-parameter stripping, family-change rejection, JSON extraction from fenced/chatty replies), mock provider outputs (create/modify/variations/explain), client recipe building, modify patch isolation and lock preservation.
- `tests/db.test.ts` — IndexedDB repository CRUD ordering and full-document round trip (fake-indexeddb).
- `tests/format.test.ts` — numeric formatting edge cases (e.g. `10` must not become `1`), time codes, seeded RNG properties, palette helpers, slugify.
- `tests/audio.test.ts` — band mapping, waveform RMS, analyzer normalization, automatic gain on quiet music, bass-onset beat detection + envelope decay, spectral flux, reset, demo-loop bounds/determinism, intensity scaling/clamping and snapshot gating (11 tests).
- `tests/opencodeService.test.ts` — friendly OpenCode error guidance (API credits vs Go subscription, free usage limits, training opt-in, network failures), provider labels/tags, model filtering + mapping + default fallback, and discovery returning null without a registration file (8 tests).

### Playwright e2e coverage

- **`e2e/studio.spec.ts` (11 tests, normal mode)** — first launch; all 25 presets render (and every one of their thumbnails is generated) and are pairwise visually distinct with zero console/page errors; live controls + numeric entry + reset + locks + Randomize + undo/redo + Variations apply; layer add/blend/opacity/toggle/reorder/duplicate/remove; minimal transport (play/pause animates and freezes the canvas, speed selectable, no scrubber/clock/loop/restart/duration); project rename/edit autosave across reload, backup JSON export, duplicate, delete with confirmation, auto-regenerate, import, invalid import error, Revert checkpoint; PNG export dimensions verified from PNG headers at 1× (1440×1440) and 2× (2880×1620); quality affects canvas buffer size; settings toggles, guides, pointer pulse changes pixels, panel collapse, fullscreen enter/exit; AI offline states are honest and non-blocking; second-screen output window mirrors preset switches and play/pause both ways with zero console errors; music reactivity (paused artwork driven by the built-in demo loop, live meters, reactivity toggle off → static, on → reactive, Stop → static, zero console errors); motion & reaction styles (colour cycle shifts a frozen frame and 0 restores it, breathing zoom changes framing at the start of the loop and 0 restores it, both persist across reload, the Music dialog offers the three reaction styles with zoom pulse as default, and paused Particle Constellation reacts to the demo loop in zoom pulse style then settles to static after Stop, zero console errors).
- **`e2e/ai-mock.spec.ts` (4 tests, mock bridge)** — create draft preview/discard/regenerate/apply/undo; modify keeps locked values and only edits selected layer; four variation previews + apply, explain and directions replies; snapshot create/rename/compare/exit/apply/restore/persist across reload.
- **`e2e/opencode-real-provider.spec.ts` (2 tests, manual server SDK code + fake protocol server, flaky-first-reply enabled)** — discovery, password-required state, wrong password rejection, correct password, model inventory, JSON repair retry, create → preview → apply → undo with validated layers, modify selected layer, plain-text explain.
- **`e2e/opencode-service.spec.ts` (1 test, simple app-service path + fake OpenCode desktop service, Basic auth + flaky first JSON reply)** — zero-config service discovery and version/default-model status, "no URL/password needed" note, provider-grouped model picker with free/API-credit tags and deprecated/disabled filtering, effort/variant picker, variant sent in the stateless one-shot request, repair retry, create → preview → apply → undo, targeted modify → apply, plain-text explain, zero console errors.

### Verification results (actually run in this build environment)

Environment: Windows, Node v25.3.0, npm 11.6.2, headless Google Chrome via Playwright on hardware GPU (ANGLE/D3D11, NVIDIA GeForce RTX 3060). Chrome falls back to software WebGL automatically on machines with no usable GPU.

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed (0 errors, client + server) |
| `npm test` | Passed — 7 files, **68 / 68 tests** |
| `npm run build` | Passed — typecheck + Vite client bundle + compiled server (rebuilt after the final Snowfall pass; client JS ~1.46 MB / 1,463 kB) |
| Production bundle check (`node dist-server/index.js` on port 8799 + `node scripts/check-prod.mjs http://127.0.0.1:8799`) | Passed on the renamed build — HTTP 200, canvas 824×740, `/api/health` ok (`service: lumadisplay-bridge`), no console errors, AI panel reported the real local OpenCode app service as `connected` (v2.7.0). The preset catalogue (**25 presets / 11 categories / 27 palettes**) is exercised by the unit tests, the thumbnail/docs captures, and the Playwright first-launch test. |
| One-click launcher (`run-lumadisplay.cmd --no-browser`, `node scripts/launch.mjs --no-browser`) | Passed earlier before the rename; launcher logic is unchanged and its bridge probe now checks for `lumadisplay-bridge` (launchers were renamed to `run-lumadisplay.cmd` / `.command` / `.sh`). It rebuilt stale sources automatically, skipped install/build when up to date, started the server and served the app + API, reused an already-running instance, fell back to port 8788 when 8787 was occupied by a non-lumadisplay server, and `--mock` started the labeled mock provider. The "Node.js missing" message branch in the wrappers was code-reviewed but not exercised (Node is installed here) |
| `npm run test:e2e` | Passed — **9 / 9 tests** in **3.2 min** on the final code on **hardware GPU** (ANGLE/D3D11, NVIDIA RTX 3060; down from 15.1 min under the old forced-SwiftShader setup). Self-contained run started its own dev stack with local OpenCode discovery disabled; includes music reactivity; the first test renders and compares all **25 presets** and waits for all **25 thumbnails** (420 s timeout still covers software fallback). `playwright.config.ts` now launches Chrome with `--enable-webgl --ignore-gpu-blocklist --enable-gpu`. |
| `npm run test:e2e:ai-mock` | Passed — **4 / 4 tests** in 2.2 min |
| `npm run test:e2e:opencode-fake` | Passed — **2 / 2 tests** in 1.0 min (manual OpenCode server SDK path, deliberate invalid first reply → repair retry) |
| `npm run test:e2e:opencode-service` | Passed — **1 / 1 test** in 37.6 s (OpenCode app service path via `@opencode/client` against the fake desktop service: discovery, Basic auth, grouped models/tags, variants, stateless one-shot generation, repair retry, create/modify/explain) |
| Live OpenCode app check (`scripts/check-real-opencode.ts` through the running production bridge, default config) | Passed — auto-discovered the real local OpenCode background service v2.7.0; 33 real chat models mapped (24 `opencode-go`, 9 `opencode`), default `DeepSeek V4.1 Flash 1214`; real create request returned a validated 2-layer recipe **"Teal Violet Quiet Aurora"** (Chromatic Current + Aurora Veil, Screen 45%); real explain returned HTTP 200 text. One earlier attempt hit a transient service 502 that succeeded on retry |
| Music reactivity verification (`scripts/check-audio.mjs`) | Passed on the final code with hardware GPU — built-in demo loop: meter bars active (bass/low/mid/high/air), paused canvas changes while music plays, static when reactivity is toggled off, reactive again when back on, static after Stop, **0 console/shader errors with live audio across all 25 presets** (the fourteen showcase shaders, Stellar Maelstrom and Snowfall included; `errorsAfterAllPresets: 0`, final `errors: []`); WAV file source decodes/plays/pauses/resumes with active meters; system-audio button enabled (`getDisplayMedia` available) but the OS picker flow itself was not automated. `docs/screenshots/music-reactivity.png` was refreshed by this run. The script now waits for the 25-thumbnail pass to finish before taking element screenshots so GPU readback cannot stall them. |
| WebM loop recording check (`scripts/check-webm.mjs`) | Passed — browser supports `MediaRecorder`; recorded a 6 s loop at 1280×1150 and downloaded a valid WebM (EBML magic `1a45dfa3`); only ~36 KB under software rendering because real-time capture drops frames at low FPS |
| Visual QA | All twenty-five presets and key screens inspected as screenshots. Original presets were iteratively re-tuned earlier (Chromatic Current redesigned twice, Liquid Silk de-crumpled, Nebula Bloom core contained, Tidal/Kaleido/Organic exposure corrected after first renders washed out). The first eleven showcase shaders were tuned over multiple screenshot passes: Gargantua exposure/disk streak structure/Doppler balance, Voltaic Tempest thinner jagged arcs + violet halos, Prism Cathedral exposure/glass depth/caustics, Hyperspace exposure + palette switch to `electric-dawn`, Infinite Bloom fixing far-field escape brightness + interior exposure, and Firework Finale's tapered sparks, denser shells, beaded rocket exhaust and compressed water mirror. For the earlier five showcase effects: **Sunforge** gained a wider corona, smaller umber sunspot cores, a braided secondary filament inside each prominence and top/bottom arch-height clamping after the first drafts cropped loops on the frame; **Neon Rain** went through several exposure passes (toned-down windows, smaller shopfronts, colour-corrected pink/cyan signs, narrower lane paint, calmer ripples), then had its rain direction corrected from upward to downward and its city rebuilt as a periodic eight-block streetscape with forward-motion speeds (Hovering / Cruising / Racing / Blitz); wrap-around frames at phase 0.975 vs 0.025 verified seamless forward travel. **Abyssal Drift** had its bells desaturated and dimmed so the translucent membrane, canals, apex glow and scalloped rim read clearly, with a more saturated abyss-to-orchid palette and pink accents on the warmer-hued jellies. **Clockwork Cosmos** had specular and bloom exposure reduced, received unique teal timing studs on every gear, a default 2× spin, and a **gear-meshing sign fix**: the satellites and pinions had been cancelling their own time terms and standing still, so the mesh relation was corrected to peaks-meet-gaps (sum-phase) gearing — all nine gears now turn in mesh and a Frenzy 3× option was added. The large engraved background astrolabe ring was later slowed down after hands-on feedback that it rotated too fast: its ticks, hour jewels and arcs are now fixed in place, and only the ornate golden rule sweeps once around the dial per loop while the mechanism is running. **Aetherium** was re-framed with a higher dolly, smaller scaled SDF and a floor just below the relic so the full mirror reflection sits in frame; the chrome gained warm/cool studio-light lobes and the crystal kept facet contrast; the mirror floor went through reflection-visibility and ripple-amplitude passes; and the ringed ice giant was fixed in world space (no longer rotating with the camera), re-lit from the camera side and reduced to a calm blue-grey disc. For the three newest effects: **Infinite Descent** was tuned from a first-draft white-out (bloom from additive glass, frames, rings and an oversized core) to a controlled backlit-glass exposure with dark stone and gold tracery, then re-paletted from violet/coral to azure/orchid/champagne so the jewel panes read with contrast; wrap frames at phase 0.995 vs 0.005 confirmed the seamless log-polar zoom. **Storm Chaser** went through exposure passes after the first sunset band clipped the horizon white: the sky gradient gained a muted ember horizon, the cloud deck gained ridged billow structure and warm/cool rim lighting, the funnel was enlarged, swayed and blended into the wall cloud, the highway gained streaming dashes, horizon treeline silhouettes and orbiting debris sparks; pointer/click pulse rings were found to push bright clouds past bloom into a white flare, so rings are now gated to dark pixels and the click bolt was slimmed into a crisp forked strike. **Murmuration** was reworked after hands-on feedback that the first version read as "a rotating thing in the air": the polar orbit was replaced with a horizontally periodic streaming river (period 3.4 units, whole periods per loop), the centreline became a periodic serpentine ribbon with a forked lobe or second braided stream, and each bird now sits at a random point inside its cell with random scale, tilt and wing beat, sampled over a 3×3 neighbourhood so large tilted birds cross cell borders and no lattice remains. Birds bank along the local ribbon tangent, membership softens over each cell hash so wings join and leave gracefully, and the forms are now Serpent river / Double tide / Rising wing. Earlier twilight passes kept the darkened sky, opaque ember band, small warm sun disc, golden amber/cream birds and shimmering marsh. The shader was also optimised by sharing one ribbon evaluation across all three 3×3 layers (warmer GPU note: Murmuration measured >100 rAF callbacks/s while playing on the RTX 3060, i.e. above the 60 fps display cap; all three forms, pointer wind pocket and click pressure wave were re-checked). Hover and click pixel-change checks passed on all new presets with zero console errors, and all 25 thumbnails generate successfully. **Stellar Maelstrom** was tuned over several screenshot passes: an initial additive white-out at the vortex heart was brought under control by lowering the nebula heart, streak and core gains, the palette was deepened from blue-navy to **Comet Aurora** (royal violet + electric cyan + warm gold), and the particle count, orbit turns per loop (4–5 on the arms, ±2 on outer stars), camera roll/yaw/pitch and head/trail sizes were raised in stages. After hands-on feedback that the first version read as a static camera looking at a swirl, the **Flythrough 3D** camera was built as the default and the original camera was kept as the **Simple swirl** setting: the camera now travels a closed 3D knot around the vortex with 1–4 whole laps per loop, banking, leaning toward the core and barrel-rolling through a streaming river tube, five spiral arms and deep-space dust; the backdrop was reworked to project and track the real vortex origin and unroll with the roll, trail slices received a small overlap to remove sub-pixel dashes on slow trails, and the flight look/FOV were tuned until the vortex core stayed in frame while particles swept past from every direction. Six timeline frames across the loop were inspected for composition; seam continuity holds by construction (integer laps/orbits/rolls and fract-wrapped flow), and wrap frames at phase 0.02 and 0.98 were inspected for the Simple swirl mode in the earlier pass. Both camera modes, every parameter and every select option (flight, speed 1–4, roll -2…2, swirl, spread, trail, size, density, haze, palette) were swept with zero console errors and each changed the rendered pixels; pointer hover/click changed pixels in both modes, and playback held ~100 rAF callbacks/s on the RTX 3060 in both Flythrough and Simple swirl. **Snowfall** was tuned over several screenshot passes: the first draft's flakes were too sparse and small against the night sky, so the sprite budget was raised to 9× the base particle count (head-only geometry with no trails), the perspective size curve was tuned, and the backdrop was layered with a moonlit valley glow and tiered pine silhouettes after earlier pines rendered as dark blocks/thin spikes (cell-unit width bug fixed) and cabin lights were shrunk into small warm amber points. After hands-on feedback about "weird large orbs", the dedicated near-lens bokeh lane and the rimmed bokeh-disc shading were removed: near flakes now use a modest near-size boost, a 64 px cap and soft, rimless out-of-focus puffs instead of ringed discs. After further hands-on feedback that the tree layer looked flat and cartoonish (a picket row of stepped triangles), the forest was rebuilt: a dedicated analytic `conifer()` silhouette (tapered spire, sawtooth bough tiers, lean, sway, antialiased edge and snow rim) now draws a hazy far spires belt plus clustered mid-distance groves with open gaps, a rolling forest floor, a sculpted snowbank and smaller amber cabin lights, giving layered atmospheric depth instead of geometric cut-outs. Six timeline frames across the loop were inspected (snow crystals, fine flakes, layered groves, aurora, moon and lights all read cleanly across the arc with no orb-like blobs), every parameter and Wind option (Calm / Breeze / Gusts / Blizzard) was swept with zero console errors and each changed pixels, pointer hover/click changed pixels, glints/aurora/moon responded to the built-in demo audio with zero errors in `scripts/check-audio.mjs`, and playback held ~100 rAF callbacks/s at about 3,800 flakes on the RTX 3060. All 25 thumbnails generate successfully |

### Visual QA notes

- Screenshots of all 25 presets — the 25-preset docs-shots pass (hardware GPU; including Stellar Maelstrom, Snowfall and the fixed Clockwork Cosmos astrolabe dial) plus refreshed key screens — were captured at 1440×900 in headless Chrome with no console errors. Earlier targeted captures of Infinite Descent, Storm Chaser (paused on a lightning strike) and the reworked Murmuration were regenerated by the same pass; working captures live in the git-ignored `e2e-artifacts/`. The 1280×720 layout (with the top-bar Music button and Revert) shows no horizontal overflow.
- With hardware GPU enabled, the full Playwright core suite dropped from 15.1 min to **3.2 min**, and the reworked Murmuration held >100 rAF callbacks/s (the display cap is 60 fps) while playing on the RTX 3060. Frame rates for every individual preset at every quality tier were not exhaustively benchmarked; the 60 FPS target is addressed by design (quality tiers, DPR caps, demand-driven paused rendering, no per-frame React state).

---

## 7. Known limitations & intentionally deferred items

- **Keyframes** for timeline parameters are not implemented (explicitly optional for v1; the timeline/transport is complete).
- **Organic Cells** is a deterministic Voronoi/cellular membrane shader, not a full ping-pong reaction–diffusion PDE simulation; this is stated in Settings → About and in the preset description.
- **WebGPU** is not implemented; rendering uses Three.js `WebGLRenderer` (WebGL 2) deliberately.
- **Real OpenCode connectivity** — the simple app-service path was verified live against the real OpenCode app service on this machine for discovery, model listing, one real create generation and one explain call. The deterministic automated suites (including repair-retry, modify, variation and the manual-server `@opencode-ai/sdk` path, whose CLI was not on PATH) run against protocol-compatible fakes. Real-model output quality varies by model, occasional transient service errors are shown honestly with Try again, and protocol drift in future OpenCode versions is possible; the bridge reports connection/auth/model errors clearly (including billing/free-limit/training guidance) rather than faking success.
- **AI Variations mode** and **AI draft preview/discard/regenerate** were exercised with the mock provider; Create/Modify/Explain were exercised through the real provider code against the fake desktop service and fake manual server, and a real Create + Explain call succeeded live through the OpenCode app service. Real-model behaviour depends on the selected model and its instruction-following.
- **Performance** was spot-checked on the RTX 3060 rather than exhaustively benchmarked across every preset and quality tier: the full GPU Playwright suite runs in 3.2 min and Murmuration, Stellar Maelstrom and Snowfall all exceed 60 fps (Stellar Maelstrom measured ~100 rAF callbacks/s in both Flythrough 3D and Simple swirl; Snowfall measured ~100 rAF callbacks/s at its default settings), but the heavier showcase shaders remain noticeably costlier than the original nine — Gargantua evaluates the accretion-disk noise twice per pixel, Voltaic Tempest loops over nine filaments + forks, Infinite Bloom runs up to 42 quaternion multiplications per pixel, Firework Finale evaluates its whole show twice (sky + reflection), Sunforge evaluates two Voronoi cell scales plus six prominence arches, Neon Rain shades façades twice for puddle reflections, Clockwork Cosmos draws nine layered gears with shadows, Aetherium ray-marches up to 72 steps for both object and reflection rays, Storm Chaser layers a warped/ridged mesocyclone, funnel fbm and four scheduled lightning envelopes, Murmuration samples three streaming bird layers over 3×3 cell neighbourhoods plus cloud fbm, Stellar Maelstrom draws ~790 instanced particles (each a head sprite plus nine trail slices) in both camera modes and Snowfall draws ~3,800 head-only sprites (about 5,000 on High) — so on integrated GPUs prefer the Low quality tier for those presets.
- **Showcase shaders are real-time approximations, not physical simulations.** Gargantua uses an analytic screen-space lensing warp, a projected near-side disk and a lensed halo rather than full general-relativistic ray tracing; Prism Cathedral fakes prisms with Voronoi facets and palette dispersion rather than path-traced refraction; Voltaic Tempest draws deterministic procedural filaments rather than a plasma simulation; Sunforge's prominences are analytic elliptical flux ropes and its photosphere is a 2D Voronoi field mapped onto a sphere, not a magnetohydrodynamic simulation. Infinite Bloom does iterate a genuine quaternion Julia set (z → z² + c in 4D) but renders a rotating 2D slice through it, not a 3D/4D volume; Firework Finale draws each spark as an analytic radial streak with simple gravity droop and uses a compressed mirror for the water reflections, so it is a stylised pyrotechnic show rather than an optics simulation. Neon Rain is an analytic two-plane perspective city with a periodic eight-block streetscape, not a 3D engine; Abyssal Drift's jellyfish are analytic additive shapes rather than fluid-simulated animals; Clockwork Cosmos uses analytic 2D gear profiles with pseudo-3D bevel shading rather than rigid-body physics; Aetherium's signed-distance scene is a genuine 3D ray march, but its "chrome" is a procedural sky/studio-lobe reflection model rather than a path-traced environment, and its mirror floor traces one reflection ray with ripple-perturbed normal. Infinite Descent is an exact self-similar log-polar tiling of an analytic Gothic bay pattern (not a 3D model or path-traced cathedral); Storm Chaser is a stylised 2D cloud/funnel/lightning composition with analytic forked bolts and rain streaks, not a fluid-dynamics supercell simulation; Murmuration's birds are stateless analytic cell occupants flowing in a designed spiral field, not an interactive boids simulation, and the landscape is a stylised procedural backdrop.
- **Layer reordering** uses accessible up/down buttons; drag-and-drop reordering is not implemented.
- **WebM recording** is video-only, real-time and labeled experimental; there is no audio and no frame-exact offline encoding. PNG export is the precision path.
- **Transparent background export** is not supported or claimed.
- **No node graph editor, cloud sync, accounts, or multi-user collaboration** (out of scope for v1).
- **Music reactivity limitations:** capturing *computer* audio relies on the browser's screen/tab-share picker with "Share system audio" (most capable in Chrome/Edge on Windows with *Entire screen*; Chrome on macOS needs a loopback input device or an audio file). That OS picker flow and real microphone/Stereo Mix hardware could not be automated in headless tests — the audio pipeline was verified with the synthetic demo loop and a generated WAV file. WebM recording does not include audio reactivity; PNG export freezes the current audio state only. Audio analysis adds a continuous 60 fps render load while a source is connected and reactivity is on.
- **Desktop-first layout**: verified at 1440×900 and 1280×720; phone layouts are not a target.
- **GPU-dependent limits**: export dims are capped at 4096 px on the long side (2× is disabled with an explanation if an aspect would exceed it).
- **Playwright** uses the installed Chrome channel with hardware GPU flags (falling back to software WebGL automatically if no usable GPU exists); without Chrome, adjust `playwright.config.ts` as noted above.
- **Undo history** covers recipe edits (layers, params, composition, preset/variation/AI/snapshot applies); project-level actions (rename, duplicate, delete, snapshot metadata) are not in the recipe undo stack.

---

## 8. Determinism, seeds & file format notes

- Each layer stores an integer seed (0–999,999) and its own typed parameters. The same recipe + seed reproduces the same procedural composition; only the playhead/animation time differs.
- `EffectRecipe` = `{ schemaVersion: 1, title, description?, basePresetId?, canvas: { aspectRatio, backgroundColor }, render: RenderSettings, layers: EffectLayer[], animation: { playing, speed, durationSeconds, normalizedTime, loop } }`.
- `EffectLayer` = `{ id, type, presetId, name, enabled, opacity, blendMode, seed, params, lockedParams }`.
- `ArtProject` = `{ schemaVersion: 1, id, name, createdAt, updatedAt, basePresetId, recipe, snapshots: ArtSnapshot[] }`.
- Exported project files wrap this as `{ format: 'lumadisplay.project', exportVersion: 1, exportedAt, app: 'lumadisplay', project }`; import accepts either the wrapper or a bare project object and runs migration + validation.
- Animation time is normalized `0..1` over `durationSeconds`; shader motion uses `phase * TAU` with circular noise offsets and integer cycles so each loop is seamless.

---

## 9. Credits & licences

- Built with React, TypeScript, Vite, Three.js, Zustand, Zod, Dexie, Express, lucide-react, `@opencode-ai/sdk`.
- Fonts: Inter Variable and JetBrains Mono Variable via Fontsource (SIL Open Font License).
- All shaders, presets, art direction and UI code in this repository were written for lumadisplay (originally built as LumaForge before the rename).

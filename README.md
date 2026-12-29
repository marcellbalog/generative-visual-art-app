# LumaForge — Generative Visual Art Studio

A desktop-first generative visual art playground. Create, explore, combine, animate and export procedural artwork in real time — no GLSL required.

LumaForge is a local-first creative instrument: nine curated procedural presets across four genuinely different rendering systems, typed controls generated from schemas, a real layer stack, constrained randomization, four-up **Variations**, **Snapshots** with A/B compare, autosaved projects in IndexedDB, clean high-resolution PNG (and experimental WebM) export, and an optional **OpenCode** creative assistant that produces validated, previewable visual recipes.

![LumaForge studio](docs/screenshots/studio-home.png)

---

## 1. Quick start

**Requirements**

- Node.js 20+ and npm (built and verified with Node 25.3.0 / npm 11.6.2)
- A modern desktop browser with WebGL 2 (developed and verified in Chrome)
- No account, no API key and no AI setup are needed to use the studio

### Option A — one-click launch (no terminal needed)

| Platform | How to start |
| --- | --- |
| **Windows** | Double-click **`run-lumaforge.cmd`** |
| **macOS** | Double-click **`run-lumaforge.command`** (first time: right-click → Open, or run `chmod +x run-lumaforge.command run-lumaforge.sh`) |
| **Linux / macOS terminal** | `./run-lumaforge.sh` (run `chmod +x run-lumaforge.sh` once if needed) |
| **Any terminal** | `npm run launch` |

The launcher does everything for you and opens the studio in your default browser:

1. Checks that Node.js is installed (the `.cmd` / `.command` files show a friendly message if not).
2. Runs `npm install` the first time (or when `package.json` is newer than the installed packages).
3. Creates the production build on first run, or automatically rebuilds when anything in `src/`, `server/` or `public/` changed.
4. Starts the compiled server, which hosts both the studio and the local AI bridge, then waits until it is healthy.
5. Opens `http://127.0.0.1:8787` in your browser. If port 8787 is already busy with something else it automatically uses the next free port (8787–8798); if LumaForge itself is already running it just opens the existing window.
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
| `npm test` | Vitest unit tests (46 tests) |
| `npm run test:e2e` | Playwright core studio tests (self-contained; starts/stops servers) |
| `npm run test:e2e:ai-mock` | AI + snapshots e2e against the mock provider (self-contained) |
| `npm run test:e2e:opencode-fake` | Real OpenCode provider path against a protocol-compatible fake server |
| `npm run fake-opencode` | Runs the fake OpenCode protocol server manually on `127.0.0.1:4096` |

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
| **Organic Cells** | **Variations** |
| ![Organic Cells](docs/screenshots/presets/organicCells.png) | ![Variations dialog](docs/screenshots/variations.png) |

More: [Layers + particle overlay](docs/screenshots/layers-stack.png) · [Fullscreen preview](docs/screenshots/fullscreen.png) · [1280 × 720 layout](docs/screenshots/studio-1280x720.png)

All screenshots are real renders captured from the running app in headless Chrome (software WebGL). Animations are live; the screenshots simply freeze a moment.

---

## 3. What you can do

### Artwork & rendering

- Real-time Three.js `WebGLRenderer` (WebGL 2) with custom GLSL shaders and an `EffectComposer` post chain (restrained `UnrealBloomPass` + custom final grade pass with filmic highlight rolloff, contrast, saturation, vignette, film grain and dithering).
- HDR half-float composition buffers, ping-pong layer compositing, additive particle rendering with offscreen-free trails, and display-referred colour handling that is identical between preview, thumbnails and PNG exports.
- **Quality** setting (`Low` / `Balanced` / `High`, top bar + Settings) that changes real GPU cost: preview render scale, DPR cap, bloom on/off, particle count, trail segments and vector-field integration steps.
- Canvas **pointer interaction** (toggle in Settings): move to bend light / pull particles / swell cells, click to emit a pulse ring. **Recentre & reset interaction** in Settings. Interaction is intentionally subtle and never chaotic.
- **Safe guides** (rule-of-thirds + centre) — never included in exports.
- **Fullscreen preview** (`F` or the top-bar button): hides all chrome, shows a minimal transport that fades away when idle; `Esc` exits.

### Presets (9 across 4 visual systems)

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

Every preset has its own parameter schema, seed, duration, default curated palette and thumbnail rendered with the real engine.

### Editing

- **Generic schema-driven inspector** — every layer control is generated from typed descriptors (`number`, `boolean`, `color`, `select`, `palette`, `seed`). No per-preset form code.
  - Sliders with live numeric readouts, direct numeric entry (Enter/blur to commit, ↑/↓ to step, Esc to cancel).
  - Curated **palette selector** + 2–5 stop **colour ramp editor** (add/remove stops, native colour pickers, gradient preview).
  - **Per-parameter reset** + **Reset layer** + **Reset composition** + **Reset all**.
  - **Per-parameter lock** (padlock) for variation generation, including a seed lock.
- **Composition controls** clearly separated from selected-layer controls: intensity, contrast, saturation, bloom, bloom threshold, bloom radius, vignette, film grain, zoom, global warp and backdrop colour.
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

### Timeline & transport

- Play/pause (`Space`), restart from 0, loop toggle, scrubber over the loop, elapsed/total time code.
- Playback speed: `0.25×`, `0.5×`, `1×`, `2×`, `4×`.
- Loop duration: `6s`, `8s`, `12s`, `16s`, `24s`, `30s`.
- Scrubbing pauses playback while dragging and resumes afterwards.
- All shader motion is periodic over the loop (using circular time offsets and integer cycles) so animated presets loop cleanly. PNG export freezes the current playhead frame exactly.
- **Keyframes are intentionally not implemented in v1** (the brief allowed deferring them to v1.1); transport is complete.

### Projects & persistence

- **IndexedDB** (via Dexie) stores full project documents (recipe, layers, typed params, seeds, timeline settings, snapshots with thumbnails). localStorage is used only for tiny UI preferences (quality, guides, interaction toggle, favourites).
- A curated starter project is created on first launch and opens directly into the finished studio.
- **Autosave** (debounced ~650 ms) with a visible status pill (`Saving…` / `Saved HH:MM` / errors surfaced).
- New project, rename (inline project title), duplicate, open recent, delete with confirmation dialog. Deleting everything regenerates a starter project.
- **Export project JSON** (portable `*.lumaforge.json`) and **Import JSON** with validation and migration. Invalid files produce a clear inline error + toast and never crash or overwrite anything.
- Schema validation rejects unknown presets, unknown parameter names, mismatched effect types, unsupported blend modes/blend values, bad palettes; clamps numeric ranges; migrates legacy v0 documents (missing schemaVersion/render/canvas/snapshots); skips corrupt snapshots instead of discarding a project.

### Export

- **PNG stills** rendered at exact target dimensions through the same full-quality pipeline, completely clean (no interface, guides, handles or overlays).
  - Aspect: **Current framing**, **16:9**, **1:1**, **9:16**.
  - Resolution: **1×** (long side 1440 px) or **2×** (long side 2880 px). 2× is automatically disabled with an explanation if it would exceed the safe 4096 px WebGL render-target limit.
  - Uses the current playhead time; shows busy state, errors and a success result.
- **WebM loop recording** *(experimental)*: records one full loop in real time at 1280 px long side via `MediaRecorder` + a dedicated offscreen renderer, with progress, cancel and download. Video-only (no audio), captured in real time at whatever frame rate the machine sustains. If the browser lacks canvas `MediaRecorder` support, the UI explains it and PNG export keeps working. Transparent export is not offered or claimed.

---

## 4. AI creative assistant (OpenCode)

The AI panel is an optional collaborator. Everything else works without it; when disconnected it explains exactly how to connect.

### Implemented integration path

**Local OpenCode server via the official `@opencode-ai/sdk` client, proxied through a small Node bridge.** API keys and server passwords never reach the browser, never appear in frontend bundles and are never saved in projects.

```
Browser (React)  ──/api/ai/*──▶  Local Node bridge (127.0.0.1:8787)  ──@opencode-ai/sdk──▶  OpenCode server (default http://127.0.0.1:4096)
```

### How to connect

1. Install and configure OpenCode (see <https://opencode.ai/docs/>), including at least one authenticated model/provider.
2. Start a local server in a terminal:

   ```bash
   opencode serve
   ```

   It listens on `http://127.0.0.1:4096` by default. If your server requires authentication, start it with a password and use the same password in LumaForge:

   ```powershell
   # PowerShell
   $env:OPENCODE_SERVER_PASSWORD = "your-password"
   opencode serve
   ```

   ```bash
   # bash / zsh
   OPENCODE_SERVER_PASSWORD=your-password opencode serve
   ```

3. Start LumaForge (`npm run dev`, or `npm run build && npm start`).
4. Open the **AI** tab in the right inspector. LumaForge probes the local OpenCode server and verifies it through the SDK:
   - **Connected** — shows the server URL and default model; pick any model reported by the server in *Connection & model* → *Model*.
   - **Needs a password** — enter the password in *Connection & model* and press **Save & test**. It is kept only in the bridge's memory. **Clear password** removes it.
   - **Not connected** — start `opencode serve` or enter a custom server URL and press **Test connection**.
5. If the OpenCode server reports no models, the panel lets you enter a provider ID / model ID manually.

**Bridge environment variables**

| Variable | Meaning |
| --- | --- |
| `OPENCODE_SERVER_URL` | Explicit server URL (skips probing the default). Still verified through the SDK before use. |
| `OPENCODE_SERVER_PASSWORD` | Password used for HTTP Basic auth (`opencode:<password>`, matching OpenCode's server auth). |
| `OPENCODE_TIMEOUT_MS` | Per-request timeout (default `75000`). |
| `BRIDGE_PORT` | Bridge port (default `8787`, always bound to `127.0.0.1`). |
| `LUMAFORGE_AI_MODE=mock` | Enables the clearly-labeled development mock provider (simulated responses, no model). |
| `LUMAFORGE_AI_MODE=opencode` | Default. |

**Discovery behaviour:** the bridge probes candidates in order — `OPENCODE_SERVER_URL`, the URL configured in AI settings, then the well-known local default `http://127.0.0.1:4096` — and only accepts one after it answers as an OpenCode server (`GET /config` through the SDK). It never assumes a fixed port blindly.

**API usage (all through `@opencode-ai/sdk`):** `config.get()` for discovery/verification, `config.providers()` for the model inventory, `session.create()`, `session.prompt()` with a system prompt + catalog + structured JSON instructions in a sandboxed temp directory, `session.abort()` for cancel, `session.delete()` for cleanup. Tool overrides are sent to keep the model text-only; if a server rejects the override, the bridge retries without it. Every request has a timeout and can be cancelled from the UI.

### What the assistant does

- **Create** — prompt → typed recipe; previewed on the canvas as a draft before anything changes.
- **Modify** — edits only the selected layer via a validated patch; other layers are never rewritten. Locked parameters are preserved (stripped server-side and re-asserted client-side). Same-family preset swaps are allowed; changing effect family is rejected.
- **Variations** — four complete alternative recipes, previewed as a 2×2 selectable thumbnail grid.
- **Explain** — plain-text explanation of the layers, glow and motion in the current composition.
- **Directions** — three concrete creative directions.

**Draft workflow:** every AI recipe change appears as a **draft preview** (cyan bar over the canvas + draft card in the AI panel) with **Apply / Discard / Try again**. Applying pushes undo history. Applying never happens automatically.

### Validation & safety

- The browser sends an **approved catalog** (presets, parameter descriptors with min/max/steps/options, curated palettes, blend modes, max layers) with each request. Approved effect families are the only things the model may choose.
- The bridge validates the model's JSON structurally against that catalog (unknown presets/types/parameters/blend modes/palettes are rejected, numeric values clamped, locked params stripped, variation count must be 4). Invalid replies trigger one automatic repair turn; still-invalid replies return a clear error with **Try again**.
- The browser re-validates and canonicalizes everything with the same schema used for project imports (`sanitizeRecipe`) and builds recipes through `src/features/ai/recipeBuilder.ts` before previewing.
- **No AI output is ever executed as code/GLSL.** Models only select presets and parameter values.
- Prompts and relevant recipe context (layer settings — no files or personal data) are sent to your configured OpenCode model provider only when you press Generate. A privacy note is shown in the panel.
- Passwords are held in bridge memory only, never returned to the browser (the UI only receives `hasPassword`), never logged, and never written into projects. The bridge only echoes CORS headers for localhost origins and binds to 127.0.0.1.

### Manifest of the AI files

- `server/opencode/provider.ts` — provider implementation (OpenCode path + mock routing, connections, sessions, prompt repair loop, cancel/timeouts)
- `server/opencode/service-discovery.ts` — candidate discovery + basic auth helpers
- `server/opencode/prompts.ts` — system prompt, catalog summary, per-mode prompts
- `server/opencode/mock.ts` — development mock provider responses
- `server/opencode/routes.ts`, `server/index.ts` — Express bridge (`/api/health`, `/api/ai/status|test|config|models|recipe|explain|cancel`)
- `server/schemas.ts` — server-side structural validation of model output
- `src/features/ai/*` — typed client API, AI store, catalog builder, recipe builders/diffing
- `src/components/inspector/AIPanel.tsx` — AI panel UI

### Honest verification status of OpenCode

- The **actual OpenCode CLI/server was not available in the build environment**, so the integration was **not tested against a real OpenCode installation**.
- It **was** verified end-to-end through the official SDK client against a **protocol-compatible fake OpenCode server** (`scripts/fake-opencode.mjs`) that implements the endpoints above and requires HTTP Basic auth. `npm run test:e2e:opencode-fake` covers: discovery, "needs password" state, wrong-password error, correct-password connection, model listing, create → draft → apply → undo, modify-only-selected-layer, locked-parameter stripping, explain, and the invalid-JSON repair turn (the fake server deliberately returns an invalid first reply). All passed.
- The **mock provider** (`LUMAFORGE_AI_MODE=mock`, always labeled "Mock · simulated" in the UI) is verified by `npm run test:e2e:ai-mock`: create, modify with locks, four-variation drafts, explain/directions, and snapshots. Mock output never pretends to come from a real model.
- Real-model output quality will naturally depend on the model you select in OpenCode; the validation layer guarantees safety and schema correctness regardless.

---

## 5. Architecture overview

```
src/
  app/App.tsx                  App shell, modals, global shortcuts
  components/
    layout/                    TopBar, LeftPanel
    library/                   PresetLibrary, ProjectList
    stage/                     Stage (overlays, fullscreen, bars), StageCanvas (renderer owner)
    inspector/                 Inspector, ControlsPanel, LayersPanel, AIPanel, ParamControl
    timeline/Transport.tsx     Playback, scrubber, speed, loop, Randomize/Variations/Snapshot
    dialogs/                   ExportDialog, VariationsDialog, SnapshotsDialog, SettingsDialog
    common/                    Modal, Toasts, Logo
  effects/
    registry.ts                Preset definitions, parameter descriptors, shader lookup
    palettes.ts                12 curated palettes + helpers
    factory.ts                 Layer/recipe/project builders
    renderControls.ts          Global composition control descriptors + ranges
    glsl/                      common utilities + one shader per preset + particle shaders
  graphics/
    renderer/ArtRenderer.ts    WebGL renderer: layer runtimes, compositor, bloom, grade, clock, pointer/pulse, playback, export stills, cleanup
    renderer/particleGeometry.ts  Deterministic instanced particle attributes
    renderer/shaders.ts        Backdrop, composite, field template, final pass
    renderer/bridge.ts         UI ↔ active renderer bridge (reset interaction)
    export/offscreen.ts        Shared offscreen renderer: thumbnails, stills, PNG, WebM recording
  features/
    variations/engine.ts       Constrained randomization + local variation strategies
    ai/                        AI store, API client, catalog builder, recipe builder/validator
    presets/thumbnails.ts      Real-render preset thumbnails (memory + sessionStorage cache)
  schemas/recipe.ts            Zod + semantic validation, clamping, sanitization, migration, file parse/export
  state/store.ts               Zustand store: project, recipe history, layers, snapshots, variations, UI, autosave
  storage/db.ts                Dexie IndexedDB repository
  types.ts                     Core typed data model
  utils/                       Seeded RNG, ids, formatting
server/                        Express bridge + OpenCode provider + validation + mock + fake-server dev tooling
tests/                         Vitest unit tests
e2e/                           Playwright specs
scripts/                       One-click launcher, E2E runners, fake OpenCode server, visual QA/screenshot scripts
run-lumaforge.cmd / .command / .sh   Double-click / one-command launchers (Windows, macOS, Linux)
docs/screenshots/              Captured screenshots referenced above
```

**Key engineering decisions**

- The renderer is a plain class, not React state. It is created once per mount and receives store updates via subscription. High-frequency values (playhead clock, smoothed pointer, pulse decay, trail simulation) stay inside the GPU loop; React is only notified ~14×/s for the transport time display and never re-renders layers per frame.
- Layer GPU materials are keyed by layer id + preset; sliders only update uniforms. Removing/replacing layers disposes materials, geometries and runtimes. Renderer disposal releases render targets, composer passes and GL resources; WebGL context loss shows a recoverable overlay and a "Reload renderer" action remounts the canvas.
- Determinism: every procedural structure is derived from the layer's integer seed; seeds are saved. The particle system is stateless and deterministic in time (each trail vertex integrates the flow field analytically from phase 0), so scrubbing, snapshots, thumbnails and exports all reproduce the same frame.
- Rendering when paused is demand-driven (no GPU work when nothing changed); `dt` is clamped to avoid jumps when the tab is hidden.
- All rendering work (compositing, bloom, grading, export) runs in display-referred space with explicit highlight rolloff and dithering, so preview and PNG exports match without colour-management surprises.
- Project documents are pure JSON; no GPU objects or class instances are persisted.

---

## 6. Testing & verification

### Commands

```bash
npm run typecheck                 # client + server TypeScript
npm test                          # Vitest unit tests
npm run build                     # typecheck + production client + compiled server
npm run test:e2e                  # Playwright core studio (8 tests)
npm run test:e2e:ai-mock          # Playwright AI + snapshots with mock provider (4 tests)
npm run test:e2e:opencode-fake    # Playwright real OpenCode provider path vs fake protocol server (2 tests)
```

The e2e runners are self-contained: they start the required dev stack (and fake OpenCode server) if the ports are free, wait until ready, run Playwright, and clean up. Servers already running on the right mode are reused. Playwright is configured to use the locally installed **Google Chrome** channel with software WebGL flags (SwiftShader) so it runs on machines without a GPU; if you don't have Chrome, install Playwright's Chromium (`npx playwright install chromium`) and remove `channel: 'chrome'` in `playwright.config.ts`.

### Unit test coverage (46 tests, 5 files)

- `tests/recipe.test.ts` — registry integrity (9 presets / 4 families, descriptor sanity), recipe building for every preset, strict validation (unknown presets/types/params/blends/palettes rejected), clamping, palette consistency, lock-key filtering, duplicate-id handling, recipe structure limits, project round-trip, legacy migration, malformed files, corrupt snapshot skipping, curated palette ordering.
- `tests/randomize.test.ts` — determinism, lock enforcement (numeric/seed/palette/full-layer), value bounds across all presets, palette consistency, multi-layer independence, four distinct named variations, input immutability.
- `tests/aiValidation.test.ts` — catalog validity, server structural validation (clamping, rejections, locked-parameter stripping, family-change rejection, JSON extraction from fenced/chatty replies), mock provider outputs (create/modify/variations/explain), client recipe building, modify patch isolation and lock preservation.
- `tests/db.test.ts` — IndexedDB repository CRUD ordering and full-document round trip (fake-indexeddb).
- `tests/format.test.ts` — numeric formatting edge cases (e.g. `10` must not become `1`), time codes, seeded RNG properties, palette helpers, slugify.

### Playwright e2e coverage

- **`e2e/studio.spec.ts` (8 tests, normal mode)** — first launch; all 9 presets render and are pairwise visually distinct with zero console/page errors; live controls + numeric entry + reset + locks + Randomize + undo/redo + Variations apply; layer add/blend/opacity/toggle/reorder/duplicate/remove; transport pause/scrub/speed/duration/loop/restart; project rename/edit autosave across reload, export JSON, duplicate, delete with confirmation, auto-regenerate, import, invalid import error, Revert checkpoint; PNG export dimensions verified from PNG headers at 1× (1440×1440) and 2× (2880×1620); quality affects canvas buffer size; settings toggles, guides, pointer pulse changes pixels, panel collapse, fullscreen enter/exit; AI offline states are honest and non-blocking.
- **`e2e/ai-mock.spec.ts` (4 tests, mock bridge)** — create draft preview/discard/regenerate/apply/undo; modify keeps locked values and only edits selected layer; four variation previews + apply, explain and directions replies; snapshot create/rename/compare/exit/apply/restore/persist across reload.
- **`e2e/opencode-real-provider.spec.ts` (2 tests, real provider code + fake protocol server, flaky-first-reply enabled)** — discovery, password-required state, wrong password rejection, correct password, model inventory, JSON repair retry, create → preview → apply → undo with validated layers, modify selected layer, plain-text explain.

### Verification results (actually run in this build environment)

Environment: Windows, Node v25.3.0, npm 11.6.2, headless Google Chrome via Playwright with SwiftShader software WebGL.

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed (0 errors, client + server) |
| `npm test` | Passed — 5 files, **46 / 46 tests** |
| `npm run build` | Passed — Vite client bundle + compiled server |
| `npm start` production smoke (`scripts/check-prod.mjs` → `http://127.0.0.1:8787`) | Passed — HTTP 200, built app loaded, canvas 824×740, `/api/health` ok, AI status honestly "not-running" with no OpenCode server, no console errors |
| One-click launcher (`run-lumaforge.cmd --no-browser`, `node scripts/launch.mjs --no-browser`) | Passed — rebuilt stale sources automatically, skipped install/build when up to date, started the server and served the app + API, reused an already-running instance, fell back to port 8788 when 8787 was occupied by a non-LumaForge server, and `--mock` started the labeled mock provider. The "Node.js missing" message branch in the `.cmd` / `.command` wrappers was code-reviewed but not exercised (Node is installed here) |
| `npm run test:e2e` | Passed — **8 / 8 tests** |
| `npm run test:e2e:ai-mock` | Passed — **4 / 4 tests** |
| `npm run test:e2e:opencode-fake` | Passed — **2 / 2 tests** (with deliberate invalid first reply → repair retry) |
| WebM loop recording check (`scripts/check-webm.mjs`) | Passed — browser supports `MediaRecorder`; recorded a 6 s loop at 1280×1150 and downloaded a valid WebM (EBML magic `1a45dfa3`); only ~36 KB under software rendering because real-time capture drops frames at low FPS |
| Visual QA | All nine presets and key screens inspected as screenshots; several presets were iteratively re-tuned (see git-less history in the shader constants): Chromatic Current redesigned twice, Liquid Silk de-crumpled, Nebula Bloom core contained, Tidal/Kaleido/Organic exposure corrected after first renders were washed out |

### Visual QA notes

- Screenshots of all presets, Variations, Layers, Export, Snapshots, Settings, AI draft and Fullscreen were captured at 1440×900 and 1280×720 (`docs/screenshots/`, plus working captures in the git-ignored `e2e-artifacts/`). The 1280×720 layout was verified for no horizontal overflow (`scripts/check-1280.mjs`).
- Because rendering was only available through headless software WebGL in this environment, **frame rate on real GPU hardware was not benchmarked**; the 60 FPS target is addressed by design (quality tiers, DPR caps, demand-driven paused rendering, no per-frame React state) but should be treated as unmeasured on your hardware.

---

## 7. Known limitations & intentionally deferred items

- **Keyframes** for timeline parameters are not implemented (explicitly optional for v1; the timeline/transport is complete).
- **Organic Cells** is a deterministic Voronoi/cellular membrane shader, not a full ping-pong reaction–diffusion PDE simulation; this is stated in Settings → About and in the preset description.
- **WebGPU** is not implemented; rendering uses Three.js `WebGLRenderer` (WebGL 2) deliberately.
- **Real OpenCode connectivity** was verified against a protocol-compatible fake server, not a real OpenCode installation. Protocol drift in future OpenCode server versions is possible; the bridge reports HTTP/auth/model errors clearly rather than faking success.
- **AI Variations mode** and **AI draft preview/discard/regenerate** were exercised with the mock provider; Create/Modify/Explain were exercised through the real provider path against the fake server. Real-model behaviour depends on the selected model and its instruction-following.
- **Performance** on hardware GPUs was not measured (software WebGL only in this environment).
- **Layer reordering** uses accessible up/down buttons; drag-and-drop reordering is not implemented.
- **WebM recording** is video-only, real-time and labeled experimental; there is no audio and no frame-exact offline encoding. PNG export is the precision path.
- **Transparent background export** is not supported or claimed.
- **No audio reactivity, node graph editor, cloud sync, accounts, or multi-user collaboration** (out of scope for v1).
- **Desktop-first layout**: verified at 1440×900 and 1280×720; phone layouts are not a target.
- **GPU-dependent limits**: export dims are capped at 4096 px on the long side (2× is disabled with an explanation if an aspect would exceed it).
- **Playwright** uses the installed Chrome channel with software WebGL flags; without Chrome, adjust `playwright.config.ts` as noted above.
- **Undo history** covers recipe edits (layers, params, composition, preset/variation/AI/snapshot applies); project-level actions (rename, duplicate, delete, snapshot metadata) are not in the recipe undo stack.

---

## 8. Determinism, seeds & file format notes

- Each layer stores an integer seed (0–999,999) and its own typed parameters. The same recipe + seed reproduces the same procedural composition; only the playhead/animation time differs.
- `EffectRecipe` = `{ schemaVersion: 1, title, description?, basePresetId?, canvas: { aspectRatio, backgroundColor }, render: RenderSettings, layers: EffectLayer[], animation: { playing, speed, durationSeconds, normalizedTime, loop } }`.
- `EffectLayer` = `{ id, type, presetId, name, enabled, opacity, blendMode, seed, params, lockedParams }`.
- `ArtProject` = `{ schemaVersion: 1, id, name, createdAt, updatedAt, basePresetId, recipe, snapshots: ArtSnapshot[] }`.
- Exported project files wrap this as `{ format: 'lumaforge.project', exportVersion: 1, exportedAt, app: 'LumaForge', project }`; import accepts either the wrapper or a bare project object and runs migration + validation.
- Animation time is normalized `0..1` over `durationSeconds`; shader motion uses `phase * TAU` with circular noise offsets and integer cycles so each loop is seamless.

---

## 9. Credits & licences

- Built with React, TypeScript, Vite, Three.js, Zustand, Zod, Dexie, Express, lucide-react, `@opencode-ai/sdk`.
- Fonts: Inter Variable and JetBrains Mono Variable via Fontsource (SIL Open Font License).
- All shaders, presets, art direction and UI code in this repository were written for LumaForge.

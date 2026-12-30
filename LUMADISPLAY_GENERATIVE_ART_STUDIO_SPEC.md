# lumadisplay — Generative Visual Art Studio
## Product specification and one-shot implementation brief

**Document purpose:** Give this file to an OpenCode coding agent as the product brief, technical direction, implementation plan, and acceptance test.  
**Working product name:** lumadisplay  
**Product category:** Desktop-first generative visual art playground  
**Primary goal:** Help one person create, explore, modify, combine, animate, and export visually compelling procedural artwork in real time.  
**Important product principle:** This is a creative instrument, not a productivity dashboard and not a prompt-only AI image generator.

---

# PART I — INSTRUCTIONS TO THE CODING AGENT

## 0. Your mission

Build a polished, working first version of **lumadisplay**, a desktop-first generative visual art studio. The user should be able to open the application, immediately see a beautiful animated procedural artwork, explore a curated preset library, modify the artwork through meaningful controls, create controlled variations, combine visual layers, save projects, and export still images.

The application must be genuinely functional. Do not deliver a static mockup, a dashboard full of nonfunctional buttons, or a single shader dressed up as many presets. The graphics must render in real time and the controls must visibly affect the result.

The user is using OpenCode with cost-effective models. Do not depend on the coding model having exceptional visual taste. Implement the art direction and visual systems described below deliberately. Prefer reusable, well-tested graphics building blocks over asking the model to invent arbitrary shader code for every effect.

## 1. Working rules

1. **Inspect the repository first.** Preserve any useful existing structure and conventions. If the repository is empty, create the application from scratch using the stack below.
2. **Implement, don't just plan.** Do not stop after creating a project skeleton, a design document, or a list of TODOs. Build the runnable product.
3. **Prioritize the actual artwork.** The rendered canvas is the hero of the application. Do not spend most of the effort on panels while leaving the visual output generic or weak.
4. **No fake functionality.** Every visible primary control must work. Remove or clearly label anything that cannot be implemented in this version.
5. **No arbitrary shader execution from AI prompts.** AI-generated output must be a validated, typed visual recipe that selects approved effect families and parameters. Do not `eval`, execute, or compile arbitrary code returned by a model.
6. **Keep the app usable without AI.** All presets, editing, randomization, composition, saving, and exporting must work if OpenCode is unavailable or not configured.
7. **Use deterministic seeds.** A saved recipe and seed should reproduce the same procedural composition, aside from time-dependent animation.
8. **Persist projects safely.** Do not make the running renderer's in-memory objects the only source of project state. Serialize the recipe/configuration and rebuild the render graph from it.
9. **Validate continuously.** Install dependencies, run type checking, linting if configured, tests, and a production build. Fix errors before finishing.
10. **Do not ask the user questions.** Make the decisions in this brief. Where a detail is unspecified, choose the simplest robust implementation consistent with the product direction.

## 2. Definition of done

The first version is complete only when all of the following are true:

- The app starts locally using documented commands.
- It opens directly into a polished studio with a moving artwork visible immediately.
- At least **8 distinct presets** work, and they use at least **4 genuinely different procedural visual systems** (not merely different colors on one shader).
- The user can change parameters with sliders, color controls, toggles, selects, and numeric inputs; the artwork updates immediately.
- The user can randomize a new variation while preserving locked parameters.
- The user can combine, reorder, enable/disable, duplicate, and remove visual layers.
- The user can pause, resume, scrub the animation time, and change playback speed.
- The user can save, rename, duplicate, reopen, import, and export a project.
- The user can export a high-resolution PNG of the current composition.
- The UI includes a working fullscreen preview mode.
- The app remains understandable and attractive at a typical desktop resolution of 1440 × 900 and remains usable at 1280 × 720.
- If OpenCode is unavailable, the rest of the app still works and the AI area explains how to connect it.
- There are no dead primary buttons, uncaught runtime errors, or obvious console errors during normal use.

---

# PART II — PRODUCT DESIGN

## 3. Product vision

lumadisplay is a playground for creating beautiful, strange, atmospheric, hypnotic, and expressive digital visuals. It should feel like a blend of a generative art instrument, a motion-design tool, and a shader playground.

The user is not expected to know GLSL, mathematics, or graphics programming. They should be able to start with a preset, make intuitive adjustments, discover surprising combinations, and gradually develop their own visual language.

AI is a creative collaborator, not the application itself. It helps translate visual intent into an editable recipe, suggests variations, and explains how an effect is constructed. The user remains in control of the creative result.

### Core user loop

1. Open a preset or start from a blank composition.
2. See an attractive animated result immediately.
3. Adjust parameters and interact with the canvas.
4. Generate variations, lock favorite parameters, and combine layers.
5. Save promising directions as projects or snapshots.
6. Ask the AI for a new visual direction or a targeted edit (optional).
7. Export a still image or animated capture.
8. Repeat and experiment.

### Product values

- **Visually rewarding:** The default state should already look intentional and beautiful.
- **Playful:** Make it easy to experiment and get surprising outcomes.
- **Tactile:** Controls should feel immediate and responsive.
- **Legible:** Users should understand what a layer does and what a parameter changes.
- **Non-destructive:** Make versions, undo, duplicate, and revert easy.
- **Technically honest:** Label experimental features and show clear errors rather than pretending something succeeded.

## 4. Visual identity and art direction

### Application chrome

Use a dark, gallery-like interface that feels like professional creative software rather than a generic SaaS admin template.

Suggested palette (adjust slightly for contrast and harmony):

- Main background: `#0B0B10`
- Main panels: `#12121A`
- Raised panels: `#191923`
- Borders/dividers: `#2A2A36`
- Primary text: `#F2F0F7`
- Secondary text: `#A5A2B2`
- Muted text: `#777486`
- Accent violet: `#A78BFA`
- Accent cyan: `#6DD6E8`
- Accent warm highlight: `#F3B87A`
- Success: `#79D6A3`
- Warning: `#E9BC72`

Use a clean sans-serif typeface (Inter, Geist, or a similar locally available/system fallback) and a restrained monospace face for numeric values, seeds, and technical metadata. Use consistent spacing, compact labels, clear focus states, and subtle transitions. Avoid excessive glassmorphism, gratuitous gradients in the UI, oversized rounded cards, and decorative elements that compete with the artwork.

### Overall composition

Desktop-first, default target 1440 × 900. The artwork should occupy approximately 65–75% of the usable window. Panels should be compact and collapsible.

Recommended layout:

- **Top bar:** logo/name, project title, save status, undo/redo, export, settings, fullscreen.
- **Left rail/panel (approx. 230 px):** preset library, search, categories, favorites, saved projects.
- **Center canvas:** large real-time artwork preview on a deep neutral background.
- **Right inspector (approx. 300 px):** tabs for `Controls`, `Layers`, and `AI`; controls depend on selected layer/preset.
- **Bottom transport strip:** play/pause, time scrubber, playback speed, elapsed/loop time, randomize, snapshot.

Allow left and right panels to collapse to maximize the canvas. Fullscreen mode must hide all editor chrome except a small exit control; optional minimal playback controls may fade in on pointer movement.

### Canvas presentation

- Canvas should feel like a gallery display: large, clean, no visible default borders.
- Avoid a checkerboard or empty black canvas as the initial view.
- Provide optional safe guides/grid only when explicitly enabled.
- Show a subtle overlay for pointer interaction only when useful.
- Use high-quality color handling, proper output color space, restrained bloom, and an intentional palette.
- The preview must not look washed out, excessively noisy, overexposed, or like a default shader tutorial.

## 5. Main application areas

### 5.1 Preset library

Create a curated library with thumbnails, names, one-line descriptions, and category filters. Selecting a preset loads its full recipe, seed, layers, and parameter defaults.

Required presets:

1. **Chromatic Current** — luminous flowing ribbons or streamlines following a layered curl/noise field. Deep indigo, violet, and cyan palette. Movement should feel fluid and elegant.
2. **Liquid Silk** — glossy, folded, liquid-like procedural surfaces/fields with multi-scale domain warping and smooth specular-style highlights. Warm and cool palette variants.
3. **Nebula Bloom** — layered cloud-like procedural volumes/fields with luminous cores, fine star/particle accents, and rich color gradients. Do not just add random dots to a noise field; create layered depth and composition.
4. **Tidal Interference** — elegant wave interference patterns with rings, caustic-like crossings, and controllable symmetry. High visual clarity and good still-frame potential.
5. **Topographic Reverie** — flowing contour lines, elevation-like bands, and organic terrain patterns, with adjustable line density, smoothness, palette, and distortion.
6. **Particle Constellation** — a real particle system with many points moving through a deterministic vector field, with trails, attraction/repulsion, glow, and pointer interaction.
7. **Kaleido Bloom** — radially mirrored, evolving geometric forms with adjustable symmetry count, angular offset, color cycling, and layered distortion.
8. **Organic Cells** — organic branching/cellular patterns using a reaction-diffusion-like or equivalent iterative procedural technique. If full ping-pong reaction diffusion is not reliable in the target environment, implement a convincing deterministic cellular/organic shader instead and label the technique accurately.

At least four distinct implementation families must exist:

- Procedural fragment-shader fields (domain warping, layered noise, ridges/contours, fractal-like fields).
- Particle/point rendering with time-dependent movement and interaction.
- Wave/interference/polar-coordinate pattern generation.
- An iterative or cellular organic pattern system.

Presets must vary in geometry/algorithm, composition, motion, and parameter model, not just palette.

Categories can include `Flow`, `Fluid`, `Geometry`, `Particles`, `Organic`, and `Patterns`.

### 5.2 Controls inspector

Controls must be generated from each effect's typed parameter schema rather than hardcoded separately for every panel.

Support these control types:

- Slider with min/max/step and live value.
- Numeric input.
- Color picker with hex value.
- Color palette/gradient editor (a small practical version is sufficient: 2–5 color stops).
- Toggle.
- Select/dropdown.
- Seed field with generate-new-seed action.
- Reset control per parameter and reset-all action.

Control behavior:

- Changes update the render in real time (debounce only expensive operations).
- Show units or meaningful labels where appropriate.
- Include tooltips/help text for less obvious parameters.
- Numeric entry should be possible for precision.
- Each parameter should have a lock toggle for variation generation.
- Provide a clear distinction between global composition controls and selected-layer controls.

Suggested universal controls:

- Animation speed.
- Overall intensity.
- Color palette.
- Scale/zoom.
- Contrast.
- Glow/bloom amount.
- Distortion amount.
- Seed.

### 5.3 Layer/composition system

A composition contains an ordered list of layers. Each layer has an ID, type, enabled state, opacity/blend settings where supported, parameters, and its own deterministic seed.

Minimum layer types:

- Procedural field.
- Particle layer.
- Pattern/geometry layer.
- Color treatment/post effect (where supported).

Users can:

- Add a layer from a small layer-type menu.
- Reorder layers (drag and drop or up/down controls).
- Enable/disable a layer.
- Duplicate a layer.
- Remove a layer.
- Select a layer to edit its parameters.
- Adjust layer opacity and blend mode for supported layer combinations.

Minimum supported blend modes: `normal`, `add`, `screen`, and `multiply`. If a mode is not meaningful for a particular rendering path, hide or disable it rather than faking it.

Keep composition graph simple for v1. Do not build a complex node editor in the first version. A clear layer stack is enough. Architect the layer model so a node graph could be added later.

### 5.4 Variations and discovery

Variation generation is a central creative feature, not a secondary button.

Provide:

- `Randomize`: create a new variation from the current composition.
- `Variations`: generate a grid of 4 thumbnails/variants by changing unlocked parameters and/or seeds.
- `Lock`: keep selected parameters fixed while varying the rest.
- `Revert`: return to the last saved/committed state.
- `Snapshot`: save the current result as a named version inside the project.
- `Compare`: allow quick A/B comparison between the current result and a snapshot or variation.

Randomization must be constrained and aesthetically biased. Do not choose completely arbitrary values from the entire numeric range. Use sensible parameter ranges, curated palette sets, and mutation strengths appropriate to each effect family. The result should usually remain visually coherent.

### 5.5 Timeline and animation transport

Implement a simple timeline/transport, not a full nonlinear video editor.

Required:

- Play/pause.
- Scrub current normalized time from 0 to 1 (or a clear loop duration).
- Set animation speed (e.g. 0.25×, 0.5×, 1×, 2×, 4×).
- Set loop duration or speed in a clear way.
- Restart animation from the beginning.
- Freeze a frame for still-image export.

Preferred if practical:

- Basic keyframes for a small subset of universal parameters (e.g. intensity, palette blend, scale, distortion). Keep the implementation simple and deterministic.

Do not delay the core visual experience to implement a sophisticated timeline. If keyframes are too large for the first pass, implement transport and leave keyframe animation explicitly for v1.1.

### 5.6 Canvas interaction

- Pointer movement may influence flow fields, particles, distortion, or attractor positions when the active preset supports it.
- Clicking/tapping the canvas can emit a pulse or create a temporary attractor in supported presets.
- Provide an interaction toggle so the user can decide whether the pointer affects the artwork.
- Provide a `recenter/reset interaction` action.
- Interaction should feel intentional and not make the artwork uncontrollably chaotic.

### 5.7 Project management and persistence

A project stores:

- Project ID, name, created/modified timestamps.
- Schema version.
- Canvas settings and aspect ratio.
- Ordered composition layers and typed parameters.
- Seeds.
- Timeline/transport settings.
- Selected preset/base composition metadata.
- Snapshots/variation metadata where feasible.

Required operations:

- Autosave current project after a short debounce.
- Explicit Save indicator/status.
- New project.
- Rename project.
- Duplicate project.
- Open recent project.
- Delete project with confirmation.
- Export project as JSON file.
- Import project JSON with validation and schema migration where possible.
- Provide at least one starter project on first launch.

Use IndexedDB for browser-side project storage (a small wrapper/library is fine). Do not rely solely on localStorage for full project documents. Project JSON export/import is required as a portable backup.

### 5.8 Export

Required:

- Export current frame to PNG at native canvas size.
- Export at 2× resolution when supported without exceeding safe GPU limits.
- Let the user select an aspect ratio/preset such as current, square, 16:9, and 9:16 for export. The preview may use the current viewport; export should render to the selected target dimensions.
- Use a clean export with no editor UI, cursor, handles, or overlays.
- Show progress and errors for export operations.

Preferred:

- Record a short animated loop to WebM using MediaRecorder where browser support permits.
- If recording is unsupported, explain this and keep PNG export working.

Do not claim transparent-background export unless it is actually supported by the selected renderer/effect stack.

---

# PART III — AI AS CREATIVE COLLABORATOR

## 6. AI assistant purpose

AI should help the user express visual intent and explore options, not write unreviewed graphics code on every prompt.

The AI panel should support:

1. **Create from description:** "Make a slow aurora-like field of luminous ribbons, mostly teal and violet, with a quiet dark center."
2. **Modify selection:** "Make the motion slower and more delicate, but keep the current palette."
3. **Suggest variations:** "Give me four more organic versions of this, with different symmetry and density."
4. **Explain:** "Explain which layers create the glow and how the flow field works."
5. **Creative direction:** "Suggest three directions that would make this feel more cinematic without making it brighter."

### 6.1 AI must produce typed visual recipes

AI output must be JSON matching a strict application-defined schema. The model may only choose from approved effect types, blend modes, and known parameter names. Validate every generated recipe before applying it.

Example conceptual recipe (adapt to the final TypeScript schema):

```json
{
  "schemaVersion": 1,
  "title": "Violet Tidal Silk",
  "description": "Slow, flowing ribbons with a quiet luminous center.",
  "layers": [
    {
      "type": "proceduralField",
      "preset": "liquidSilk",
      "enabled": true,
      "seed": 18372,
      "opacity": 1,
      "blendMode": "normal",
      "params": {
        "scale": 1.25,
        "distortion": 0.42,
        "speed": 0.18,
        "detail": 4,
        "paletteId": "violet-teal"
      }
    }
  ]
}
```

The actual schema must be defined in code, with strict validation and sensible defaults. Clamp numeric values to allowed ranges. Reject unknown effect types, parameter names, and blend modes. If a response is invalid, show a useful error and offer retry; never silently apply a partial malformed response.

### 6.2 AI application behavior

- AI-generated changes appear as a **preview/draft** first.
- User explicitly chooses `Apply`, `Discard`, or `Try again`.
- Preserve the previous state for undo.
- For modification prompts, keep locked parameters and explicitly stated constraints intact.
- Do not let the AI replace the entire composition when the user requests a small targeted change.
- Provide a visible model/connection status and a clear loading/cancel state.
- Include a short privacy note explaining that prompts and relevant recipe context are sent to the configured OpenCode model provider.

### 6.3 OpenCode integration

Implement this as an optional local integration. The app must remain useful without it.

Preferred integration path:

- Use the official OpenCode JavaScript client/service APIs where practical, rather than inventing a proprietary protocol.
- The Node-side bridge should attempt to discover an already-running local OpenCode service using the supported client service discovery mechanism.
- If no service is discoverable, show instructions to start a local OpenCode server (for example `opencode serve`) and let the user configure the local server URL/password if required.
- Keep all authentication and service communication on the local Node/server side. Never expose API keys/passwords in browser JavaScript or logs.
- Use the server's model/session API to submit a short structured generation request and retrieve the finished answer. Follow the installed SDK types and current official docs; do not guess endpoint payloads.
- Allow model selection from the models available through the connected OpenCode server if the SDK/API exposes that inventory. Otherwise let the user enter/select a model ID manually and report failures clearly.
- Include a timeout, cancel behavior if supported, clear error states, and a `Test connection` action.

Alternative integration path only if local service discovery is not practical:

- Support a server-side OpenCode inference API configuration with a base URL and API key provided through environment variables or a protected settings mechanism.
- For OpenCode Go, current official documentation uses the Go inference base URL `https://opencode.ai/inference/go`; Go requests require a stable `x-opencode-session` header. Do not put keys in frontend code.
- Do not silently use a generic third-party API endpoint or ask users to paste their key into a browser-local setting that is stored in plain project JSON.

The coding agent must document precisely which integration path is implemented and how to configure it. If integration cannot be completed in this environment, implement the provider interface, mock provider for development, settings UI, and clear setup instructions—do not fake successful AI responses.

### 6.4 AI provider abstraction

Create an interface similar to:

```ts
interface CreativeAssistantProvider {
  getStatus(): Promise<ProviderStatus>;
  listModels(): Promise<ModelOption[]>;
  generateRecipe(input: GenerateRecipeInput): Promise<EffectRecipe>;
  explainComposition(input: ExplainInput): Promise<string>;
}
```

Keep the UI independent from a specific OpenCode API implementation. This makes it possible to add another provider later without changing the visual editor.

---

# PART IV — GRAPHICS AND TECHNICAL ARCHITECTURE

## 7. Recommended stack

Use this stack unless the repository already has a good established equivalent:

- **Frontend:** React + TypeScript + Vite.
- **Graphics:** Three.js using `WebGLRenderer` and custom GLSL shaders for the first version.
- **Post-processing:** Three.js `EffectComposer` pipeline with a restrained bloom pass and any additional effects that are genuinely useful and stable.
- **State:** Zustand or an equally lightweight typed state solution.
- **Validation:** Zod (or equivalent runtime schema validation) for recipes, imported projects, and AI output.
- **Persistence:** IndexedDB, optionally via Dexie.
- **Server/bridge:** Small Node.js service for the OpenCode client integration and any local APIs that must not run in the browser.
- **Testing:** Vitest for pure logic and Playwright for at least a basic app smoke test if feasible.

Do not introduce a large backend, authentication system, cloud database, account system, or multi-user features. This is a personal local creative tool.

### Renderer choice

For v1, prefer Three.js `WebGLRenderer` with GLSL `ShaderMaterial`/`RawShaderMaterial` where appropriate. This is the lower-risk choice for a shader-heavy first version and has a straightforward `EffectComposer` post-processing pipeline.

Keep the graphics engine behind a small renderer/composition interface so a WebGPU/TSL path can be investigated later. Do not attempt to support both renderer backends in v1. Three.js documents `WebGPURenderer` as a universal renderer with a WebGL 2 fallback, but its API and shader/post-processing model differ: custom `ShaderMaterial` and the older `EffectComposer` path are not supported in the same way. Avoid mixing the two approaches in this first build.

### App structure (suggested)

```text
src/
  app/
    App.tsx
    routes-or-view-state.ts
  components/
    layout/
    library/
    inspector/
    timeline/
    dialogs/
    common/
  graphics/
    renderer/
    scene/
    layers/
    effects/
      procedural-field/
      particles/
      wave-patterns/
      organic-patterns/
    shaders/
    postprocessing/
    export/
  features/
    projects/
    variations/
    snapshots/
    ai/
  state/
  schemas/
  storage/
  types/
  utils/
server/
  index.ts
  opencode/
    provider.ts
    service-discovery.ts
    routes.ts
```

Treat this as a guide, not a requirement to create empty folders. Keep related logic cohesive and avoid needless abstraction.

## 8. Graphics quality requirements

The artwork is the product. Make time for shader tuning and visual inspection.

### Rendering requirements

- Correct resize handling and device pixel ratio cap (start around 1.5–2.0; adapt for performance).
- Stable animation loop and cleanup/disposal of GPU resources.
- Use `requestAnimationFrame`/Three.js animation loop appropriately; pause or throttle when the document is hidden.
- Use seeded procedural randomness.
- Prefer shader/GPU calculations for large particle counts and full-screen procedural fields.
- Avoid creating thousands of independent React components or per-particle DOM elements.
- Provide a quality setting: `Low`, `Balanced`, `High`. Adjust render scale, particle count, and expensive post-processing accordingly.
- Target smooth 60 FPS on a reasonable desktop GPU at balanced settings; degrade gracefully on weaker hardware.
- Never let one effect allocate unbounded GPU memory or cause runaway render-target creation.
- Dispose render targets, materials, geometries, event listeners, and animation loops on unmount or project changes.
- Handle WebGL context loss with a useful recovery message where practical.

### Visual quality requirements

- Each preset must have a distinct silhouette/composition and movement character.
- Provide intentional color palettes, including a small library of curated palettes rather than arbitrary random RGB values.
- Use contrast and negative space; do not fill every pixel with noise.
- Bloom should enhance highlights rather than wash out the image.
- Add subtle dithering/noise where useful to reduce visible banding in gradients.
- Include an option to reduce/disable bloom and heavy post-processing.
- The default preset should be exceptional enough to function as the app's first impression.
- Ensure each preset looks good both in motion and as a still frame.

### Visual quality validation

Before declaring done, run the app and inspect the actual rendered canvas at desktop size. If Playwright screenshot capture is available, take screenshots of at least four presets. Improve any result that appears generic, flat, repetitive, washed out, broken, or visually indistinguishable from another preset.

Do not claim a visual QA step was performed if it was not possible.

## 9. Core typed data model

Define and validate explicit types. Use stable IDs for layers and projects. Suggested conceptual types:

```ts
type EffectType =
  | 'proceduralField'
  | 'particleField'
  | 'wavePattern'
  | 'organicPattern';

type BlendMode = 'normal' | 'add' | 'screen' | 'multiply';

interface EffectLayer {
  id: string;
  type: EffectType;
  presetId: string;
  name: string;
  enabled: boolean;
  opacity: number;
  blendMode: BlendMode;
  seed: number;
  params: Record<string, number | boolean | string | string[]>;
  lockedParams: string[];
}

interface EffectRecipe {
  schemaVersion: number;
  title: string;
  description?: string;
  canvas: {
    aspectRatio: 'viewport' | '16:9' | '1:1' | '9:16';
    backgroundColor: string;
  };
  layers: EffectLayer[];
  animation: {
    playing: boolean;
    speed: number;
    durationSeconds: number;
    normalizedTime: number;
    loop: boolean;
  };
}

interface ArtProject {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  recipe: EffectRecipe;
  snapshots: ArtSnapshot[];
}
```

Implement migration/validation for imported project JSON. Never trust imported project data or AI output. Clamp all numeric values and reject unsupported types.

## 10. Parameter schema system

Each effect preset must define a typed descriptor list to drive the inspector. Example:

```ts
interface ParameterDescriptor {
  key: string;
  label: string;
  description?: string;
  type: 'number' | 'boolean' | 'color' | 'select' | 'palette';
  min?: number;
  max?: number;
  step?: number;
  defaultValue: unknown;
  options?: { label: string; value: string }[];
  group?: string;
  animatable?: boolean;
}
```

The parameter renderer should be generic. Avoid duplicating form markup in each effect. The renderer must still allow custom control groups or advanced controls where an effect needs them.

---

# PART V — IMPLEMENTATION PLAN

## 11. Build order

Implement in this order. A fully working version of each layer is more important than implementing every stretch feature superficially.

### Phase 1 — App shell and immediate visual payoff

- Create React/Vite/TypeScript app if needed.
- Build the dark creative-studio layout.
- Create the Three.js renderer component and responsive canvas.
- Load a polished default artwork immediately.
- Add proper resize, cleanup, and render loop handling.
- Add top bar, left library, right inspector shell, and bottom transport.

**Gate:** The app opens and already looks like a real creative application with a beautiful moving canvas.

### Phase 2 — Procedural effect engine and presets

- Implement shared shader utilities: seeded hash/random, noise, domain warping, palette interpolation, contour/threshold helpers, color grading.
- Implement the four visual systems: procedural fields, particles, wave patterns, and organic/cellular patterns.
- Build the eight required presets with genuinely distinct output.
- Add quality levels and pointer interaction for compatible effects.

**Gate:** All eight presets render, animate, and look recognizably different.

### Phase 3 — Editing, layers, and variations

- Implement typed effect parameter descriptors.
- Build generic parameter controls.
- Add layer stack, reorder, toggle, duplicate, delete, opacity and supported blend modes.
- Add constrained randomization, locked parameters, four-variant view, snapshots, undo/redo.

**Gate:** A user can create a meaningfully new composition without editing source code.

### Phase 4 — Timeline, projects, and export

- Add play/pause, scrub, playback speed, loop, and still-frame freeze.
- Implement IndexedDB project persistence.
- Add new/open/rename/duplicate/delete and recent projects.
- Add JSON import/export and project validation.
- Add PNG export at native and 2× output where safe.
- Add WebM loop capture only if reliable after PNG export is complete.

**Gate:** The user can save work, close/reopen the app, and recover the same composition and seed.

### Phase 5 — OpenCode creative assistant

- Implement the provider interface and local OpenCode bridge.
- Add connection status, model selection if available, test connection, and configuration help.
- Implement prompt-to-recipe generation, targeted modification, explanation, preview/apply/discard.
- Validate all returned JSON with the same strict schema used for project imports.
- Test graceful behavior with OpenCode disconnected.

**Gate:** The app remains fully useful without AI, and AI can create/modify real compositions when connected.

### Phase 6 — Polish and verification

- Inspect the real app and rendered visuals.
- Improve spacing, typography, labels, control behavior, empty/loading/error states.
- Verify every primary interaction.
- Run tests, typecheck, lint, production build.
- Fix runtime warnings and obvious performance problems.
- Write a clear README with setup, usage, AI connection, and limitations.

---

# PART VI — ACCEPTANCE TESTS

## 12. Functional test checklist

### First launch

- [ ] App starts with a non-empty polished animated composition.
- [ ] No mandatory sign-in or AI setup is required to use the app.
- [ ] The user can find presets without reading documentation.

### Presets and graphics

- [ ] All eight presets load without errors.
- [ ] At least four different algorithms/systems are used.
- [ ] Presets have visibly different structure and motion.
- [ ] Changing seed changes the procedural output reproducibly.
- [ ] Pause stops time-dependent animation.
- [ ] Resume continues animation.
- [ ] Pointer interaction can be enabled/disabled.
- [ ] Quality setting changes actual render cost/quality.

### Editing

- [ ] Sliders and color controls change the visible artwork immediately.
- [ ] Numeric values can be entered directly.
- [ ] Individual parameters can be locked.
- [ ] Randomize respects locked parameters.
- [ ] Four variations can be generated and one can be selected.
- [ ] Layer enable/disable, duplicate, delete, and reorder work.
- [ ] Undo/redo works for common edit operations.

### Projects

- [ ] Project autosaves after edits.
- [ ] Project survives page reload/application restart.
- [ ] Rename and duplicate work.
- [ ] JSON project export/import works.
- [ ] Invalid or unsupported project files produce a clear error without crashing.

### Export

- [ ] PNG export matches the visible composition and contains no editor UI.
- [ ] 2× export works for supported sizes or is disabled with an explanation.
- [ ] Export errors are surfaced to the user.

### AI

- [ ] Disconnected state is clear and non-blocking.
- [ ] Test connection reports success/failure truthfully.
- [ ] Prompt-generated recipes are validated before use.
- [ ] Generated changes are previewed before applying.
- [ ] Invalid AI output cannot crash the renderer or corrupt a project.
- [ ] No API keys or passwords are exposed in frontend bundles or project files.

### Engineering

- [ ] TypeScript typecheck passes.
- [ ] Production build passes.
- [ ] Core recipe/validation/randomization logic has tests.
- [ ] No obvious console errors during the main workflow.
- [ ] GPU resources and event listeners are cleaned up when switching projects/presets.

---

# PART VII — OUT OF SCOPE FOR V1

Do not spend the one-shot build trying to implement these unless the core experience is already excellent:

- Full 3D scene editor or Blender replacement.
- Complex node graph editor.
- Arbitrary AI-generated GLSL execution.
- Real physical fluid simulation or computationally expensive smoke simulation.
- Full video editing suite.
- Multi-user collaboration, cloud sync, accounts, or public community gallery.
- Plugin marketplace.
- Mobile-first editing interface.
- Full audio-reactive analysis and audio timeline (can be v1.1).
- Advanced keyframe animation curves (basic transport is enough for v1).
- Guaranteed transparent export through every effect stack.

These can become later experiments once the core creative loop is enjoyable.

---

# PART VIII — IMPORTANT IMPLEMENTATION NOTES

## 13. Avoid common failure modes

- Do not make eight presets that are actually the same noise shader with eight different palettes.
- Do not build a complex panel system before getting one stunning visual result.
- Do not put the entire rendering engine in a React component that reinitializes on every state change.
- Do not rebuild GPU resources every time a slider moves if uniforms can be updated instead.
- Do not use React state for every animation frame; keep high-frequency animation state inside the graphics loop.
- Do not tie saved projects to transient GPU objects.
- Do not let AI overwrite the current composition without preview and undo.
- Do not use model output as executable JavaScript or GLSL.
- Do not overuse bloom, chromatic aberration, noise, and glow as substitutes for good composition.
- Do not claim WebGPU support unless it is actually implemented and tested.
- Do not leave an attractive screenshot as a substitute for working interactivity.

## 14. Suggested initial experience

On first launch, load **Chromatic Current** or a carefully tuned **Liquid Silk** composition, with a distinctive teal/violet palette, dark negative space, delicate motion, and restrained bloom. The artwork should feel calm, premium, and alive rather than noisy or aggressively saturated.

The user should immediately discover:

- selecting a different preset;
- dragging a control to change the artwork;
- clicking `Variations` to explore several directions;
- opening `Layers` to understand the composition;
- entering a natural-language request in the AI panel (when connected);
- pressing fullscreen to enjoy the result without editor chrome.

## 15. Final delivery requirements

At completion, provide:

1. A concise summary of what was implemented.
2. Exact commands to install, run, test, and build the app.
3. The actual list of presets and supported effect systems.
4. Whether OpenCode integration is working, and exact connection/setup steps.
5. Any features intentionally deferred or incomplete.
6. Confirmation of which verification commands were run and their real outcomes.

Be honest about incomplete features. Do not claim visual inspection, tests, or OpenCode connectivity unless they were actually verified.

---

# PART IX — REFERENCE DOCUMENTATION

Use current official docs and package types; do not rely on outdated examples.

- Three.js WebGL renderer: https://threejs.org/docs/pages/WebGLRenderer.html
- Three.js post-processing overview: https://threejs.org/manual/pages/post-processing.html
- Three.js EffectComposer: https://threejs.org/docs/pages/EffectComposer.html
- Three.js WebGPU renderer overview (future direction; not required for v1): https://threejs.org/manual/pages/webgpurenderer.html
- Three.js WebGPU post-processing (future direction; not required for v1): https://threejs.org/manual/pages/webgpu-postprocessing.html
- OpenCode CLI/server commands: https://opencode.ai/docs/cli/commands/
- OpenCode local web/server setup: https://opencode.ai/docs/cli/web/
- OpenCode JavaScript client: https://opencode.ai/docs/build/client/
- OpenCode API reference: https://opencode.ai/docs/build/api/
- OpenCode model configuration: https://opencode.ai/docs/models/

**Technical note:** Three.js currently documents WebGLRenderer as the maintained WebGL 2 renderer. WebGPURenderer is the forward-looking renderer and can fall back to WebGL 2, but it uses a different shader and post-processing approach. For this shader-heavy v1, use WebGLRenderer and EffectComposer deliberately, then consider a WebGPU/TSL migration as a separate task.

**OpenCode note:** OpenCode can run a local API server (`opencode serve`) and provides a JavaScript client/service integration. Discover and use the installed/current official client types where practical. The local server may require configuration/authentication depending on how it is started. Never assume a fixed local port or unauthenticated access without checking the actual service.

---

# END OF SPECIFICATION

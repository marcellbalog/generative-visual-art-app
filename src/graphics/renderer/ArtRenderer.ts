import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import type { AudioReactionStyle, EffectLayer, EffectRecipe, ParamValue, PreviewQuality, RenderSettings } from '../../types'
import { GLSL_COMMON, FULLSCREEN_VERT } from '../../effects/glsl/common'
import { HAZE_FRAG, PARTICLE_FRAG, PARTICLE_VERT } from '../../effects/glsl/particle'
import { STELLAR_FRAG, STELLAR_HAZE_FRAG, STELLAR_VERT } from '../../effects/glsl/stellarMaelstrom'
import { SNOW_FRAG, SNOW_HAZE_FRAG, SNOW_VERT } from '../../effects/glsl/snowfall'
import { getPreset, getPresetShader, requirePreset } from '../../effects/registry'
import { buildParticleGeometry } from './particleGeometry'
import { clamp } from '../../utils/rng'
import { audioBus, scaleAudioFrame, ZERO_AUDIO_FRAME, type AudioFrame } from '../../features/audio/audioBus'
import { DEFAULT_AUDIO_STYLE, resolveReaction } from '../../features/audio/reaction'
import { resolveMotion } from './motion'
import {
  BG_FRAG,
  COMPOSITE_FRAG,
  FIELD_FRAG_TEMPLATE,
  FINAL_FRAG,
  QUAD_VERT,
} from './shaders'

// We work directly in display-referred colour space and do our own grading/dithering.
THREE.ColorManagement.enabled = false

export interface QualityProfile {
  dprCap: number
  scale: number
  bloom: boolean
  particleBase: number
  segments: number
  flowSteps: number
}

export const QUALITY_PROFILES: Record<PreviewQuality, QualityProfile> = {
  low: { dprCap: 1, scale: 0.72, bloom: false, particleBase: 210, segments: 6, flowSteps: 10 },
  balanced: { dprCap: 1.5, scale: 1, bloom: true, particleBase: 420, segments: 9, flowSteps: 16 },
  high: { dprCap: 2, scale: 1, bloom: true, particleBase: 640, segments: 12, flowSteps: 22 },
}

const MAX_PREVIEW_DIM = 2560
const PULSE_LIFE = 1.9

interface ParticleShaderVariant {
  vert: string
  frag: string
  haze: string
  multiplier: number
  /** Trail slices per particle; null keeps the quality profile's segment count. */
  segments: number | null
}

// particleField presets that bring their own shaders and particle budgets.
// Every other particle preset (Particle Constellation) uses the shared flow-field shader.
const PARTICLE_VARIANTS: Record<string, ParticleShaderVariant> = {
  stellarMaelstrom: {
    vert: STELLAR_VERT,
    frag: STELLAR_FRAG,
    haze: STELLAR_HAZE_FRAG,
    multiplier: 2.1,
    segments: null,
  },
  snowfall: {
    vert: SNOW_VERT,
    frag: SNOW_FRAG,
    haze: SNOW_HAZE_FRAG,
    multiplier: 9.0,
    // Snowflakes are head sprites only: no trail geometry is generated or drawn.
    segments: 0,
  },
}

function particleCountFor(presetId: string, base: number, density: number): number {
  const variant = PARTICLE_VARIANTS[presetId]
  const scaled = Math.round(base * (variant ? variant.multiplier : 1))
  return Math.max(24, Math.round(scaled * density))
}

export interface RendererStateInput {
  recipe: EffectRecipe
  compareRecipe: EffectRecipe | null
  quality: PreviewQuality
  interactionEnabled: boolean
  audioReact: boolean
  audioIntensity: number
  audioStyle: AudioReactionStyle
}

export interface RendererCallbacks {
  onPlayhead?: (normalizedTime: number) => void
  onEnded?: () => void
  onContextLost?: (message: string) => void
}

const BLEND_MODE_INDEX: Record<string, number> = { normal: 0, add: 1, screen: 2, multiply: 3 }

interface FieldRuntime {
  kind: 'field'
  key: string
  presetId: string
  material: THREE.ShaderMaterial
}

interface ParticleRuntime {
  kind: 'particle'
  key: string
  presetId: string
  material: THREE.ShaderMaterial
  hazeMaterial: THREE.ShaderMaterial
  geometry: THREE.InstancedBufferGeometry
  mesh: THREE.Mesh
}

type LayerRuntime = FieldRuntime | ParticleRuntime

interface PulseState {
  active: boolean
  age: number
  u: number
  v: number
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex)
  if (!m) return [1, 1, 1]
  const n = parseInt(m[1], 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

function paletteUniform(colors: string[]): { value: THREE.Vector3[]; count: number } {
  const stops = Array.isArray(colors) && colors.length >= 2 ? colors : ['#050510', '#5B3FE0', '#F6ECFF']
  const vecs: THREE.Vector3[] = []
  for (let i = 0; i < 5; i++) {
    const [r, g, b] = hexToRgb(stops[Math.min(i, stops.length - 1)])
    vecs.push(new THREE.Vector3(r, g, b))
  }
  return { value: vecs, count: Math.max(2, Math.min(5, stops.length)) }
}

function paramToUniform(desc: { type: string }, value: ParamValue | undefined): number | THREE.Vector3 {
  switch (desc.type) {
    case 'boolean':
      return value === true ? 1 : 0
    case 'select':
      return Number.parseFloat(String(value ?? '0')) || 0
    case 'color': {
      const [r, g, b] = hexToRgb(String(value ?? '#ffffff'))
      return new THREE.Vector3(r, g, b)
    }
    default:
      return typeof value === 'number' ? value : Number.parseFloat(String(value ?? '0')) || 0
  }
}

export class ArtRenderer {
  readonly canvas: HTMLCanvasElement
  private renderer: THREE.WebGLRenderer
  private composer: EffectComposer
  private renderPass: RenderPass
  private bloomPass: UnrealBloomPass
  private finalPass: ShaderPass

  private camera: THREE.Camera
  private quadScene: THREE.Scene
  private quadMesh: THREE.Mesh
  private dynScene: THREE.Scene

  private displayScene: THREE.Scene
  private displayMat: THREE.ShaderMaterial

  private bgMat: THREE.ShaderMaterial
  private compMat: THREE.ShaderMaterial
  private rtAccA: THREE.WebGLRenderTarget
  private rtAccB: THREE.WebGLRenderTarget
  private rtLayer: THREE.WebGLRenderTarget

  private runtimes = new Map<string, LayerRuntime>()
  private layers: EffectLayer[] = []
  private displayRecipe: EffectRecipe | null = null
  private compareActive = false
  private quality: PreviewQuality = 'balanced'
  private exactSize = false
  private interactionEnabled = true
  private audioReact = false
  private audioIntensity = 1
  private audioStyle: AudioReactionStyle = DEFAULT_AUDIO_STYLE
  private audioFrozen = false
  private frozenAudio: AudioFrame = ZERO_AUDIO_FRAME
  private renderSettings: RenderSettings | null = null

  private bufW = 2
  private bufH = 2
  private cssW = 640
  private cssH = 360
  private dpr = 1

  // Playback clock (high-frequency state lives here, outside React).
  private phase = 0
  private playing = false
  private speed = 1
  private duration = 12
  private loop = true

  // Pointer + pulse interaction state.
  private pointerCur = new THREE.Vector2(0.5, 0.5)
  private pointerTarget = new THREE.Vector2(0.5, 0.5)
  private presenceCur = 0
  private presenceTarget = 0
  private pulse: PulseState = { active: false, age: 0, u: 0.5, v: 0.5 }

  private running = false
  private disposed = false
  private contextLost = false
  private dirty = true
  private raf = 0
  private lastNow = 0
  private lastNotify = 0
  private callbacks: RendererCallbacks
  private resizeListener: (() => void) | null = null
  private visibilityListener: (() => void) | null = null

  constructor(canvas: HTMLCanvasElement, opts: { offscreen?: boolean; callbacks?: RendererCallbacks } = {}) {
    this.canvas = canvas
    this.callbacks = opts.callbacks ?? {}
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: opts.offscreen === true,
    })
    this.renderer.setPixelRatio(1)
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    this.renderer.setClearColor(0x000000, 1)

    this.camera = new THREE.Camera()
    this.quadScene = new THREE.Scene()
    this.quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial())
    this.quadMesh.frustumCulled = false
    this.quadScene.add(this.quadMesh)
    this.dynScene = new THREE.Scene()

    // Backdrop
    this.bgMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: BG_FRAG,
      uniforms: {
        gBg: { value: new THREE.Color('#05060D') },
        gAspect: { value: 1 },
        gZoom: { value: 1 },
      },
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    })

    // Layer compositor
    this.compMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tDst: { value: null },
        tSrc: { value: null },
        uOpacity: { value: 1 },
        uMode: { value: 0 },
        uPremult: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    })

    // Final composition display (sampled by the composer's RenderPass)
    this.displayMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vUv;
        uniform sampler2D tComp;
        void main() { gl_FragColor = vec4(texture2D(tComp, vUv).rgb, 1.0); }
      `,
      uniforms: { tComp: { value: null } },
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    })
    this.displayScene = new THREE.Scene()
    const displayMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.displayMat)
    displayMesh.frustumCulled = false
    this.displayScene.add(displayMesh)

    const rtOpts: THREE.RenderTargetOptions = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    }
    this.rtAccA = new THREE.WebGLRenderTarget(2, 2, rtOpts)
    this.rtAccB = new THREE.WebGLRenderTarget(2, 2, rtOpts)
    this.rtLayer = new THREE.WebGLRenderTarget(2, 2, rtOpts)

    const composerTarget = new THREE.WebGLRenderTarget(2, 2, rtOpts)
    this.composer = new EffectComposer(this.renderer, composerTarget)
    this.renderPass = new RenderPass(this.displayScene, this.camera)
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.36, 0.62, 0.52)
    this.finalPass = new ShaderPass({
      name: 'lumadisplayFinal',
      uniforms: {
        tDiffuse: { value: null },
        uIntensity: { value: 1 },
        uContrast: { value: 1.06 },
        uSaturation: { value: 1.06 },
        uVignette: { value: 0.28 },
        uGrain: { value: 0.035 },
        uPhase: { value: 0 },
        uFrame: { value: 0 },
        uHueShift: { value: 0 },
        uLift: { value: 1 },
        uSatBoost: { value: 0 },
      },
      vertexShader: QUAD_VERT,
      fragmentShader: FINAL_FRAG,
    })
    this.composer.addPass(this.renderPass)
    this.composer.addPass(this.bloomPass)
    this.composer.addPass(this.finalPass)

    this.resizeInternal(2, 2)

    if (!opts.offscreen) {
      this.attachContextListeners()
      this.start()
    }
  }

  private attachContextListeners() {
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false)
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false)
    this.visibilityListener = () => {
      this.lastNow = performance.now()
    }
    document.addEventListener('visibilitychange', this.visibilityListener)
  }

  private handleContextLost = (event: Event) => {
    event.preventDefault()
    this.contextLost = true
    if (this.running) {
      cancelAnimationFrame(this.raf)
      this.running = false
    }
    this.callbacks.onContextLost?.('The WebGL context was lost. Your project is safe — reload the renderer to continue.')
  }

  private handleContextRestored = () => {
    this.contextLost = false
    this.dirty = true
  }

  /** Current GPU/quality profile in use. */
  profile(): QualityProfile {
    return QUALITY_PROFILES[this.quality]
  }

  // ------------------------------------------------------------------ playback
  start() {
    if (this.running || this.disposed) return
    this.running = true
    this.lastNow = performance.now()
    this.raf = requestAnimationFrame(this.frame)
  }

  private frame = (now: number) => {
    if (!this.running || this.disposed) return
    this.raf = requestAnimationFrame(this.frame)
    if (this.contextLost) return
    const dt = Math.min(0.1, Math.max(0, (now - this.lastNow) / 1000))
    this.lastNow = now
    if (dt <= 0) return

    // Advance animation clock only when playing and not previewing a comparison.
    if (this.playing && !this.compareActive) {
      this.phase += (dt * this.speed) / this.duration
      if (this.phase >= 1) {
        if (this.loop) {
          this.phase = this.phase % 1
        } else {
          this.phase = 1
          this.playing = false
          this.callbacks.onEnded?.()
        }
      }
      this.dirty = true
      if (now - this.lastNotify > 70) {
        this.lastNotify = now
        this.callbacks.onPlayhead?.(this.phase)
      }
    }

    // Smooth pointer influence.
    const k = 1 - Math.exp(-dt * 10)
    const dpx = this.pointerTarget.x - this.pointerCur.x
    const dpy = this.pointerTarget.y - this.pointerCur.y
    if (Math.abs(dpx) > 1e-4 || Math.abs(dpy) > 1e-4) {
      this.pointerCur.x += dpx * k
      this.pointerCur.y += dpy * k
      this.dirty = true
    }
    if (Math.abs(this.presenceTarget - this.presenceCur) > 1e-3) {
      this.presenceCur += (this.presenceTarget - this.presenceCur) * (1 - Math.exp(-dt * 7))
      this.dirty = true
    }

    // Music reactivity: keep rendering while a live audio source is connected and enabled.
    if (this.audioReact && audioBus.active) this.dirty = true

    // Decay click pulse.
    if (this.pulse.active) {
      this.pulse.age += dt
      if (this.pulse.age >= PULSE_LIFE) {
        this.pulse.active = false
      }
      this.dirty = true
    }

    if (this.dirty && this.displayRecipe) {
      this.dirty = false
      this.renderCurrent()
    }
  }

  // ------------------------------------------------------------------ input
  pointerMove(u: number, v: number) {
    this.pointerTarget.set(clamp(u, 0, 1), clamp(v, 0, 1))
    this.presenceTarget = 1
    this.dirty = true
  }

  pointerLeave() {
    this.presenceTarget = 0
    this.dirty = true
  }

  pointerDown(u: number, v: number) {
    this.pointerTarget.set(clamp(u, 0, 1), clamp(v, 0, 1))
    if (!this.interactionEnabled) return
    this.pulse.active = true
    this.pulse.age = 0
    this.pulse.u = clamp(u, 0, 1)
    this.pulse.v = clamp(v, 0, 1)
    this.presenceTarget = 1
    this.dirty = true
  }

  resetInteraction() {
    this.pointerTarget.set(0.5, 0.5)
    this.pointerCur.set(0.5, 0.5)
    this.presenceTarget = 0
    this.presenceCur = 0
    this.pulse.active = false
    this.dirty = true
  }

  // ------------------------------------------------------------------ public state sync
  setViewport(cssW: number, cssH: number, dpr: number) {
    this.cssW = Math.max(2, cssW)
    this.cssH = Math.max(2, cssH)
    this.dpr = dpr || 1
    if (this.exactSize) return
    this.applyViewportBuffer()
  }

  private applyViewportBuffer() {
    const profile = QUALITY_PROFILES[this.quality]
    const scale = profile.scale * Math.min(this.dpr, profile.dprCap)
    let w = Math.max(2, Math.round(this.cssW * scale))
    let h = Math.max(2, Math.round(this.cssH * scale))
    const long = Math.max(w, h)
    if (long > MAX_PREVIEW_DIM) {
      const f = MAX_PREVIEW_DIM / long
      w = Math.max(2, Math.round(w * f))
      h = Math.max(2, Math.round(h * f))
    }
    if (w !== this.bufW || h !== this.bufH) this.resizeInternal(w, h)
  }

  /** Offscreen rendering at an exact pixel size (thumbnails, stills, exports, recording). */
  setExactBufferSize(w: number, h: number) {
    this.exactSize = true
    const cw = Math.max(2, Math.round(w))
    const ch = Math.max(2, Math.round(h))
    if (cw !== this.bufW || ch !== this.bufH) this.resizeInternal(cw, ch)
  }

  clearExactBufferSize() {
    this.exactSize = false
    this.applyViewportBuffer()
  }

  getBufferSize(): { width: number; height: number } {
    return { width: this.bufW, height: this.bufH }
  }

  setQuality(quality: PreviewQuality) {
    if (quality === this.quality) return
    this.quality = quality
    if (!this.exactSize) this.applyViewportBuffer()
    if (this.displayRecipe) this.syncLayers(this.displayRecipe.layers)
    this.dirty = true
  }

  /** Apply latest store state. Cheap when nothing structural changed. */
  applyState(input: RendererStateInput) {
    if (input.quality !== this.quality) this.setQuality(input.quality)
    this.interactionEnabled = input.interactionEnabled
    if (
      this.audioReact !== input.audioReact ||
      this.audioIntensity !== input.audioIntensity ||
      this.audioStyle !== input.audioStyle
    ) {
      this.dirty = true
    }
    this.audioReact = input.audioReact
    this.audioIntensity = input.audioIntensity
    this.audioStyle = input.audioStyle
    this.audioFrozen = false
    this.compareActive = input.compareRecipe !== null
    const anim = input.recipe.animation
    this.playing = anim.playing
    this.speed = anim.speed
    this.duration = Math.max(0.5, anim.durationSeconds)
    this.loop = anim.loop
    const display = input.compareRecipe ?? input.recipe
    if (display !== this.displayRecipe) {
      this.syncDisplay(display)
    }
    if (this.interactionEnabled === false && (this.pulse.active || this.presenceCur > 0)) {
      this.dirty = true
    }
  }

  seek(normalizedTime: number) {
    this.phase = clamp(normalizedTime, 0, 1)
    this.dirty = true
  }

  /** Render one deterministic still of a recipe at the given phase (offscreen usage). */
  renderStill(
    recipe: EffectRecipe,
    phase: number,
    opts: {
      width: number
      height: number
      quality?: PreviewQuality
      audio?: AudioFrame | null
      audioStyle?: AudioReactionStyle
    },
  ) {
    if (opts.quality && opts.quality !== this.quality) {
      this.quality = opts.quality
    }
    this.exactSize = true
    this.setExactBufferSize(opts.width, opts.height)
    this.audioFrozen = true
    this.frozenAudio = opts.audio ?? ZERO_AUDIO_FRAME
    this.audioStyle = opts.audioStyle ?? DEFAULT_AUDIO_STYLE
    this.compareActive = false
    this.interactionEnabled = false
    this.pointerCur.set(0.5, 0.5)
    this.pointerTarget.set(0.5, 0.5)
    this.presenceCur = 0
    this.presenceTarget = 0
    this.pulse.active = false
    this.phase = clamp(phase, 0, 0.99999)
    if (this.displayRecipe !== recipe) this.syncDisplay(recipe)
    else this.syncLayers(recipe.layers)
    this.renderCurrent()
  }

  /** Render the current buffer without advancing the clock (used by WebM recording). */
  renderAtPhase(phase: number) {
    this.phase = clamp(phase, 0, 0.99999)
    this.renderCurrent()
  }

  setPlayback(anim: EffectRecipe['animation']) {
    this.playing = anim.playing
    this.speed = anim.speed
    this.duration = Math.max(0.5, anim.durationSeconds)
    this.loop = anim.loop
  }

  // ------------------------------------------------------------------ recipe sync
  private syncDisplay(recipe: EffectRecipe) {
    this.displayRecipe = recipe
    this.renderSettings = recipe.render
    const rs = recipe.render
    const [br, bg, bb] = hexToRgb(recipe.canvas.backgroundColor || rs.backgroundColor)
    this.bgMat.uniforms.gBg.value.setRGB(br, bg, bb)
    const fin = this.finalPass.uniforms
    fin.uIntensity.value = rs.intensity
    fin.uContrast.value = rs.contrast
    fin.uSaturation.value = rs.saturation
    fin.uVignette.value = rs.vignette
    fin.uGrain.value = rs.grain
    this.bloomPass.strength = rs.bloom
    this.bloomPass.threshold = rs.bloomThreshold
    this.bloomPass.radius = rs.bloomRadius
    this.syncLayers(recipe.layers)
    this.dirty = true
  }

  private runtimeKey(layer: EffectLayer): string {
    if (layer.type === 'particleField') {
      const p = QUALITY_PROFILES[this.quality]
      const density = clamp(Number(layer.params.density ?? 0.8), 0.05, 1)
      const count = particleCountFor(layer.presetId, p.particleBase, density)
      const segments = PARTICLE_VARIANTS[layer.presetId]?.segments ?? p.segments
      return `particleField:${layer.presetId}:${layer.seed}:${count}:${segments}:${p.flowSteps}`
    }
    return `${layer.type}:${layer.presetId}`
  }

  private syncLayers(layers: EffectLayer[]) {
    this.layers = layers
    const live = new Set(layers.map((l) => l.id))
    for (const [id, rt] of this.runtimes) {
      if (!live.has(id)) {
        this.disposeRuntime(rt)
        this.runtimes.delete(id)
      }
    }
    for (const layer of layers) {
      const key = this.runtimeKey(layer)
      let rt = this.runtimes.get(layer.id)
      if (!rt || rt.key !== key) {
        if (rt) this.disposeRuntime(rt)
        rt = layer.type === 'particleField' ? this.createParticleRuntime(layer) : this.createFieldRuntime(layer)
        this.runtimes.set(layer.id, rt)
      }
      this.updateRuntimeUniforms(rt, layer)
    }
  }

  private createFieldRuntime(layer: EffectLayer): FieldRuntime {
    const preset = requirePreset(layer.presetId)
    const decls: string[] = []
    const uniforms: Record<string, THREE.IUniform> = {
      gResolution: { value: new THREE.Vector2(this.bufW, this.bufH) },
      gPhase: { value: 0 },
      gSeed: { value: layer.seed },
      gAspect: { value: 1 },
      gPointer: { value: new THREE.Vector2(0.5, 0.5) },
      gInteraction: { value: 0 },
      gPulse: { value: 0 },
      gPulsePos: { value: new THREE.Vector2() },
      gZoom: { value: 1 },
      gWarp: { value: 0 },
      gPalette: { value: paletteUniform([]).value },
      gPaletteCount: { value: 3 },
      gAudioBass: { value: 0 },
      gAudioMid: { value: 0 },
      gAudioHigh: { value: 0 },
      gAudioLevel: { value: 0 },
      gAudioBeat: { value: 0 },
      gAudioFlux: { value: 0 },
    }
    for (const d of preset.params) {
      if (d.key === 'palette' || d.key === 'paletteId') continue
      if (d.type === 'color') {
        decls.push(`uniform vec3 u_${d.key};`)
        uniforms[`u_${d.key}`] = { value: paramToUniform(d, d.defaultValue) }
      } else {
        decls.push(`uniform float u_${d.key};`)
        uniforms[`u_${d.key}`] = { value: Number(paramToUniform(d, d.defaultValue)) }
      }
    }
    const fragmentShader = FIELD_FRAG_TEMPLATE(decls.join('\n'), GLSL_COMMON, getPresetShader(layer.presetId))
    const material = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    })
    return { kind: 'field', key: `${layer.type}:${layer.presetId}`, presetId: layer.presetId, material }
  }

  private createParticleRuntime(layer: EffectLayer): ParticleRuntime {
    const profile = QUALITY_PROFILES[this.quality]
    const preset = requirePreset(layer.presetId)
    const density = clamp(Number(layer.params.density ?? 0.8), 0.05, 1)
    const variant = PARTICLE_VARIANTS[preset.id]
    const count = particleCountFor(layer.presetId, profile.particleBase, density)
    const segments = variant ? (variant.segments ?? profile.segments) : profile.segments
    const geometry = buildParticleGeometry(layer.seed, count, segments)
    const pal = paletteUniform(Array.isArray(layer.params.palette) ? (layer.params.palette as string[]) : [])

    const uniforms: Record<string, THREE.IUniform> = {
      gPhase: { value: 0 },
      gAspect: { value: 1 },
      gZoom: { value: 1 },
      gResolution: { value: new THREE.Vector2(this.bufW, this.bufH) },
      gPointerDesign: { value: new THREE.Vector2() },
      gInteraction: { value: 0 },
      gPulse: { value: 0 },
      gPulsePos: { value: new THREE.Vector2() },
      gSeed: { value: layer.seed },
      gPalette: { value: pal.value },
      gPaletteCount: { value: pal.count },
      gAudioBass: { value: 0 },
      gAudioMid: { value: 0 },
      gAudioHigh: { value: 0 },
      gAudioLevel: { value: 0 },
      gAudioBeat: { value: 0 },
      gAudioFlux: { value: 0 },
      u_trailSegments: { value: segments },
    }
    const hazeUniforms: Record<string, THREE.IUniform> = {
      gPhase: { value: 0 },
      gSeed: { value: layer.seed },
      gAspect: { value: 1 },
      gZoom: { value: 1 },
      gPointerDesign: { value: new THREE.Vector2() },
      gInteraction: { value: 0 },
      gPulse: { value: 0 },
      gPulsePos: { value: new THREE.Vector2() },
      gAudioBass: { value: 0 },
      gAudioMid: { value: 0 },
      gAudioHigh: { value: 0 },
      gAudioLevel: { value: 0 },
      gAudioBeat: { value: 0 },
      gAudioFlux: { value: 0 },
      gPalette: { value: pal.value },
      gPaletteCount: { value: pal.count },
    }
    // Every particle parameter is exposed as u_<key> on both the particle
    // material and the haze backdrop; shaders simply ignore uniforms they do not use.
    for (const d of preset.params) {
      if (d.key === 'palette' || d.key === 'paletteId') continue
      const value = paramToUniform(d, d.defaultValue)
      const particleValue = d.type === 'color' ? (value as THREE.Vector3).clone() : Number(value)
      const hazeValue = d.type === 'color' ? (value as THREE.Vector3).clone() : Number(value)
      uniforms[`u_${d.key}`] = { value: particleValue }
      hazeUniforms[`u_${d.key}`] = { value: hazeValue }
    }
    const material = new THREE.ShaderMaterial({
      vertexShader: variant ? variant.vert : PARTICLE_VERT,
      fragmentShader: variant ? variant.frag : PARTICLE_FRAG,
      uniforms,
      defines: variant ? {} : { FLOW_STEPS: profile.flowSteps },
      side: variant ? THREE.DoubleSide : THREE.FrontSide,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.AddEquation,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
    })
    const hazeMaterial = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: variant ? variant.haze : HAZE_FRAG,
      uniforms: hazeUniforms,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false
    return {
      kind: 'particle',
      key: this.runtimeKey(layer),
      presetId: layer.presetId,
      material,
      hazeMaterial,
      geometry,
      mesh,
    }
  }

  private updateRuntimeUniforms(rt: LayerRuntime, layer: EffectLayer) {
    const preset = requirePreset(layer.presetId)
    const palette = Array.isArray(layer.params.palette) ? (layer.params.palette as string[]) : []
    const pal = paletteUniform(palette)
    if (rt.kind === 'field') {
      const u = rt.material.uniforms
      u.gSeed.value = layer.seed
      u.gPalette.value = pal.value
      u.gPaletteCount.value = pal.count
      for (const d of preset.params) {
        if (d.key === 'palette' || d.key === 'paletteId') continue
        const uni = u[`u_${d.key}`]
        if (!uni) continue
        if (d.type === 'color') uni.value = paramToUniform(d, layer.params[d.key])
        else uni.value = Number(paramToUniform(d, layer.params[d.key]))
      }
    } else {
      const u = rt.material.uniforms
      const hu = rt.hazeMaterial.uniforms
      u.gSeed.value = layer.seed
      u.gPalette.value = pal.value
      u.gPaletteCount.value = pal.count
      hu.gSeed.value = layer.seed
      hu.gPalette.value = pal.value
      hu.gPaletteCount.value = pal.count
      for (const d of preset.params) {
        if (d.key === 'palette' || d.key === 'paletteId') continue
        const value = layer.params[d.key]
        const pu = u[`u_${d.key}`]
        const hzu = hu[`u_${d.key}`]
        if (!pu && !hzu) continue
        if (d.type === 'color') {
          if (pu) pu.value = paramToUniform(d, value)
          if (hzu) hzu.value = paramToUniform(d, value)
        } else {
          const num = Number(paramToUniform(d, value))
          if (pu) pu.value = num
          if (hzu) hzu.value = num
        }
      }
    }
  }

  private disposeRuntime(rt: LayerRuntime) {
    if (rt.kind === 'field') {
      rt.material.dispose()
    } else {
      rt.geometry.dispose()
      rt.material.dispose()
      rt.hazeMaterial.dispose()
    }
  }

  // ------------------------------------------------------------------ rendering
  private resizeInternal(w: number, h: number) {
    this.bufW = w
    this.bufH = h
    this.renderer.setSize(w, h, false)
    this.composer.setSize(w, h)
    this.rtAccA.setSize(w, h)
    this.rtAccB.setSize(w, h)
    this.rtLayer.setSize(w, h)
    this.bgMat.uniforms.gAspect.value = w / h
    this.dirty = true
  }

  private drawQuad(material: THREE.Material, target: THREE.WebGLRenderTarget | null) {
    this.quadMesh.material = material
    this.renderer.setRenderTarget(target)
    this.renderer.render(this.quadScene, this.camera)
  }

  private resolveAudio(): AudioFrame {
    if (this.audioFrozen) return this.frozenAudio
    if (!this.audioReact || !audioBus.active) return ZERO_AUDIO_FRAME
    return scaleAudioFrame(audioBus.frame, this.audioIntensity)
  }

  private renderCurrent() {
    const recipe = this.displayRecipe
    if (!recipe || this.contextLost) return
    const rs = recipe.render
    const aspect = this.bufW / Math.max(1, this.bufH)
    const s = 2 / Math.max(aspect, 1)
    const pointerDesignX = (this.pointerCur.x - 0.5) * aspect * s
    const pointerDesignY = (this.pointerCur.y - 0.5) * s
    const pulseDesignX = (this.pulse.u - 0.5) * aspect * s
    const pulseDesignY = (this.pulse.v - 0.5) * s
    const inter = this.interactionEnabled ? this.presenceCur : 0
    const pulseVal = this.interactionEnabled && this.pulse.active ? Math.max(0, 1 - this.pulse.age / PULSE_LIFE) : 0
    const audio = this.resolveAudio()

    // Time-based motion (breathing zoom, colour cycle) and style-dependent music
    // reaction share one framing zoom so backdrop, fields and particles move together.
    const motion = resolveMotion(rs, this.phase, recipe.animation.durationSeconds)
    const reaction = resolveReaction(audio, this.audioStyle)
    const layerAudio = reaction.layer
    const zoom = clamp(motion.zoom * reaction.zoom, 0.1, 4)

    // 1. Backdrop
    this.bgMat.uniforms.gAspect.value = aspect
    this.bgMat.uniforms.gZoom.value = zoom
    this.drawQuad(this.bgMat, this.rtAccA)

    let current = this.rtAccA
    let other = this.rtAccB

    for (const layer of this.layers) {
      if (!layer.enabled || layer.opacity <= 0.001) continue
      const rt = this.runtimes.get(layer.id)
      if (!rt) continue

      if (rt.kind === 'field') {
        const u = rt.material.uniforms
        u.gPhase.value = this.phase
        u.gResolution.value.set(this.bufW, this.bufH)
        u.gAspect.value = aspect
        u.gPointer.value.copy(this.pointerCur)
        u.gInteraction.value = inter
        u.gPulse.value = pulseVal
        u.gPulsePos.value.set(pulseDesignX, pulseDesignY)
        u.gZoom.value = zoom
        u.gWarp.value = rs.warp
        u.gAudioBass.value = layerAudio.bass
        u.gAudioMid.value = layerAudio.mid
        u.gAudioHigh.value = layerAudio.high
        u.gAudioLevel.value = layerAudio.level
        u.gAudioBeat.value = layerAudio.beat
        u.gAudioFlux.value = layerAudio.flux
        this.drawQuad(rt.material, this.rtLayer)
      } else {
        const u = rt.material.uniforms
        u.gPhase.value = this.phase
        u.gResolution.value.set(this.bufW, this.bufH)
        u.gAspect.value = aspect
        u.gPointerDesign.value.set(pointerDesignX, pointerDesignY)
        u.gInteraction.value = inter
        u.gPulse.value = pulseVal
        u.gPulsePos.value.set(pulseDesignX, pulseDesignY)
        u.gZoom.value = zoom
        u.gAudioBass.value = layerAudio.bass
        u.gAudioMid.value = layerAudio.mid
        u.gAudioHigh.value = layerAudio.high
        u.gAudioLevel.value = layerAudio.level
        u.gAudioBeat.value = layerAudio.beat
        u.gAudioFlux.value = layerAudio.flux
        const hu = rt.hazeMaterial.uniforms
        hu.gPhase.value = this.phase
        hu.gAspect.value = aspect
        hu.gPointerDesign.value.set(pointerDesignX, pointerDesignY)
        hu.gInteraction.value = inter
        hu.gPulse.value = pulseVal
        hu.gPulsePos.value.set(pulseDesignX, pulseDesignY)
        hu.gZoom.value = zoom
        hu.gAudioBass.value = layerAudio.bass
        hu.gAudioMid.value = layerAudio.mid
        hu.gAudioHigh.value = layerAudio.high
        hu.gAudioLevel.value = layerAudio.level
        hu.gAudioBeat.value = layerAudio.beat
        hu.gAudioFlux.value = layerAudio.flux

        this.renderer.setRenderTarget(this.rtLayer)
        this.renderer.setClearColor(0x000000, 0)
        this.renderer.clear(true, false, false)
        const prevAutoClear = this.renderer.autoClear
        this.renderer.autoClear = false
        // Haze backdrop (opaque overwrite of the cleared target)
        this.quadMesh.material = rt.hazeMaterial
        this.renderer.render(this.quadScene, this.camera)
        // Additive particle ribbons + head flares
        this.dynScene.clear()
        this.dynScene.add(rt.mesh)
        this.renderer.render(this.dynScene, this.camera)
        this.renderer.autoClear = prevAutoClear
      }

      // Composite layer over accumulator.
      const cu = this.compMat.uniforms
      cu.tDst.value = current.texture
      cu.tSrc.value = this.rtLayer.texture
      cu.uOpacity.value = layer.opacity
      cu.uMode.value = BLEND_MODE_INDEX[layer.blendMode] ?? 0
      cu.uPremult.value = rt.kind === 'particle' ? 1 : 0
      this.drawQuad(this.compMat, other)
      const tmp = current
      current = other
      other = tmp
    }

    // 2. Post-processing chain
    this.displayMat.uniforms.tComp.value = current.texture
    this.finalPass.uniforms.uPhase.value = this.phase
    this.finalPass.uniforms.uFrame.value = 0
    this.finalPass.uniforms.uHueShift.value = motion.hueTurns
    this.finalPass.uniforms.uLift.value = reaction.lift
    this.finalPass.uniforms.uSatBoost.value = reaction.saturation
    const profile = QUALITY_PROFILES[this.quality]
    this.bloomPass.enabled = profile.bloom && rs.bloom > 0.001
    // Beats and bass briefly open up the bloom for a musical, never washed-out, glow.
    this.bloomPass.strength = rs.bloom * reaction.bloom
    this.composer.render()
  }

  // ------------------------------------------------------------------ teardown
  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.running = false
    cancelAnimationFrame(this.raf)
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored)
    if (this.visibilityListener) document.removeEventListener('visibilitychange', this.visibilityListener)
    if (this.resizeListener) window.removeEventListener('resize', this.resizeListener)
    for (const rt of this.runtimes.values()) this.disposeRuntime(rt)
    this.runtimes.clear()
    this.rtAccA.dispose()
    this.rtAccB.dispose()
    this.rtLayer.dispose()
    this.bgMat.dispose()
    this.compMat.dispose()
    this.displayMat.dispose()
    this.bloomPass.dispose()
    this.finalPass.material.dispose()
    this.composer.dispose()
    ;(this.quadMesh.geometry as THREE.BufferGeometry).dispose()
    this.renderer.dispose()
    this.displayRecipe = null
  }

  forceContextLoss() {
    try {
      this.renderer.forceContextLoss()
    } catch {
      // ignore
    }
  }
}

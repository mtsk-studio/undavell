/** Undavell for WebGL 2. World coordinates are in metres, with Y up. */
export const choices: {
  readonly bioArea: readonly ['whole','paint','follow']
  readonly bioStyle: readonly ['auto','natural','fantasy','game','anime']
  readonly bioLight: readonly ['natural','night','always','schedule']
  readonly scene: readonly ['ocean', 'cove', 'falls', 'swamp', 'oasis', 'tank']
  readonly crossing: readonly ['connected', 'separate']
  readonly area: readonly ['infinite', 'rectangle', 'ellipse', 'tank']
  readonly tankView: readonly ['orbit', 'section']
  readonly mode: readonly ['complete', 'included', 'current', 'inherit', 'reflection-only', 'plain']
  readonly style: readonly ['natural', 'game', 'fantasy', 'anime']
  readonly waveModel: readonly ['auto', 'standard', 'fft']
  readonly physics: readonly ['physical', 'game', 'cartoon', 'off']
  readonly object: readonly ['none', 'ball', 'crate']
  readonly quality: readonly ['auto', 'low', 'balanced', 'high', 'ultra']
  /** Standalone canvas only. A Three.js app owns its animation loop. */
  readonly frameRate: readonly ['auto', '30', '60', 'native']
  readonly cloudType: readonly ['cumulus', 'cirrus', 'front']
  readonly weather: readonly ['manual', 'clear', 'breeze', 'windy', 'overcast', 'rain', 'storm']
  readonly bed: readonly ['sand', 'stone', 'crystal', 'abyss', 'mud']
}

export type Scene = typeof choices.scene[number]
export type ResolvedStyle = typeof choices.style[number]
/** Cinematic accepts 'cinematic' and stores 'fantasy' for compatibility. */
export type Style = ResolvedStyle | 'cinematic' | 'fft'
export type WaveModel = typeof choices.waveModel[number]
export type Weather = typeof choices.weather[number]
export type Mode = typeof choices.mode[number]
export type Quality = typeof choices.quality[number]
export type BodyKind = Exclude<typeof choices.object[number], 'none'>
export type Condition = 'dawn' | 'day' | 'wind' | 'storm' | 'gold' | 'dusk' | 'night' | 'tempest'
export type DayTime = 'midnight' | 'dawn' | 'day' | 'noon' | 'gold' | 'dusk' | 'night'
export const dayTimes: Readonly<Record<DayTime, readonly [label: string, hour: number]>>
export function conditionKey(settings: WaterSettings): Condition | undefined
export interface LightingChange { palette: Condition, patch: WaterOptions }
export function weatherPatch(settings: WaterSettings, previous: Condition | undefined, weather: Weather, keepMotion?: boolean, live?: WaterSettings): LightingChange
export function timePatch(settings: WaterSettings, previous: Condition | undefined, time: DayTime, keepMotion?: boolean): LightingChange
export type Preset =
  | 'blue-water' | 'squall' | 'polar-night'
  | 'tropical-cove' | 'golden-hour' | 'reef-shelf' | 'living-light'
  | 'violet-hour' | 'cel-coast'
  | 'river-falls' | 'mangrove' | 'jade-oasis'
  | 'glass-tank' | 'acid-bath' | 'arctic-drift' | 'cel-tank'

export const scenes: Readonly<Record<Scene, readonly [label: string, first: Preset, ...others: Preset[]]>>
export const waterTypes: Readonly<Record<ResolvedStyle, readonly [group: string, label: string, description: string]>>
export const conditions: Readonly<Record<Condition, readonly [label: string, hour: number, weather: Weather]>>

export interface NumericSettings {
  bioGain: number
  bioFade: number
  bioFloor: number
  bioAttack: number
  bioSensitivity: number
  bioMinSpeed: number
  bioDrift: number
  bioNoise: number
  bioDensity: number
  bioScale: number
  bioSeed: number
  bioProp: number
  bioHull: number
  bioArms: number
  bioEdge: number
  bioBubbles: number
  bioDepth: number
  bioHalo: number
  bioLimit: number
  bioWidth: number
  bioCurve: number
  bioSteps: number
  bioPixel: number
  bioSoft: number
  bioTempo: number
  bioRadius: number
  bioOn: number
  bioOff: number
  bioSpill: number
  flumeX: number
  flumeZ: number
  flumeSize: number
  flumeDepth: number
  flumeHead: number
  flumeLink: number
  flumeFill: number
  flumeDrain: number
  flumeDrag: number
  flumeTension: number
  flumeVortex: number
  flumeBreak: number
  flumeSourceX: number
  flumeSourceZ: number
  flumeDrop: number
  flumeCurl: number
  flumeLoop: number
  flumeSlope: number
  flumePulse: number
  causticFocus: number
  shaftSpread: number
  bedGrain: number
  particleDrift: number
  schoolSpeed: number
  schoolSpread: number
  causticScale: number
  causticSpeed: number
  overheadGain: number
  diveFalloff: number
  particleSize: number
  weatherEase: number
  windResponse: number
  absorbRed: number
  absorbGreen: number
  absorbBlue: number
  scatterPower: number
  ior: number
  fresnelPower: number
  mirrorWarp: number
  glintLimit: number
  breakBias: number
  foamScale: number
  foamEdge: number
  foamCover: number
  iridescence: number
  filmWidth: number
  swellTurn: number
  /** Minimum intrinsic period of the longest Open Sea swell in seconds. Zero follows wave scale. */
  swellPeriod: number
  /** Strength of grouped crossing waves offshore, from 0 to 1. */
  waveGroups: number
  bandGain: number
  windBuild: number
  /** Sharpen swell crests and widen troughs, independently of wind ripples. */
  crestFocus: number
  /** Fraction of FFT crest sharpening retained in calm weather, 0 to 1. */
  calmCrests: number
  /** Short-wave lift and roughness in light wind on Open Sea. Fades to zero at full storm. */
  ridgeDetail: number
  /** Fraction of the selected Open Sea height retained in still air, 0 to 1. */
  calmHeight: number
  /** Horizontal orbital displacement for offshore FFT waves, from 0 to 1. */
  orbitalChop: number
  /** Spatial variation in Open Sea FFT wave spacing, from 0 to 1. */
  fftVariation: number
  currentTurn: number
  zoneDrift: number
  windPeak: number
  peakShape: number
  oceanBand: number
  rollerBand: number
  windBandGain: number
  chopBand: number
  rippleBand: number
  /** Linear multiplier on the standalone canvas pixel budget, from 0.5 to 1.5. */
  renderScale: number
  /** Linear multiplier on the planar reflection target size, from 0.25 to 1.5. */
  reflectionScale: number
  // Open Sea illustration, grading and optical depth.
  ink: number
  inkWeight: number
  skyBands: number
  cloudInk: number
  brushScale: number
  brushFlow: number
  paintBreaks: number
  filmGrade: number
  /** Game water illustration blend. Zero preserves the original Game shading. */
  gameStyle: number
  gameTint: HexColor
  /** Animated contour strength in [0,1] and scale in [0.3,3]. */
  gameLines: number
  gameScale: number
  /** Blend in the Game lighting and glint response, from 0 to 1. */
  gameFinish: number
  nightLift: number
  roughness: number
  waterContrast: number
  waterChroma: number
  /** Shallow endpoint in metres, capped by depth. */
  shoreDepth: number
  shelfWidth: number
  shelfOffset: number
  /** Direction of increasing depth from +Z towards +X, degrees. */
  shelfAngle: number
  shelfRoughness: number
  shoreTransparency: number
  shoreFoam: number
  shoreFade: number
  basinRelief: number
  bankCover: number
  shoreDamping: number
  shoreRange: number
  // Ocean lighting and foam
  /** Blend the two directional wave trains (0 to 1). */
  swellMix: number
  /** FFT wind-wave strength (0 to 2). */
  fftEnergy: number
  /** Blend FFT directionality toward the wind-aligned Phillips spectrum. */
  windAlignment: number
  /** Fraction of the Kelvin fan. Zero leaves a narrow propeller trail. */
  kelvinWake: number
  /** Blue-green light in disturbed water after dark. */
  wakeGlow: number
  /** Rising, clustered air bubbles in full dives. */
  bubblePlume: number
  /** Camera-mounted fill light and particle backscatter. */
  diveLamp: number
  /** FFT directional spread (0 to 1). */
  fftSpread: number
  facetResponse: number
  waveSeed: number
  gustiness: number
  /** Scale of the offshore wind patches (0.25–4). */
  gustScale: number
  /** Strength of short crossing surface ripples (0–1). */
  crossRipples: number
  /** Strength of centimetre-scale wind ripples in Open Sea, from 0 to 1. */
  windGrain: number
  /** Gather short ripples on longer wind crests, from 0 to 1. */
  rippleCoupling: number
  /** Fine ripple dispersion correction in Open Sea, from 0 to 1. */
  rippleDispersion: number
  /** Additional pixel footprint filtering at grazing angles in Open Sea. 0 to 1. */
  rippleFilter: number
  /** Continue moving Open Sea slopes in distant reflections, 0 to 1. */
  distantWaves: number
  /** Visibility of the sky and direct light between neighbouring slopes. 0 to 1. */
  slopeMask: number
  /** Open Sea reflection filtering across unresolved slopes, 0 to 1. */
  skySoftness: number
  /** Residual Open Sea foam after a crest passes. 0 preserves the original history model. */
  foamCarry: number
  /** Transport and erosion of residual crest foam. 0 to 1. */
  foamTransport: number
  /** Optical cloud layer in metres, or zero for independent shading. */
  cloudHeight: number
  /** Elevation offset in degrees for the light under storm clouds (−9 to 35, default 0). */
  stormLift: number
  /** Angular size multiplier for the bright opening in storm clouds (0.2–2, default 1). */
  stormWindow: number
  /** Strength of the skyTop color in storm lighting and cloud shade (0–1, default 0). */
  stormTint: number
  shortWaves: number
  crossSwell: number
  grainScale: number
  rippleSpeed: number
  sprayAmount: number
  crestSpray: number
  wakeSplit: number
  wakeFoam: number
  wakeStrength: number
  /** Amplitude multiplier for the long offshore swell. */
  swellBalance: number
  /** Effective glint integration time in milliseconds, from 0 to 50. */
  glintExposure: number
  /** Wind transport multiplier for coastal mist. */
  mistDrift: number
  /** Vertical scale of the mist layer above the sea (0.15–3, default 1). */
  mistHeight: number
  microDetail: number
  /** Nominal immersion of the trawler origin in metres. */
  draft: number
  /** Response damping for hull pitch, heave and roll. */
  stability: number
  /** Blend instantaneous FFT buoyancy into the damped hull response. 0 to 1. */
  hullInertia: number
  /** Match wet edges, spray and foam to sampled hull immersion, from 0 to 1. */
  hullContact: number
  /** Wind-driven increase of long wave energy. */
  stormSwell: number
  exposure: number
  sunSpread: number
  glintSize: number
  cloudDepth: number
  cloudTower: number
  shipSpeed: number
  /** Clearance beyond the island perimeter in metres. Zero disables the trawler limit. */
  sailingLimit: number
  followBoat: boolean
  bloom: number
  /** Foam lifetime in seconds. */
  foamLife: number
  crestLight: number
  /** Blend from shallow colour to the independent crest tint, from 0 to 1. */
  crestMix: number
  /** Separate sun glints using resolved ripple slopes with facet lighting, from 0 to 1. */
  glintBreakup: number
  /** Fraction of direct glints spread across the illuminated sky aperture. */
  glintScatter: number
  /** Lens diffusion on the standalone canvas with a visible sky, Balanced and above. */
  lensBloom: number
  streaks: number
  shimmer: number

  // Vessel
  /** Vessel heading in degrees from +Z. */
  heading: number
  /** Vessel world X in metres. */
  shipX: number
  /** Vessel world Z in metres. */
  shipZ: number
  wash: number

  // Motion and surface
  /** Wave amplitude in metres, before weather and spectrum weighting. */
  height: number
  scale: number
  chop: number
  /** Degrees from +Z. */
  wind: number
  /** Time scale. */
  speed: number
  ripples: number
  foam: number
  /** Metres per second along the wind. */
  current: number
  impact: number
  /** Impact droplet size multiplier (0.25–5). Glint tint affects highlights. */
  splashSize: number
  /** Tint impact spray with the water palette instead of white foam (0–1). */
  splashPigment: number
  /** Strength of the curved liquid sheet at strong impacts (0–2, default 0). */
  splashCrown: number
  /** Gather mist into fewer cohesive drops (0–1, default 0). */
  splashCohesion: number
  /** Persistent trail strength (0–2, default 1). Zero keeps only the immediate wake. */
  wakeTrail: number
  /** Time in seconds for a wake trail to fade (1–20, default 9). */
  wakeDuration: number
  /** Trail width multiplier (0.3–2.5, default 1). */
  wakeSpread: number
  /** Fraction of current velocity carried into the trail (0–1, default 0.35). */
  wakeDrift: number
  /** Optical depth in metres. */
  depth: number
  clarity: number
  reflection: number
  glitter: number
  opacity: number
  emission: number
  steps: number

  // Sky and weather
  /** Start hour. Use -1 for manual sunlight. */
  hour: number
  /** Seconds per day. Use 0 to hold the hour. */
  cycle: number
  /** Manual light elevation in degrees. */
  sun: number
  /** Maximum automatic sun elevation in degrees at noon. Manual elevation is independent. */
  sunPeak: number
  /** Light heading in degrees. */
  bearing: number
  intensity: number
  sunSize: number
  halo: number
  clouds: number
  haze: number
  cloudSpeed: number
  cloudScale: number
  cloudShadow: number
  gameCells: number
  gameFacets: number
  gamePixel: number
  gameSparkle: number
  gameFoam: number
  gameDepth: number
  rainStreaks: number
  rainImpact: number
  /** Scale drop diameter and the radius of rain rings (0.35–2). */
  rainSize: number
  lightning: number
  skylight: number
  storm: number
  rain: number
  stars: number

  // Footprint and tank
  width: number
  length: number
  centerX: number
  centerZ: number
  /** Relative height of the tank section. */
  waterline: number
  transmission: number
  /** Side refraction strength (0–1). Zero skips the extra pass. */
  tankRefraction: number
  /** Loss of transmitted light per metre below the surface (0–5). */
  tankFade: number
  /** Suppress transmission through the top independently of the sides (0–1). */
  surfaceSeal: number
  bubbles: number
  /** Bubble diameter and spacing multiplier (0.3–5). */
  bubbleSize: number
  /** Bubble rise speed multiplier (0–4). */
  bubbleSpeed: number
  /** Flowing pigment on the top and sides of a tank (0–1). */
  marbling: number
  /** Foam around objects meeting the tank surface (0–2). */
  contactFoam: number

  // Floating bodies
  /** Liquid density in kg/m³. */
  density: number
  /** Body density in kg/m³. */
  bodyDensity: number
  /** Metres per second squared. */
  gravity: number
  drag: number
  bounce: number
  drop: number

  // Landscape and dive
  motes: number
  fallsHeight: number
  flow: number
  mist: number
  vegetation: number
  coral: number
  bedRelief: number
  /** Floor depth below the mean surface in metres. */
  bedDepth: number
  fish: number
  plants: number
  rocks: number
  shafts: number
  surfaceFilter: number
  particles: number
  visibility: number
  caustics: number
  /** Metres per second. */
  swimSpeed: number
}

export const ranges: Readonly<Record<keyof NumericSettings, readonly [min: number, max: number, step: number]>>

type ChoiceSettings = { [K in keyof typeof choices]: typeof choices[K][number] }

/** Runtime checks each color against the six-digit #RRGGBB format. */
export type HexColor = `#${string}`
export type KeyEase = 'smooth' | 'linear' | 'hold' | 'easeIn' | 'easeOut'
export interface WaterKeyframe {
  readonly time: number
  readonly value: number | HexColor
  /** Easing from this point to the next. Defaults to smooth. */
  readonly ease?: KeyEase
}
export interface WaterTrack {
  /** Use timelineKeys for the supported numeric and color channels. */
  readonly key: keyof NumericSettings | WaterColorKey
  readonly muted?: boolean
  readonly points: readonly WaterKeyframe[]
}
export interface WaterTimeline {
  /** 1–600 seconds of simulation time. */
  readonly duration: number
  readonly enabled?: boolean
  readonly mode?: 'pingpong' | 'loop' | 'once'
  readonly tracks: readonly WaterTrack[]
}
export interface ColorRamp {
  /** Optical depth in metres, wave height in metres, rise/run, or 1 − facing cosine. */
  readonly axis: 'depth' | 'height' | 'slope' | 'angle'
  readonly mode: 'smooth' | 'linear' | 'bands'
  readonly min: number
  readonly max: number
  /** Two to eight ordered colors including positions 0 and 1. */
  readonly stops: ReadonlyArray<{readonly at: number, readonly color: HexColor}>
}
export const waterRamps: Readonly<Record<'lagoon' | 'estuary' | 'strait' | 'ink' | 'prism', ColorRamp>>
export function rampColor(ramp: ColorRamp, amount: number): HexColor

export interface WaterZone {
  readonly name: string
  readonly enabled: boolean
  /** Centreline tangent slopes relative to the endpoint chord, from -1.5 to 1.5. */
  readonly bend0?: number
  readonly bend1?: number
  /** Optional ending radius in metres and ending velocity in m/s. */
  readonly radius1?: number
  readonly speed1?: number
  readonly x0: number
  readonly z0: number
  readonly x1: number
  readonly z1: number
  readonly radius: number
  readonly feather: number
  readonly opacity: number
  readonly speed: number
  readonly tint: HexColor
  readonly tintStrength: number
  readonly roughness: number
  readonly foam: number
}
export interface RegionStroke {
  readonly points: readonly (readonly [number, number])[]
  readonly radius?: number
  readonly soft?: number
  readonly weight?: number
  readonly erase?: boolean
  readonly closed?: boolean
}
export interface RegionLayer {
  readonly name?: string
  readonly kind?: 'habitat' | 'turbidity' | 'foam' | 'glints' | 'algae' | 'calm' | 'material' | 'reservoir' | 'barrier' | 'jet' | 'current' | 'vortex'
  readonly heading?: number
  readonly force?: number
  readonly blend?: 'add' | 'max' | 'subtract' | 'intersect'
  readonly x?: number
  readonly z?: number
  readonly turn?: number
  readonly scale?: number
  readonly amount?: number
  readonly fill?: number
  readonly hidden?: boolean
  readonly inverted?: boolean
  readonly locked?: boolean
  readonly paths?: readonly RegionStroke[]
}
export interface WaveBand {
  readonly name: string
  readonly enabled: boolean
  readonly wavelength: number
  readonly height: number
  readonly direction: number
  readonly spread: number
  readonly phase: number
  readonly rate: number
  readonly crest: number
  readonly fetch: number
  readonly history: number
  readonly bandwidth: number
  readonly tilt: number
}
export interface FinishLayer {
  readonly name: string
  readonly enabled: boolean
  readonly group: string
  readonly input: 'depth' | 'height' | 'slope' | 'Fresnel' | 'noise' | 'paint' | 'crest' | 'constant' | 'light' | 'shore'
  readonly output: 'pigment' | 'absorption' | 'scattering' | 'reflection' | 'emission' | 'caustics' | 'foam' | 'roughness' | 'refraction'
  readonly invert: boolean
  readonly low: HexColor
  readonly high: HexColor
  readonly start: number
  readonly end: number
  readonly power: number
  readonly amount: number
  readonly scale: number
  readonly rate: number
}
export interface VolumeBalance {
  readonly volume:number
  readonly initial:number
  readonly added:number
  readonly removed:number
  readonly error:number
  readonly elapsed:number
  readonly bytes:number
  readonly grid:number
}
export type WaterSettings = Readonly<NumericSettings & ChoiceSettings & {
  bioEnabled: boolean
  bioArea: 'whole' | 'paint' | 'follow'
  bioStyle: 'auto' | 'natural' | 'fantasy' | 'game' | 'anime'
  bioLight: 'natural' | 'night' | 'always' | 'schedule'
  bioSource: string
  bioBoat: boolean
  bioObject: boolean
  bioSwimmer: boolean
  bioTouch: boolean
  bioRain: boolean
  bioCrest: boolean
  bioSwell: boolean
  bioContinuous: boolean
  bioDemo: boolean
  bioContain: boolean
  bioGradient: boolean
  bioColor: HexColor
  bioTail: HexColor
  flume: boolean
  regions: readonly RegionLayer[] | null
  waveLayers: readonly Partial<WaveBand>[] | null
  finishLayers: readonly Partial<FinishLayer>[] | null
  preset: Preset
  weatherCycle: boolean
  underwaterView: boolean
  /** Use a plain floor and fog without underwater life, particles or detailed lighting. */
  simpleBed: boolean
  underwater: boolean
  landShadows: boolean
  studioLight: boolean
  tankLife: boolean
  flash: boolean
  land: boolean
  boat: boolean
  shelf: boolean
  /** Use a painted, uploaded or shelf depth as the floor for diving and props. */
  bedFollowsDepth: boolean
  /** Colour of light scattered through Open Sea crests. */
  crestTint: HexColor
  foamTint: HexColor
  colorRamp: ColorRamp | null
  rampAmount: number
  depthPaint: PaintedDepth | null
  zones: readonly WaterZone[]
  timeline: WaterTimeline | null
  weatherTrack: readonly Exclude<Weather, 'manual'>[]
  shaftTint: HexColor
  floorTint: HexColor
  scatterTint: HexColor
  mirrorTint: HexColor
  glintTint: HexColor
  shadowTint: HexColor
  lightTint: HexColor
  deep: HexColor
  shoal: HexColor
  glow: HexColor
  skyTop: HexColor
  sunColor: HexColor
  waterTint: HexColor
  objectColor: HexColor
}>

/** Passing preset resets unspecified fields to the selected preset. */
export type WaterOptions = { -readonly [K in keyof WaterSettings]?: K extends 'style' ? Style : WaterSettings[K] }
export type WaterColorKey = {[K in keyof WaterSettings]: WaterSettings[K] extends HexColor ? K : never}[keyof WaterSettings]
export const timelineKeys: readonly WaterTrack['key'][]
/** Sample unmuted channels before weather and lighting adjustments. */
export function timelineFrame(clip: WaterTimeline,time: number): WaterOptions
export const presets: Readonly<Record<Preset, Omit<WaterSettings, 'preset'>>>

export type OceanLook = 'northSea' | 'windsea' | 'swell' | 'toon' | 'atlantic' | 'passage' | 'stormlight' | 'pacific' | 'offshore' | 'crossing'
export type GameLook = 'lagoon' | 'paradise' | 'bubble' | 'facets' | 'pixel'
export const gameLooks: Readonly<Record<GameLook, Readonly<WaterOptions>>>
export function gamePatch(settings: WaterSettings, look: GameLook): WaterOptions
export function gameLookKey(settings: WaterSettings): GameLook | undefined
export const oceanLooks: Readonly<Record<OceanLook, Readonly<WaterOptions & {style: ResolvedStyle}>>>
/** Effective generator for this scene, quality and energy. Works in every style. */
export function activeWaveModel(settings: WaterSettings): Exclude<WaveModel, 'auto'>
/** New recipes use automatic waves. Legacy style 'fft' means Real-world with waveModel 'fft'. */
export function recipe(scene?: Scene, style?: Style, condition?: Condition, overrides?: WaterOptions): WaterSettings
/** Apply with sea.set to restyle the current scene. keepMotion preserves Open Sea waves and boat course. */
export function stylePatch(settings: WaterSettings, style: Style, options?: { condition?: Condition, keepMotion?: boolean, fromLook?: OceanLook, look?: OceanLook }): WaterOptions

export interface View {
  x: number
  z: number
  altitude: number
  yaw: number
  pitch: number
  fov: number
}
export const defaultView: Readonly<View>
export function frameTank(settings: Pick<WaterSettings, 'centerX' | 'centerZ' | 'width' | 'length' | 'bedDepth' | 'tankView' | 'waterline' | 'height'>, aspect: number, yaw?: number, pitch?: number): View
export interface TankFrame {
  yaw: number
  pitch: number
  zoom: number
}
export interface Environment {
  sun?: number
  bearing?: number
  intensity?: number
  color?: HexColor
  sky?: HexColor
  haze?: number
  image?: TexImageSource | null
}

export type Vector3 = [x: number, y: number, z: number]
export interface SurfaceSample {
  height: number
  normal: Vector3
  inside: boolean
  residual: number
  converged: boolean
}
export interface BodyState {
  kind: BodyKind
  x: number
  y: number
  z: number
  vy: number
  radius: number
  /** Body angles use radians. */
  yaw: number
  roll: number
  spin: number
  held: boolean
  submerged: number
  above?: boolean
  lastWake?: number
  wakeX?: number
  wakeZ?: number
}
export interface RenderStats {
  fps: number
  width: number
  height: number
  quality: Exclude<Quality, 'auto'>
}

export interface VesselState {
  x: number
  z: number
  heading: number
  speed: number
  distance: number
  /** Heading change in radians per second. */
  turnRate: number
  finished: boolean
}
export interface WakeSource {
  x: number
  z: number
  /** Degrees from +Z toward +X. */
  heading: number
  /** Metres per second, 0 to 60. */
  speed: number
  /** Length in metres, 2 to 112. Defaults to 28. */
  length?: number
}
/** Row-major metres of water, from min Z to max Z. Zero marks dry land. */
export interface PaintedDepth {
  readonly width: number
  readonly height: number
  readonly bounds: readonly [number,number,number,number]
  readonly data: readonly number[]
}
export const waterMaterials: Readonly<Record<'clear'|'blue'|'slate'|'jade'|'amber'|'pearl', Readonly<WaterOptions>>>
export function blendWater(a: WaterSettings,b: WaterSettings,t: number,scope?: 'finish'|'motion'|'lighting'|'all'): WaterOptions
export const waterTools: Readonly<Record<string, readonly string[]>>
export interface DepthMap {
  width: number
  height: number
  data: Float32Array
  bounds: [number,number,number,number]
}
export interface PlaybackSnapshot {
  readonly basin?: { elapsed:number, added:number, removed:number, initial:number, column:number[], fx:number[], fz:number[], froth:number[] }
  readonly light?: readonly (readonly number[])[]
  /** Bounded world-space wake history. Absent in a fresh scene. */
  readonly trails?: readonly (readonly number[])[]
  readonly time:number
  readonly clock:number
  readonly sequenceTime:number
  readonly sequencePlaying:boolean
  readonly weather: Readonly<Record<'storm'|'clouds'|'rain'|'haze',number>>
  readonly route: Readonly<{travelled:number,dx:number,dz:number}>
}
export interface WaterDiagnostics {
  readonly bands: readonly { wavelength:number, amplitude:number, frequency:number, direction:number, slope:number, variance:number }[]
  readonly rmsSlope: number
  readonly significantHeight: number
  readonly foldMargin: number
  readonly fft: boolean
  readonly lightParcels: number
  readonly textureBytes: Record<string,number>
  readonly gpuMs?: number | null
  /** Same completed frame as gpuMs. Null if timers are unsupported or pending. */
  readonly gpuPassMs?: Record<string,number> | null
  /** CPU time submitting passes. Excludes asynchronous GPU work. */
  readonly submissionMs?: Record<string,number>
  /** Submitted geometry, including instancing and off-screen passes. */
  readonly geometry?: {calls:number,triangles:number,points:number} | null
}
export interface WaterController {
  diagnostics(): WaterDiagnostics
  readonly volumeBalance: VolumeBalance | null
  resetVolume(): void
  readonly timelineTime: number
  readonly timelinePlaying: boolean
  /** Stop the playhead on this frame. Does not reset wave or object dynamics. */
  seekTimeline(seconds: number): void
  /** Returns false if there is no active clip. */
  playTimeline(on?: boolean): boolean
  /** Copies a grid. Pass null to restore the analytic shelf or constant depth. */
  setDepthMap(grid: DepthMap | null): void
  depthAt(x: number, z: number): number
  /** Depth of the collision floor in metres. Excludes decorative sand relief. */
  bedDepthAt(x: number, z: number): number
  /** Local painted current in metres per second, separate from physical waves. */
  flowAt(x: number,z: number): {x:number,z:number,roughness:number,foam:number}
  /** Drive an external hull on non-tank water. The built-in trawler takes precedence. */
  setWake(source: WakeSource | null): void
  /** Follow a mutable world position, or read one each step. Omit y to stay on the surface.
   * Return null while off water. Radius in metres (0.05–16), strength 0–2. Returns detach. */
  addTrail(position: TrailPosition | (()=>TrailPosition|null), options?: {radius?:number,strength?:number,id?:string,hull?:boolean}): ()=>boolean
  /** Clear visible history and restart tracking without removing emitters. */
  clearTrails(): void
  readonly vessel: VesselState | null
  resetVessel(): void
  /** User configuration before time and weather adjustments. */
  readonly settings: WaterSettings
  /** Snapshot after time and weather adjustments. */
  readonly conditions: WaterSettings
  set(options: WaterOptions): void
  sample(x: number, z: number): SurfaceSample
  ripple(x: number, z: number, amount?: number): void
  resetBodies(): void
  dispose(): void
}
export interface TrailPosition {x:number, y?:number, z:number}
export interface HelmSettings {
  view: 'free' | 'chase' | 'deck' | 'bridge' | 'bow'
  manual: boolean
  /** Engine command, 0 to 1. */
  throttle: number
  /** Steering command, -1 to 1. */
  rudder: number
}
export interface NavigationState extends HelmSettings {
  active: boolean
  available: boolean
}
export interface PlaybackMeasurement {
  width:number
  height:number
  quality:RenderStats['quality']
  durationMs:number
  frames:number
  fps:number
  medianMs:number
  p95Ms:number
  worstMs:number
}
export interface CanvasWater extends WaterController {
  /** Sample actual player ticks for 1 to 60 seconds at a fixed buffer size and tier. */
  measurePlayback(seconds?:number,signal?:AbortSignal):Promise<PlaybackMeasurement>
  /** Start or stop pass sampling. Returns true if GPU timers are active. CPU submission counters also work without timer support. */
  profile(enable?: boolean): boolean
  /** Isolate the material without changing the exported settings. */
  setEnvironmentEnabled(enabled: boolean): void
  readonly environmentEnabled: boolean
  helm(command?: Partial<HelmSettings> | null): boolean
  /** Follow the built-in trawler on a repeating 16 second shot. Pass false to hold the last camera offset. */
  trackBoat(enabled?: boolean): boolean
  readonly trackingBoat: boolean
  readonly navigation: Readonly<NavigationState>
  readonly view: View
  readonly cameraBasis: {
    eye: Vector3, forward: Vector3, rightAxis: Vector3, upAxis: Vector3, lens: [number,number]
  }
  readonly framing: TankFrame | null
  readonly stats: RenderStats
  readonly time: number
  readonly playing: boolean
  /** Procedural time, sky and automatic hull path. No transient bodies or inputs. */
  capturePlayback(): PlaybackSnapshot
  /** Resets transient bodies, splashes and manual steering. */
  restorePlayback(snapshot: PlaybackSnapshot): void
  readonly bodies: BodyState[]
  readonly controlsEnabled?: boolean
  /** Install pointer and wheel listeners once. */
  controls(): this
  bindEnvironment(environment?: Environment): void
  look(view: Partial<View>): void
  frame(options?: Partial<TankFrame>): void
  dive(): boolean
  surface(): void
  swim(forward: number, right: number, up?: number): void
  play(): void
  /** Pause realtime playback, advance by 0 to 1 seconds at the configured speed, and render. */
  step(seconds?: number): void
  pause(): void
  /** Suspend automatic drawing behind a covering UI. Explicit render, step and prepare still work. */
  setRenderingEnabled(enabled: boolean): void
  readonly renderingEnabled: boolean
  /** Queue the selected canvas shaders without advancing simulation time. */
  prepare(onProgress?: (remaining:number)=>void): Promise<void>
  readonly pendingShaders: number
  /** Request an optional shader in the background with no settings or clock changes. */
  preloadEffect(effect:'glow'|'material'): boolean
  render(): void
  sample(x: number, z: number, time?: number): SurfaceSample
  dropBody(kind: BodyKind, x: number, z: number): void
  /** Pointer positions are fractions of canvas width and height from the upper left. */
  pick(x: number, y: number): [x: number, z: number] | null
  grab(x: number, y: number): boolean
  moveHeld(x: number, y: number): void
  release(): void
}

export function water(canvas: HTMLCanvasElement, options?: WaterOptions): CanvasWater

// Structural host types allow standalone canvas users to omit Three.js entirely.
export interface HostObject {
  readonly isObject3D: boolean
  readonly position: {x: number, y: number, z: number}
  readonly rotation: {y: number, z: number}
}
export interface HostScene extends HostObject {
  readonly isScene: boolean
}
export interface HostCamera extends HostObject {
  readonly isPerspectiveCamera: boolean
  readonly aspect: number
}
export interface HostRenderer {
  render: (...args: never[]) => void
  getRenderTarget(): unknown
  setRenderTarget: (...args: never[]) => void
}
type HostClass = abstract new (...args: never[]) => object
type SceneTools = { Box3: HostClass, Vector3: HostClass }
export interface ThreeNamespace extends SceneTools {
  Mesh: HostClass
  PerspectiveCamera: HostClass
  RawShaderMaterial: HostClass
  WebGLRenderTarget: HostClass
}
export interface ScenePlan {
  options: Pick<WaterSettings, 'width' | 'length' | 'centerX' | 'centerZ'> & {mode: 'inherit', area: 'rectangle'}
  position: Vector3
  target: Vector3
  boundsClamped: boolean
}
export function inspectScene(three: SceneTools, scene: HostScene, camera: HostCamera, region?: HostObject): ScenePlan
export interface TerrainOptions {
  /** [min X, min Z, max X, max Z]. Defaults to the object's bounds. */
  bounds?: readonly [number,number,number,number]
  /** Longest dimension or [width, height], from 2 to 256. Defaults to 128. */
  resolution?: number | readonly [number,number]
  /** Depth cap in metres, below Y=0. Default 24. */
  maxDepth?: number
  /** Uncovered cells within bounds. Default maxDepth. */
  fillDepth?: number
  /** Additional dry margin and wet transition width in metres. */
  clearance?: number
  edgeWidth?: number
}
export function shapeBanks(map: PaintedDepth, clearance?: number, edgeWidth?: number): PaintedDepth
/** Bake the highest visible terrain surface, excluding other scene objects. */
export function terrainDepth(three: SceneTools & {Matrix4: HostClass}, ground: HostObject, options?: TerrainOptions): PaintedDepth
export interface BodyOptions {
  radius?: number
  density?: number
  shape?: BodyKind
}
export interface BoatPivot extends HostObject {
  readonly rotation: HostObject['rotation'] & {set(x: number, y: number, z: number, order: 'YXZ'): unknown}
}
export interface BoatDimensions {
  /** Give additional boats a unique ID to register their own wake and glow. */
  id?: string
  /** Keel stations ordered stern to bow. [position along +Z, full local beam], in metres. */
  sections?: readonly (readonly [number,number])[]
  /** Overall length in metres. Defaults to 8. */
  length?: number
  /** Beam in metres. Defaults to 29% of length. */
  beam?: number
  /** Vertical offset of the pivot above mean water, in metres. */
  waterline?: number
}
export interface ThreeWater<Mesh extends object = object> extends WaterController {
  readonly mesh: Mesh
  /** Bake a static terrain group, or pass null to restore the previous painted bed. */
  /** Static dry banks at Y=0. Auto bounds add clearance and edgeWidth (default 0.7 m).
   * Pass null to restore the previously active map. Exclude bridges and moving meshes. */
  setColliders(ground: HostObject | null, options?: TerrainOptions): PaintedDepth | null
  /** Call before rendering the host scene. Supply elapsed seconds or use the internal clock. */
  update(renderer: HostRenderer, camera: HostCamera, deltaSeconds?: number): void
  /** Host steers X, Z and yaw of a +Z facing root pivot. Returns a detach function. */
  attachBoat(object: BoatPivot, dimensions?: BoatDimensions): () => boolean
  /** Register a root-level body. The returned function removes its binding. */
  addBody(object: HostObject, options?: BodyOptions): () => boolean
}
export function addWater<T extends ThreeNamespace>(three: T, scene: HostScene, options?: WaterOptions): ThreeWater<InstanceType<T['Mesh']>>

export type TransferScope = 'water' | 'finish' | 'motion' | 'timeline' | 'zones' | 'map' | 'regions' | 'flow' | 'scene'
/** Read a Studio project, look or JSON text. Only the requested channels are returned. */
export function waterPatch(source: unknown, scope?: TransferScope): WaterOptions
export interface LiveControls {
  refresh(): void
  load(source: unknown, scope?: TransferScope): void
  dispose(): void
}
export function mountControls(sea: WaterController, parent?: Element | DocumentFragment): LiveControls

export interface OceanMeshOptions {
  /** Offset into the animation timeline, independent of wave phase. Defaults to time. */
  sequenceTime?: number
  /** Simulation time of the first frame. */
  time?: number
  /** Width and length of the square, in metres before displacement. */
  size?: number
  segments?: number
  /** Seconds of motion. Zero for a still. */
  duration?: number
  fps?: number
  x?: number
  z?: number
}
/** Export a finite ocean patch with surface normals and optional morph animation. */
export function oceanGLB(settings: WaterSettings, options?: OceanMeshOptions): Uint8Array

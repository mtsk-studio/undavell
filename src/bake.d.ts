import type {WaterController, WaterOptions, PaintedDepth, WaterZone, WaveModel, PlaybackSnapshot} from './index.js'

export interface SectionOptions {
  from: readonly [x:number, z:number]
  to: readonly [x:number, z:number]
  /** Endpoint-inclusive. Default 129, maximum 1025. */
  samples?: number
}
interface SectionPosition {
  x: number
  z: number
  /** Horizontal metres from the start. */
  distance: number
}
export interface SectionReading extends SectionPosition {
  wet: true
  converged: boolean
  /** Signed surface elevation and normal tilt in degrees. */
  height: number
  slope: number
  /** Optical and physical depths in metres from the mean plane. */
  optical: number
  bed: number
  /** Instantaneous water column, floored at zero. */
  depth: number
  /** Local zone velocities in metres per second. */
  flowX: number
  flowZ: number
  speed: number
  along: number
  /** Positive along the horizontal perpendicular (-dz, dx). */
  across: number
}
export interface WaterSection {
  length: number
  spacing: number
  points: (SectionReading | (SectionPosition & {wet:false}))[]
  wet: number
  unresolved: number
  shallowest: SectionReading | null
  deepest: SectionReading | null
  fastest: SectionReading | null
}
export function waterSection(sea: Pick<WaterController, 'sample'|'depthAt'|'bedDepthAt'|'flowAt'>, options: SectionOptions): WaterSection
export function sectionCSV(section: WaterSection): string

export interface ChannelPoint {
  x: number
  z: number
  /** Full width in metres. Defaults to 8. */
  width?: number
  /** Depth of the central bed below still water in metres. Defaults to 4. */
  depth?: number
  /** Signed flow in metres per second. Defaults to 0.85. */
  speed?: number
}
export interface ChannelOptions {
  /** Two to nine points along the water course. */
  points: ReadonlyArray<Readonly<ChannelPoint>>
  bounds?: readonly [number,number,number,number]
  /** Fraction of the radius used for the sloping bank, 0.05–1. */
  bank?: number
  /** Strength of tangent smoothing, 0–1. */
  smooth?: number
  /** Depth away from the channel, zero creates dry banks. */
  background?: number
  /** 16–256 samples on the longer side. */
  resolution?: number
  /** Include a matching rectangular footprint. Defaults to true. */
  fit?: boolean
  /** Include a replacement current layer stack. Defaults to true. */
  currents?: boolean
  /** Link the underwater floor to the resulting depth grid. Defaults to true. */
  link?: boolean
}
export type ChannelPath = Readonly<Required<Omit<ChannelOptions,'points'>> & {
  points: ReadonlyArray<Readonly<Required<ChannelPoint>>>
}>
export function channelPath(options: ChannelOptions): ChannelPath
export function channelSegments(options: ChannelOptions): readonly WaterZone[]
export function joinChannel(options: ChannelOptions, base: Pick<WaterOptions,'depthPaint'|'zones'>): ReturnType<typeof waterChannel>
export function waterChannel(options: ChannelOptions): WaterOptions & {depthPaint: PaintedDepth, bedFollowsDepth: boolean}

export interface MapOptions {
  /** World centre in metres. Defaults to the configured water centre. */
  x?: number
  z?: number
  /** Side of the square patch, in metres. Defaults to 48 for unbounded water. */
  size?: number
  /** Pixels along each edge, from 4 to 1024. Defaults to 128. */
  resolution?: number
  /** Repeat in XZ. Omits placement, local depth, zones and cutouts. */
  tile?: boolean
  /** Loop length in simulation seconds. Zero keeps the original phase speeds. */
  loop?: number
  /** Freeze wave settings at this simulation time, then propagate the waves. */
  time?: number
  clock?: number
  sequenceTime?: number
  weather?: Partial<PlaybackSnapshot['weather']>
  /** Fade frequencies approaching the grid's Nyquist limit. Defaults to true. */
  filter?: boolean
}
export interface MapMetadata {
  readonly resolution: number
  readonly size: number
  readonly step: number
  readonly x: number
  readonly z: number
  readonly time: number
  readonly sequenceTime: number
  readonly clock: number
  readonly loop: number
  readonly tile: boolean
  readonly filter: boolean
  readonly waveModel: Exclude<WaveModel,'auto'>
  readonly fftLengths: readonly number[]
  readonly maxOffset: number
  readonly maxDepth: number
}
export interface MapFrame {
  /** World-space offsets in metres, X Y Z. */
  displacement: Float32Array
  /** Unit normals in X Z Y order. Positive blue points up. */
  normal: Float32Array
  /** Foam potential, optical depth in metres, wet coverage. */
  masks: Float32Array
  /** Zone velocity in X and Z (m/s), roughness multiplier. */
  flow: Float32Array
}
export type MapKind = keyof MapFrame
export type MapFormat = 'png' | 'exr'
export interface MapPlan {
  readonly metadata: MapMetadata
  /** Elapsed simulation seconds after the initial sample. */
  frame(seconds?: number): MapFrame
}
export function waterMaps(settings: WaterOptions, options?: MapOptions): MapPlan
/** A level GLB patch for displacement, centred and UV mapped in world metres. */
export function mapGrid(metadata: MapMetadata, segments?: number): Uint8Array
export function mapInfo(metadata: MapMetadata, kind: MapKind, format?: MapFormat): {
  channels: string[]
  scale: number[]
  bias: number[]
}
export function encodeWaterMap(metadata: MapMetadata, frame: MapFrame, kind: MapKind, format?: MapFormat): Promise<Uint8Array>

export function bakeFlume(options: WaterOptions, progress?: (frame: number, count: number) => void): Promise<ArrayBuffer>
export function readVolume(buffer: ArrayBuffer): {
  count: number
  fps: 12
  size: 64
  bounds: number[]
  duration: number
  frame(time: number): Float32Array
  interpolate(time: number, dst?: Float32Array, mode?: 'repeat' | 'once' | 'pingpong'): Float32Array
}

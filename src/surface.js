import {flumeDefaults,flumeRanges} from './flume.js'
import {readSource,readRegions,bioDefaults,bioChoices,bioRanges} from './fields.js'
import {readLayers,waveProgram} from './layers.js'
import {normalizeRamp} from './ramp.js'
import {normalizeZones,plungeRun,landing} from './zones.js'
import {availableTracks,normalizeTimeline,advanceTimeline,atPosition} from './timeline.js'
import {normalizePaint,shoreline,shoreProfile} from './bathymetry.js'
import {fourier,waveGain} from './fourier.js'

// Undavell. World distances in metres, Y up, angles in degrees at the public boundary.
const originals = {
  'tropical-cove': { height: .24, chop: .64, wind: 38, speed: 1, ripples: .87, foam: .12,
    deep: '#003958', shoal: '#03b89d', depth: 2.1, clarity: 5.1, reflection: 1.08, glitter: 1,
    sun: 20, bearing: 15, clouds: .49, haze: .26, land: true, boat: true },
  'golden-hour': { height: .13, chop: .46, wind: 72, speed: .87, ripples: .46, foam: .03,
    deep: '#2b354f', shoal: '#497084', depth: 4, clarity: 3, reflection: 1.4, glitter: 1.15,
    sun: 6, bearing: 7, clouds: .37, haze: .36, land: true, boat: true },
  'blue-water': { height: .42, chop: .74, wind: 19, speed: 1, ripples: .85, foam: .45,
    deep: '#063968', shoal: '#0084aa', depth: 18, clarity: 4.5, reflection: .93, glitter: 1.2,
    sun: 33, bearing: -31, clouds: .29, haze: .14, land: false, boat: true },
  'squall': { scene:'ocean',height: .68, chop: .94, wind: -38, speed: 1.2, ripples: 1.28, foam: .88,
    deep: '#112739', shoal: '#397375', depth: 15, clarity: 3.2, reflection: 1.1, glitter: .6,
    sun: 18, bearing: 8, clouds: .96, haze: .73, land: true, boat: false }
}
const defaults={
  ...bioDefaults,...flumeDefaults,
  colorRamp:null,rampAmount:1,depthPaint:null,zones:normalizeZones([]),zoneDrift:0,timeline:null,
  windAlignment:0,kelvinWake:1,wakeGlow:0,bubblePlume:0,diveLamp:0,
  causticFocus:1,shaftSpread:1,bedGrain:1,particleDrift:.083,schoolSpeed:1,schoolSpread:1,
  causticScale:1,causticSpeed:1,shaftTint:'#ffffff',floorTint:'#ffffff',overheadGain:1,diveFalloff:1,particleSize:1,
  weatherTrack:Object.freeze(['storm','overcast','windy','clear','breeze','storm','rain','clear']),weatherEase:1,windResponse:1,
  absorbRed:0,
  absorbGreen:0,
  absorbBlue:0,
  scatterTint:"#3ec8ca",
  scatterPower:0,
  ior:1.333,
  fresnelPower:5,
  mirrorWarp:1,
  mirrorTint:"#ffffff",
  glintTint:"#ffffff",
  glintLimit:0,
  breakBias:0,
  foamScale:1,
  foamEdge:1,
  foamCover:1,
  shadowTint:"#ffffff",
  lightTint:"#ffffff",
  iridescence:0,
  filmWidth:1,
  swellTurn:0,
  bandGain:1,waveGroups:0,windBuild:0,crestFocus:0,calmCrests:0,ridgeDetail:0,calmHeight:1,
  orbitalChop:0,
  fftVariation:0,
  swellPeriod:0,
  crestTint:'#34cfb6',crestMix:0,glintBreakup:0,glintScatter:0,lensBloom:0,
  windGrain:0,
  rippleCoupling:0,
  rippleDispersion:0,
  rippleFilter:0,
  distantWaves:0,
  slopeMask:0,skySoftness:0,
  foamCarry:0,
  foamTransport:0,
  hullContact:0,
  currentTurn:0,
  windPeak:1,
  peakShape:2.8,
  oceanBand:1,
  rollerBand:1,
  windBandGain:1,
  chopBand:1,
  rippleBand:1,

  renderScale:1,reflectionScale:1,frameRate:'auto',
  scene:'cove',hour:-1,weatherCycle:false,crossing:'connected',underwaterView:false,
  gameCells:0,gameFacets:0,gamePixel:0,gameSparkle:0,gameFoam:1,gameDepth:1,
  rainStreaks:1,rainSize:1,rainImpact:1,lightning:1,skylight:1,
  stormLift:0,stormWindow:1,stormTint:0,mistHeight:1,
  wakeTrail:1,wakeDuration:9,wakeSpread:1,wakeDrift:.35,
  gameStyle:0,gameTint:'#4cded4',gameLines:.72,gameScale:1,gameFinish:0,sunPeak:62,ink:0,skyBands:7,cloudInk:.78,inkWeight:.55,brushScale:1,brushFlow:1,paintBreaks:.61,
  filmGrade:0,nightLift:1,roughness:1,waterContrast:1,waterChroma:1,foamTint:'#effbff',
  basinRelief:0,bankCover:0,shoreDamping:.82,shoreRange:2.5,shoreFade:.065,bedFollowsDepth:false,shelf:false,shoreDepth:.45,shelfWidth:65,shelfOffset:0,shelfAngle:9,shelfRoughness:.35,shoreTransparency:.78,shoreFoam:.45,
  waveModel:'standard',fftEnergy:1,fftSpread:.58,swellMix:0,facetResponse:0,waveSeed:0,gustiness:1,gustScale:1,crossRipples:0,cloudHeight:0,shortWaves:1,crossSwell:1,grainScale:1,rippleSpeed:1,sprayAmount:1,crestSpray:0,surfaceFilter:0,wakeSplit:0,wakeFoam:1,wakeStrength:1,
  swellBalance:1,glintExposure:16,mistDrift:1,microDetail:1,draft:1.05,stability:1,hullInertia:0,stormSwell:1,
  exposure:1,sunSpread:1,glintSize:1,cloudDepth:1,cloudTower:1,heading:36,shipX:-8,shipZ:44,wash:1,
  shipSpeed:0,sailingLimit:0,followBoat:true,bloom:.32,foamLife:1.65,crestLight:1,streaks:.68,
  landShadows:true,motes:.42,fallsHeight:11,flow:.92,mist:.63,vegetation:.8,bedRelief:.66,shimmer:1,studioLight:true,
  area:'infinite',tankView:'orbit',waterline:.38,tankLife:false,transmission:.42,bubbles:.4,width:32,length:28,centerX:0,centerZ:14,mode:'complete',style:'natural',quality:'auto',weather:'manual',
  tankRefraction:0,tankFade:0,surfaceSeal:0,bubbleSize:1,bubbleSpeed:1,marbling:0,contactFoam:0,
  splashSize:1,splashPigment:.86,splashCrown:0,splashCohesion:0,
  physics:'physical',density:1025,bodyDensity:415,gravity:9.81,drag:1.6,bounce:.65,
  drop:5,object:'none',objectColor:'#ffd964',current:0,scale:1,impact:1,
  intensity:1,sunSize:1,halo:1,sunColor:'#fff7e9',cloudSpeed:1,cloudScale:1,cloudType:'cumulus',
  storm:0,rain:0,flash:true,cycle:0,stars:.85,skyTop:'#0c50ab',cloudShadow:.5,
  glow:'#22f6e6',emission:.12,steps:5,opacity:1,
  coral:.62,simpleBed:false,underwater:true,bedDepth:9,bed:'sand',fish:27,plants:.72,shafts:.8,particles:.5,
  visibility:24,waterTint:'#006986',caustics:1,swimSpeed:1.6,rocks:.48,
  ...originals['tropical-cove']
}
const tank={scene:'tank',area:'tank',width:12,length:6,centerZ:0,bedDepth:4,land:false,boat:false,mode:'plain',
  depth:2.3,scale:.67,wind:62,deep:'#013856',shoal:'#10beca',waterTint:'#007f99',
  clarity:5.7,ripples:.7,height:.28,foam:.07,drop:3.5,density:1000,objectColor:'#ffb142'}
const tuned={
  'tropical-cove':{},
  'golden-hour':originals['golden-hour'],
  'blue-water':{...originals['blue-water'],scene:'ocean',style:'game'},
  squall:{...originals.squall,storm:.85,rain:.55,cloudType:'front',scale:1.5},
  'reef-shelf':{height:.105,ripples:.64,depth:1.2,shoal:'#22bda2',sun:42,bedDepth:6,fish:65,rocks:.82,plants:.93,clarity:8,boat:false,visibility:32,caustics:1.6},
  'polar-night':{scene:'ocean',sun:-16,bearing:7,clouds:.22,reflection:1.3,boat:false,height:.18,ripples:.53,deep:'#02152c',shoal:'#0b3965',skyTop:'#172140',waterTint:'#062544',bed:'stone',fish:9},
  'living-light':{style:'fantasy',sun:-13,bearing:9,height:.28,clouds:.24,boat:false,deep:'#120d3c',shoal:'#152464',glow:'#0affec',emission:1.35,skyTop:'#57369d',bed:'crystal',waterTint:'#241966',shafts:1.2},
  'violet-hour':{style:'fantasy',sun:4,height:.17,glow:'#ff84eb',emission:.98,clouds:.5,boat:false,deep:'#342161',shoal:'#8471cc',skyTop:'#9956e1',bed:'crystal',waterTint:'#412684'},
  'cel-coast':{style:'anime',ink:1,cloudInk:.88,inkWeight:.62,height:.29,foam:.63,ripples:.28,deep:'#0555ad',shoal:'#00e2d3',clouds:.54,steps:5,sun:35},
  'glass-tank':tank,
  'acid-bath':{...tank,style:'fantasy',tankView:'section',deep:'#06311b',shoal:'#90ee29',waterTint:'#3e960f',glow:'#b6ff29',emission:.84,bubbles:.86,scale:1,height:.36,wind:-60},
  'arctic-drift':{...tank,tankLife:true,transmission:.84,fish:18,plants:.41,rocks:.72,width:14,length:8,bedDepth:5.5,mode:'reflection-only',sun:9,clouds:.6,deep:'#151e56',shoal:'#7dcffe',waterTint:'#194397',height:.44,ripples:.78,scale:.94,bubbles:.23},
  'river-falls':{scene:'falls',height:.105,chop:.53,scale:.62,boat:false,land:true,depth:1.45,clarity:6,shoal:'#12a794',deep:'#042733',waterTint:'#08685d',sun:35,bearing:18,clouds:.3,density:1000,bedDepth:4.5,rocks:.81,fish:5,plants:.33,reflection:1.26,ripples:.64},
  'mangrove':{scene:'swamp',motes:.91,height:.067,scale:.79,wind:4,boat:false,land:true,depth:1.2,clarity:2.1,shoal:'#4c6844',deep:'#081f1b',waterTint:'#3f5c42',haze:.55,reflection:1.47,ripples:.24,density:1000,bedDepth:1.2,bed:'mud',visibility:4,plants:.68,rocks:.13,fish:7,sun:13,bearing:11,skyTop:'#798e97'},
  'jade-oasis':{scene:'oasis',height:.074,scale:.85,boat:false,land:true,depth:1.47,shoal:'#29cbb2',deep:'#023950',waterTint:'#177b83',sun:38,bearing:-15,density:1000,bedDepth:2.6,bed:'sand',fish:0,plants:0,rocks:0,bedRelief:.49,particles:.12,ripples:.48,foam:.025,clarity:6.45,reflection:1.32,glitter:1.46,caustics:1.16,skyTop:'#2263a4'},
  'cel-tank':{...tank,style:'anime',ink:1,cloudInk:.88,inkWeight:.62,steps:5,foam:.71,height:.43,deep:'#042389',shoal:'#00e6fb',waterTint:'#0185d3',bubbles:.22}
}
export const presets=Object.fromEntries(Object.entries(tuned).map(([id,v])=>[id,{...defaults,...v}]))
export const choices={
  ...bioChoices,
  scene:['ocean','cove','falls','swamp','oasis','tank'],crossing:['connected','separate'],
  area:['infinite','rectangle','ellipse','tank'],tankView:['orbit','section'],mode:['complete','included','current','inherit','reflection-only','plain'], style:['natural','game','fantasy','anime'],waveModel:['auto','standard','fft'],
  physics:['physical','game','cartoon','off'],object:['none','ball','crate'],
  quality:['auto','low','balanced','high','ultra'],frameRate:['auto','30','60','native'],cloudType:['cumulus','cirrus','front'],
  weather:['manual','clear','breeze','windy','overcast','rain','storm'],bed:['sand','stone','crystal','abyss','mud']
}
export const ranges = {
  ...bioRanges,...flumeRanges,
  windAlignment:[0,1,.01],kelvinWake:[0,1,.01],wakeGlow:[0,2,.01],bubblePlume:[0,1,.01],diveLamp:[0,2,.01],
  causticFocus:[.25,3,.01],shaftSpread:[.25,4,.01],bedGrain:[0,2,.01],particleDrift:[-.6,.6,.001],schoolSpeed:[0,3,.01],schoolSpread:[.3,2,.01],
  causticScale:[.25,4,.01],causticSpeed:[0,3,.01],overheadGain:[0,2,.01],diveFalloff:[.1,3,.01],particleSize:[.25,3,.01],
  weatherEase:[.1,8,.1],windResponse:[0,2,.01],
  absorbRed:[0,2,0.005],
  absorbGreen:[0,2,0.005],
  absorbBlue:[0,2,0.005],
  scatterPower:[0,2,0.01],
  ior:[1,2.2,0.001],
  fresnelPower:[1,10,0.05],
  mirrorWarp:[0,2,0.01],
  glintLimit:[0,2,0.01],
  breakBias:[-1,1,0.01],
  foamScale:[0.2,5,0.01],
  foamEdge:[0.2,3,0.01],
  foamCover:[0,2,0.01],
  iridescence:[0,1,0.01],
  filmWidth:[0.1,5,0.01],
  swellTurn:[-180,180,1],
  bandGain:[0,2,.01],waveGroups:[0,1,.01],windBuild:[0,1,.01],crestFocus:[0,1,.01],calmCrests:[0,1,.01],ridgeDetail:[0,1,.01],calmHeight:[0,1,.01],
  orbitalChop:[0,1,.01],
  fftVariation:[0,1,.01],
  swellPeriod:[0,24,.1],
  crestMix:[0,1,.01],glintBreakup:[0,1,.01],glintScatter:[0,1,.01],lensBloom:[0,1,.01],
  windGrain:[0,1,.01],
  rippleCoupling:[0,1,.01],
  rippleDispersion:[0,1,.01],
  rippleFilter:[0,1,.01],
  distantWaves:[0,1,.01],
  slopeMask:[0,1,.01],skySoftness:[0,1,.01],
  foamCarry:[0,1,.01],
  foamTransport:[0,1,.01],
  hullContact:[0,1,.01],
  rampAmount:[0,1,.01],currentTurn:[-180,180,1],zoneDrift:[0,1,.01],
  windPeak:[0.5,2,0.01],
  peakShape:[1,8,0.1],
  oceanBand:[0,2,0.01],
  rollerBand:[0,2,0.01],
  windBandGain:[0,2,0.01],
  chopBand:[0,2,0.01],
  rippleBand:[0,2,0.01],

  renderScale:[.5,1.5,.05],reflectionScale:[.25,1.5,.05],
  gameCells:[0,1,.01],gameFacets:[0,1,.01],gamePixel:[0,1,.01],gameSparkle:[0,1,.01],gameFoam:[0,2,.01],gameDepth:[.15,3,.01],
  rainStreaks:[0,2,.01],rainSize:[.35,2,.05],rainImpact:[0,2,.01],lightning:[0,2,.01],skylight:[0,2,.01],
  stormLift:[-9,35,.5],stormWindow:[.2,2,.01],stormTint:[0,1,.01],mistHeight:[.15,3,.01],
  wakeTrail:[0,2,.01],wakeDuration:[1,20,.1],wakeSpread:[.3,2.5,.01],wakeDrift:[0,1,.01],
  gameStyle:[0,1,.01],gameLines:[0,1,.01],gameScale:[.3,3,.01],gameFinish:[0,1,.01],sunPeak:[20,84,.5],ink:[0,1,.01],skyBands:[2,16,1],cloudInk:[0,1,.01],inkWeight:[0,1,.01],brushScale:[.25,4,.01],brushFlow:[0,2,.01],paintBreaks:[0,1,.01],
  filmGrade:[0,1,.01],nightLift:[0,1,.01],roughness:[.25,2,.01],waterContrast:[.5,1.75,.01],waterChroma:[0,2,.01],
  basinRelief:[0,1,.01],bankCover:[0,1,.01],shoreDamping:[0,1,.01],shoreRange:[.1,16,.1],shoreFade:[0,.5,.005],shelfWidth:[1,500,.5],shoreDepth:[0,24,.05],shelfOffset:[-250,250,.5],shelfAngle:[-180,180,1],shelfRoughness:[0,1,.01],shoreTransparency:[0,1,.01],shoreFoam:[0,1,.01],
  fftEnergy:[0,2,.01],fftSpread:[0,1,.01],swellMix:[0,1,.01],facetResponse:[0,1,.01],waveSeed:[0,999,1],gustiness:[0,1.5,.01],shortWaves:[0,1.75,.01],crossSwell:[.35,1.65,.01],grainScale:[.4,2.4,.01],rippleSpeed:[0,2,.01],
  sprayAmount:[0,2,.01],crestSpray:[0,2,.01],surfaceFilter:[0,1,.01],wakeSplit:[0,1,.01],wakeFoam:[0,2,.01],wakeStrength:[0,2,.01],
  swellBalance:[0,2.5,.01],glintExposure:[0,50,1],mistDrift:[0,3,.01],
  gustScale:[.25,4,.01],crossRipples:[0,1,.01],cloudHeight:[0,3000,10],
  microDetail:[0,2,.01],draft:[.2,3,.01],stability:[.25,3,.01],hullInertia:[0,1,.01],stormSwell:[0,1.5,.01],
  exposure:[.35,2,.01],sunSpread:[.35,2.5,.01],glintSize:[.25,2.5,.01],cloudDepth:[0,2,.01],cloudTower:[0,2,.01],
  shipSpeed:[0,12,.1],sailingLimit:[0,1000,10],bloom:[0,2,.01],foamLife:[0,3,.05],crestLight:[0,2,.01],streaks:[0,2,.01],
  heading:[-180,180,1],shipX:[-40,40,.5],shipZ:[23,160,.5],wash:[0,2,.01],
  hour:[-1,23.99,.01],motes:[0,1,.01],fallsHeight:[4,22,.5],flow:[.1,2,.01],mist:[0,1,.01],vegetation:[0,1,.01],bedRelief:[0,1,.01],shimmer:[0,2,.01],
  waterline:[.06,.9,.01],transmission:[0,1,.01],bubbles:[0,1,.01],width:[1,500,.5],length:[1,500,.5],centerX:[-250,250,.5],centerZ:[-250,250,.5],height:[0,1,.005],chop:[0,1,.01],wind:[-180,180,1],speed:[0,2,.01],ripples:[0,1.5,.01],
  tankRefraction:[0,1,.01],tankFade:[0,5,.01],surfaceSeal:[0,1,.01],bubbleSize:[.3,5,.05],
  bubbleSpeed:[0,4,.05],marbling:[0,1,.01],contactFoam:[0,2,.01],
  splashSize:[.25,5,.05],splashPigment:[0,1,.01],splashCrown:[0,2,.01],splashCohesion:[0,1,.01],
  foam:[0,1,.01],depth:[.5,24,.1],clarity:[.5,15,.1],reflection:[0,2,.01],glitter:[0,2,.01],
  sun:[-25,80,1],bearing:[-180,180,1],clouds:[0,1,.01],haze:[0,1,.01],
  density:[100,2000,5],bodyDensity:[50,3500,5],gravity:[.1,24,.01],drag:[0,8,.1],bounce:[0,1,.01],
  drop:[1,15,.1],current:[-2,2,.01],scale:[.4,3,.01],impact:[0,2,.01],intensity:[0,2,.01],sunSize:[.25,4,.01],
  halo:[0,3,.01],cloudSpeed:[0,5,.01],cloudScale:[.25,3,.01],cloudShadow:[0,1,.01],
  storm:[0,1,.01],rain:[0,1,.01],cycle:[0,600,1],stars:[0,1,.01],emission:[0,2,.01],steps:[2,12,1],opacity:[0,1,.01],
  coral:[0,1,.01],bedDepth:[1,60,.1],fish:[0,120,1],plants:[0,1,.01],rocks:[0,1,.01],shafts:[0,2,.01],particles:[0,1,.01],
  visibility:[3,65,.5],caustics:[0,2,.01],swimSpeed:[.5,10,.1]
}
for(const item of [...Object.values(ranges),...Object.values(choices),...Object.values(presets)]) Object.freeze(item)
Object.freeze(presets)
Object.freeze(ranges)
Object.freeze(choices)
export const timelineKeys=availableTracks(ranges,presets['tropical-cove'])
export function timelineFrame(clip,time){
  const sequence=normalizeTimeline(clip,ranges,timelineKeys)
  if(!sequence||!Number.isFinite(time)||time<0||time>sequence.duration)
    throw RangeError('Choose a time within the timeline')
  return atPosition(sequence,time,ranges)
}

export function resolve(changes={},previous) {
  // Legacy files combined Real-world and the FFT generator into one style.
  if(changes.style==='fft')changes={...changes,style:'natural',waveModel:'fft'}
  if(changes.style==='cinematic')changes={...changes,style:'fantasy'}
  const preset = changes.preset ?? previous?.preset ?? 'tropical-cove'
  if(typeof preset!=='string'||!Object.hasOwn(presets,preset)) throw new RangeError('Unknown preset '+preset)
  const next = {preset,...(changes.preset===undefined && previous ? previous : presets[preset])}
  for(const [k,v] of Object.entries(changes)){
    if(k==='preset') continue
    if(k==='weatherTrack'){
      if(!Array.isArray(v)||v.length!==8||!Array.from(v).every(item=>Object.hasOwn(weatherProfiles,item)&&typeof item==='string'))throw RangeError('Choose eight valid weather conditions')
      next[k]=previous?.weatherTrack&&v.every((value,i)=>value===previous.weatherTrack[i])?previous.weatherTrack:Object.freeze([...v])
      continue
    }
    if(k==='bioSource'){next[k]=readSource(v);continue}
    if(k==='regions'){next[k]=readRegions(v);continue}
    if(k==='waveLayers'||k==='finishLayers'){next[k]=readLayers(v,k==='waveLayers');continue}
    if(k==='colorRamp'){next.colorRamp=normalizeRamp(v);continue}
    if(k==='zones'){next.zones=normalizeZones(v);continue}
    if(k==='timeline'){next.timeline=normalizeTimeline(v,ranges,timelineKeys);continue}
    if(k==='depthPaint'){next.depthPaint=normalizePaint(v);continue}
    if(!Object.hasOwn(presets[preset],k)) throw new TypeError('Unknown setting '+k)
    const r = ranges[k]
    const valid = choices[k]?choices[k].includes(v):r ? Number.isFinite(v)&&v>=r[0]&&v<=r[1]&&(r[2]!==1||Number.isInteger(v)) :
      typeof next[k]==='boolean' ? typeof v==='boolean' : typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)
    if(!valid) throw new RangeError('Invalid '+k+' setting')
    next[k]=v
  }
  return Object.freeze(next)
}

export function inside(s,x,z){
  const a=Math.abs(x-s.centerX)*2/s.width,b=Math.abs(z-s.centerZ)*2/s.length
  return s.area==='infinite'||(s.area==='ellipse'?a*a+b*b<=1:Math.max(a,b)<=1)
}

export const rad = Math.PI/180
// Irregular bands of travelling gravity waves. Values are wavelength, relative
// amplitude, angle away from the wind, and initial phase in radians.
const bands = [
  [18.4,.44,0,1.73],[12.8,.30,22,4.12],[9.1,.28,-27,3.39],[7.4,.25,3,.21],
  [5.2,.19,42,2.38],[4.13,.13,-12,5.72],[3.56,.115,-51,1.95],[2.8,.095,19,4.83],
  [2.25,.08,-8,2.2],[1.77,.07,61,5.41],[1.43,.055,-32,1],[1.19,.046,15,3.24],
  [.94,.033,-2,4.5],[.81,.028,46,.85],[.69,.026,-55,2.71],[.58,.018,27,1.44]
]
// Offshore energy is shared between nearby frequencies and headings.
// Their phase differences produce finite crests and moving groups. The
// longest components are more tightly aligned than the younger wind sea.
// The first 12 carry most of the hull motion and waterline displacement.
const offshoreBands = [
  [33.54,.354,-11,2.17],[27.81,.318,-2,5.62],[22.37,.211,39,1.32],[18.19,.206,-16,3.69],
  [14.52,.224,3,.83],[12.35,.185,16,5.01],[10.87,.188,-8,.25],[9.73,.157,-22,4.37],
  [8.35,.149,4,2.75],[7.32,.129,23,5.83],[6.81,.119,-12,1.55],[5.84,.115,9,3.82],
  [5.28,.092,-17,4.85],[4.85,.093,27,.63],[4.12,.081,-5,2.13],[3.58,.065,-47,5.51],
  [3.32,.062,15,1.57],[2.96,.054,-21,3.24],[2.72,.047,-2,4.76],[2.53,.041,32,.28],
  [2.31,.036,-42,5.31],[2.02,.031,5,3.98],[1.88,.029,-15,1.08],[1.69,.025,52,2.57],
  [1.51,.022,18,4.19],[1.36,.02,-28,3.48],[1.23,.017,-7,5.12],[1.17,.015,39,1.71],
  [1.013,.013,-46,.16],[.91,.012,13,4.2],[.77,.01,-22,2.81],[.628,.008,54,1.39]
]
// An older oblique swell crosses a shorter local sea. Neighbouring
// wavelengths beat against each other at their own finite-depth rates.
// Keep both spectra ordered by wavelength so their interpolation is
// ordered too, including during edits to the displacement bandwidth.
// Rows use metres, relative amplitude, degrees off wind and radians.
const mixedBands=[
  [42.63,.322,-28,4.63],[34.86,.269,-15,.96],[30.47,.237,46,2.54],[24.27,.189,-37,5.87],
  [17.93,.215,9,3.31],[16.36,.208,58,1.41],[12.54,.173,-5,5.32],[10.21,.169,-41,2.76],
  [9.16,.147,27,.47],[7.09,.138,-14,4.91],[6.44,.111,7,2.31],[5.98,.116,49,.16],
  [5.19,.101,-28,1.62],[4.36,.086,18,5.89],[4.08,.077,-8,.76],[3.73,.068,-57,2.63],
  [3.06,.063,36,4.41],[2.91,.053,-19,.52],[2.52,.046,5,5.16],[2.41,.041,61,1.41],
  [2.09,.034,-37,3.36],[1.96,.031,-4,1.19],[1.77,.029,27,4.63],[1.48,.024,-54,.55],
  [1.42,.021,11,3.71],[1.23,.019,43,5.92],[1.08,.016,-23,1.77],[.99,.014,4,3.84],
  [.92,.013,-60,5.21],[.78,.011,34,2.32],[.71,.009,-12,.78],[.59,.008,56,4.19]
]
export const waveCount = offshoreBands.length
// Keep a phase choice stable when the weather or the quality tier changes.
function seaPhase(seed,index){
  if(!seed)return 0
  let bits=Math.imul(seed,0xade40b91)^Math.imul(index+1,0x1bf5a6f5)
  bits=Math.imul(bits^(bits>>>16),0x7feb352d)
  return ((bits^(bits>>>15))>>>0)*(2*Math.PI/4294967296)
}
// Wavelength factor, directional spread, dispersion rate and small-wave decay.
const profiles={
  natural:[1,1,1,1],game:[1.34,.73,1.14,.68],fantasy:[1.14,1.62,.71,1.23],
  // Keep the long, clean silhouettes. Use the physical dispersion rate.
  anime:[1.67,.56,1,.26]
}
// Do not switch generators as the camera moves or Auto changes the draw
// resolution. Abrupt changes would jump the waves underneath moving hulls.
export function activeWaveModel(settings){
  if(settings.fftEnergy===0||settings.waveModel==='standard')return 'standard'
  if(settings.waveModel==='fft')return 'fft'
  const offshore=settings.scene==='ocean'&&settings.area!=='tank'
  const spectral=settings.quality==='ultra'||settings.quality==='high'||(offshore&&(settings.quality!=='low'||settings.windAlignment>0))
  return spectral?'fft':'standard'
}

// Each water instance owns its transform buffers. A change to lighting
// or wave energy can reuse its plan, random phases and dispersion table.
const planKeys=['windAlignment','oceanBand','rollerBand','windBandGain','chopBand','rippleBand','swellTurn','currentTurn','windPeak','peakShape','scene','area','width','length','quality','scale','wind','waveSeed','current','gravity','bedDepth','crossSwell','fftSpread']
// Both renderers use exactly the same invalidation boundary. Color, camera,
// brush, mask and lighting changes leave the CPU and FFT wave buffers intact.
const waveKeys=['waveLayers','bandGain','height','chop','storm','style','physics','waveModel','swellMix','swellBalance','swellPeriod','waveGroups','windBuild','crestFocus','calmCrests',
  'shortWaves','orbitalChop','fftVariation','stormSwell','foamLife','fftEnergy','kelvinWake','wakeStrength','fallsHeight','flow',...planKeys]
export function waveChange(a,b){
  // Only switching on the estimator needs a new set of projection weights.
  // Its strength can then animate in the shaders with no FFT work.
  if((a.foamTransport>0)!==(b.foamTransport>0))return true
  for(const k of waveKeys)if(a[k]!==b[k])return true
  return false
}
// Lengthen just the incoming swell, leaving the local wind spectrum alone.
// Solve the finite-depth dispersion relation in the water's rest frame.
// A current changes the observed period later, in the shared phase table.
function swellStretch(s,blend,scale){
  const fundamental=(offshoreBands[0][0]*(1-blend)+mixedBands[0][0]*blend)*scale
  const k0=2*Math.PI/fundamental
  const target=(2*Math.PI/s.swellPeriod)**2/s.gravity
  if(target>=k0*Math.tanh(k0*s.bedDepth))return 0
  // k*tanh(k*d) increases from zero to the original carrier frequency
  // squared / gravity. Only solve when rebuilding an extended wave train.
  let lo=target,hi=k0
  for(let j=0;j<32;j++){
    const k=(lo+hi)*.5
    if(k*Math.tanh(k*s.bedDepth)<target)lo=k
    else hi=k
  }
  return Math.log(k0/((lo+hi)*.5))
}
// JONSWAP spectral density relative to the peak of the PM envelope.
// The Gerstner train is spaced roughly logarithmically (df scales
// with f), so amplitudes use sqrt(f*S(f)). Ratios cancel the units.
export function jonswapBand(ratio,gamma){
  const sigma=ratio<1?.07:.09
  const lobe=Math.exp(-.5*((ratio-1)/sigma)**2)
  const r4=ratio**-4
  return Math.sqrt(r4*Math.exp(1.25*(1-r4))*gamma**lobe)
}
export function spectrum(settings,previous,makeWind=fourier) {
  // Offshore motion depends on the sea state. Pigments and lighting do
  // not affect the displacement, buoyancy, or phase speed of a wave.
  const offshore=settings.area!=='tank'&&settings.scene==='ocean'
  // A finish cannot change the physical wave train under a swimmer or
  // floating prop. Keep the old shape profiles for nonphysical playback.
  const [stretch,spread,rate,tail]=profiles[offshore||settings.physics==='physical'?'natural':settings.style]
  const {height,wind,chop} = settings
  const train=offshore?offshoreBands:bands
  const crest=offshore?(settings.crestFocus??0)*chop:0
  const pinch=.88*crest*(settings.storm+(1-settings.storm)*(settings.calmCrests??0))
  let fft=null,fftConfig=null
  if(activeWaveModel(settings)==='fft'&&height>0){
    const reuse=previous?.fft&&!!previous.fft.orbit===(offshore&&settings.orbitalChop>0)&&
      planKeys.every(k=>settings[k]===previous.fftConfig[k])
    fft=reuse?previous.fft.retune(settings):makeWind(settings)
    fftConfig=reuse?previous.fftConfig:Object.fromEntries(planKeys.map(k=>[k,settings[k]]))
  }
  const waves = new Float32Array(train.length*4)
  const phase = new Float32Array(train.length*2)
  // A phase rotation gives three earlier samples along the drifting foam
  // trajectory. Reuse it at every vertex and keep paused renders deterministic.
  const lag=new Float32Array(train.length*2)
  let steepness=0,slopeVariance=0,packetVariance=0
  const blend=offshore?settings.swellMix:0
  const extension=offshore&&settings.swellPeriod?swellStretch(settings,blend,settings.scale*stretch):0
  // Weight existing modes without retiming them as the wind builds.
  // At intermediate wind a narrower peak gives a distinct wave train.
  const fetch=offshore?(settings.windBuild??0)*settings.storm:0
  const building=4*settings.storm*(1-settings.storm)
  const gamma=1+Math.max(0,settings.peakShape-1)*(.72+.72*building)
  let peakOmega,leaderLength,leaderDirection
  const custom=waveProgram(settings.waveLayers,settings.bandGain),peaks=custom.length?new Float32Array(16):null
  train.forEach(([length,weight,offset,seed],i)=>{
    if(blend){
      const group=mixedBands[i]
      length+=blend*(group[0]-length)
      weight+=blend*(group[1]-weight)
      offset+=blend*(group[2]-offset)
      seed+=blend*(group[3]-seed)
    }
    let direction=offset*spread*settings.crossSwell+settings.swellTurn*Math.min(1,Math.max(0,(length-4)/8))
    // Taper the log-wavelength shift to zero before the short modes.
    // A monotone taper keeps the near-to-far frequency cutoff valid.
    if(extension&&i<8){
      const u=i/8
      length*=Math.exp(extension*(1-u*u*(3-2*u)))
    }
    // Oblique pairs beat in both space and time. Draw their spacing and
    // crossing angles once from the sea seed. Move the shorter wavelength
    // toward its neighbour in log space so the bandwidth order is intact.
    // Each member still obeys its own finite-depth dispersion relation.
    if(offshore&&settings.waveGroups>0&&i<18){
      if(i%2===0){
        leaderDirection=direction
        leaderLength=length
      }else{
        const u=seaPhase(settings.waveSeed+779,i)/(2*Math.PI)
        const v=seaPhase(settings.waveSeed+1021,i)/(2*Math.PI)
        const amount=settings.waveGroups
        const side=(v<.5?-1:1)*(9+Math.abs(v-.5)*56)*settings.crossSwell
        direction+=amount*((leaderDirection-direction+540)%360-180+side)
        length*=Math.pow(leaderLength/length,amount*(.33+.48*u))
      }
    }
    const layer=custom[i]
    if(layer){
      direction=layer.direction-wind
      length=layer.length/(settings.scale*stretch)
      seed=layer.phase
      peaks[i]=1+.18*layer.crest
    }
    const angle = (wind+direction)*rad
    const k = Math.PI*2/(length*settings.scale*stretch)
    // Weather changes energy only. Keeping direction, frequency and phase
    // stable avoids waves sliding sideways as the front passes.
    const gain=offshore?1+settings.storm*settings.stormSwell*(i<5?.30:i<14?.15:0):1
    // Leave the long waves intact when changing the short wind sea.
    const short=offshore?1+(settings.shortWaves-1)*Math.min(1,Math.max(0,(i-6)/8)):1
    // Vary the long train independently of the wind ripples. The shoulder
    // tapers across several neighbouring frequencies so the two overlap.
    const swell=offshore?1+(settings.swellBalance-1)*Math.min(1,Math.max(0,(9-i)/6)):1
    // Retain an oblique, non-periodic carrier for horizontal motion.
    // Replace progressively more of the short waves with FFT energy.
    // At zero FFT energy the legacy surface is recovered exactly.
    const carrier=fft?1-Math.min(1,settings.fftEnergy)*(.21+(.73-.1*crest)*Math.min(1,i/12)):1
    const omega=Math.sqrt(settings.gravity*k*Math.tanh(k*settings.bedDepth))
    if(i===0)peakOmega=omega*1.077
    const dominant=fetch&&i<10?jonswapBand(omega/peakOmega,gamma):0
    const groupGain=1+fetch*(.79+.23*settings.storm)*dominant
    const a = layer?layer.gain/Math.sqrt(1+(k*layer.gain/.45)**2):groupGain*weight*height*(i>4?tail:1)*gain*short*swell*carrier*waveGain(settings,length*settings.scale*stretch)
    // Each travelling component sees the projection of the same current.
    // In particular a perpendicular wave has no Doppler shift at zero turn.
    const current=settings.current*Math.cos((direction-settings.currentTurn)*rad)
    packetVariance+=.5*a*a
    steepness+=k*a
    slopeVariance+=.5*(k*a)**2
    waves.set([Math.sin(angle),Math.cos(angle),k,a],i*4)
    phase.set([(layer?.rate??rate)*omega+current*k,layer?seed:seed+seaPhase(settings.waveSeed,i)],i*2)
    if(offshore){
      const driftSpeed=current+(.13+.23*settings.storm)*Math.cos(direction*rad)
      const rotation=(phase[i*2]-driftSpeed*k)*settings.foamLife/3
      lag.set([Math.cos(rotation),Math.sin(rotation)],i*2)
    }
  })
  // Limit lateral offsets so that the surface cannot fold over itself.
  if(fft)slopeVariance+=fft.rmsSlope**2
  // Two rotations for the historical wind-wave compression. Reconstruct
  // in the frame of the current, using each band's own dominant period.
  // The texture already contains the gradient and compression at time t.
  const foamPhase=new Float32Array(8)
  if(offshore&&fft&&settings.foamLife>0){
    for(let i=0;i<2;i++){
      const k=2*Math.PI*(i?5.25:5.7)/(fft.lengths[i]*settings.windPeak)
      const angle=(wind+(i?0:settings.swellTurn))*rad
      const shift=settings.foamLife/3*Math.sqrt(settings.gravity*k*Math.tanh(k*settings.bedDepth))
      foamPhase.set([Math.cos(shift),Math.sin(shift),chop*Math.sin(angle),chop*Math.cos(angle)],4*i)
    }
  }
  const foamHistory=offshore&&settings.foamTransport>0&&settings.foamLife>0&&fft?.foamHistory
    ?fft.foamHistory(settings):emptyHistory
  return {peaks,shore:shoreline(settings,settings.depthPaint),waves,phase,lag,foamPhase,foamHistory,fft,fftConfig,rmsSlope:Math.sqrt(slopeVariance),gravity:settings.gravity,kelvinWake:settings.kelvinWake,wakeStrength:settings.wakeStrength,
    cascade:settings.scene==='falls'?{flow:settings.flow,run:plungeRun(settings),
      power:Math.min(1.55,settings.flow*(1+.42*settings.storm)*Math.sqrt(2*settings.gravity*settings.fallsHeight)/14.7)}:null,
    packetRms:Math.sqrt(packetVariance),pinch,crestShape:settings.area==='tank'?.16*chop:offshore?(1.48+.73*blend+3.1*(settings.crestFocus??0))*chop:0,
    drift: settings.area==='tank'?0:(offshore?.88:.69)*chop/Math.max(.65,steepness)}
}

const emptyHistory=new Float32Array(24)
// Pressure is attached to the hull, independently of horizontal swell
// transport. Return derivatives in world coordinates for the chain rule.
function hullPressure(field,x,z){
  let y=0,dx=0,dz=0
  const wake=field.userWake||field.vessel
  if(wake&&wake.state.speed>0){
    const {frame:[ox,oz,s,c],state:{speed},scale=1}=wake
    const u=(x-ox)/scale,v=(z-oz)/scale
    const cross=c*u-s*v,aft=-s*u-c*v-8
    // Bow pressure and flanking troughs. The pressure head scales with
    // speed squared and is limited by the waterline length, in hull units.
    const strength=field.wakeStrength??1
    const forward=-aft-8
    if(forward>2&&forward<18){
      const side=Math.hypot(cross,.35)
      const d=side-2.6+.39*(forward-11)
      const theta=Math.PI*(forward-2)/16
      const window=Math.sin(theta)
      const factor=Math.min(.38,.062*speed*speed/(field.gravity*scale))*Math.exp(-.47*d*d)
      const shoulder=1-.7*d*d
      const pressure=strength*factor*window*window
      const grad=pressure*d*(-1.4-.94*shoulder)
      const lateral=grad*cross/side
      const axial=.39*grad+strength*factor*shoulder*window*Math.cos(theta)*Math.PI/8
      y+=scale*pressure*shoulder
      dx+=c*lateral+s*axial
      dz+=c*axial-s*lateral
    }
    // Companion trough and outboard pressure shoulder. Both terms
    // share the same width and gate so the cross-section balances.
    if(forward> -10&&forward<9&&Math.abs(cross)<9){
      const side=Math.hypot(cross,.35)
      const d=side-4.03+.095*(forward-6)
      const phase=(forward+10)*Math.PI/19,gate=Math.sin(phase)
      const load=strength*Math.min(.092,.017*speed*speed/(field.gravity*scale))
      // A compact, balanced lobe ends before the detached stern train.
      const k=Math.PI/1.45,head=load*gate*gate
      const low=Math.max(0,1-Math.abs(d)/1.45),high=Math.max(0,1-Math.abs(d-1.45)/1.45)
      const profile=.5*(Math.cos(Math.PI*low)-Math.cos(Math.PI*high))
      const grad=.5*k*head*(Math.sign(d)*Math.sin(Math.PI*low)-Math.sign(d-1.45)*Math.sin(Math.PI*high))
      const lateral=grad*cross/side
      const axial=.095*grad+2*Math.PI/19*load*gate*Math.cos(phase)*profile
      y+=scale*head*profile
      dx+=c*lateral+s*axial
      dz+=c*axial-s*lateral
    }
  }
  return {y,dx,dz}
}

// Height and tangents of local disturbances, in the same reference coordinates
// and units as the vertex pass. Reuse the impact ring buffer between updates.
function perturb(field,x,z,t){
  let y=0,dx=0,dz=0
  if(field.impacts){
    const events=field.impacts
    for(let i=0;i<events.length;i+=4){
      const age=t-events[i+2]
      if(age<0||age>4)continue
      const u=x-events[i],v=z-events[i+1],r=Math.hypot(u,v)
      const ring=r-age*1.9*Math.sqrt(field.gravity/9.81)
      const a=Math.min(1,age/.12)
      const env=events[i+3]*Math.exp(-ring*ring*2-age*1.26)*a*a*(3-2*a)
      const dip=events[i+3]*Math.exp(-r*r*6-age*6)*Math.sin(17*age)
      y+=env*.105*Math.sin(9*ring)-.38*dip
      const slope=(.105*env*(9*Math.cos(9*ring)-4*ring*Math.sin(9*ring))+4.56*r*dip)/Math.max(.001,r)
      dx+=u*slope
      dz+=v*slope
    }
  }
  // Released ridges travel with the water, unlike attached bow pressure.
  const wake=field.userWake||field.vessel
  if(wake&&wake.state.speed>0){
    const {frame:[ox,oz,s,c],state:{speed},scale=1}=wake
    const u=(x-ox)/scale,v=(z-oz)/scale
    const cross=c*u-s*v,aft=-s*u-c*v-8
    const strength=field.wakeStrength??1
    if(aft>0&&aft<60){
      // Approximate the past track with a circular arc near the hull,
      // easing into a straight tangent instead of curling the wake back.
      const bend=Math.max(-.042,Math.min(.042,(wake.state.turnRate||0)*scale/Math.max(speed,2)))
      const arc=bend*aft/(1+Math.abs(bend)*aft)
      const offset=cross-.5*arc*aft
      const side=Math.hypot(offset,.35)
      // Deep-water cusp angle asin(1/3), expressed as lateral spread per metre aft.
      const fan=field.kelvinWake??1,slope=fan*Math.SQRT1_2*.5
      const r=side-(.64+2.81*fan)-slope*aft
      const a=Math.sin(aft*Math.PI/60)
      // Two wave trains leave the stern at slightly different angles.
      // Their beats break up the arms. The envelope loses energy aft.
      const e=strength*(.18+.82*fan)*Math.min(1,speed*.19)*Math.exp(-.145*r*r-.013*aft)
      const q=2.15*r+.18*aft,b=1.47*r-.225*aft+.71
      const packet=.092*Math.sin(q)+.057*Math.sin(b)
      const h=e*a*packet,k=.092*e*a*Math.cos(q),l=.057*e*a*Math.cos(b)
      const radial=2.15*k+1.47*l-.29*r*h
      const across=radial*offset/side
      const along=e*Math.cos(aft*Math.PI/60)*Math.PI/60*packet-.013*h+.18*k-.225*l-slope*radial-across*arc*(1-.5*Math.abs(arc))
      y+=h*scale
      dx+=c*across-s*along
      dz-=s*across+c*along
    }
  }
  if(field.cascade){
    const {run,power}=field.cascade,hit=landing(x,run)
    let u=x-Math.max(-4.6,Math.min(4.6,x)),v=z-hit.z,tilt=hit.slope
    // Both jets reach the pool. Adding the fields keeps the tangent
    // continuous as a floating object passes between the two landings.
    for(let jet=0;jet<2;jet++){
      if(jet){u=x+8.52;v=z-23.6+run;tilt=0}
      const d=Math.sqrt(u*u+v*v+.015),pulse=d*4.7-t*6.2+.71*Math.sin(x*2.1-t)
      const energy=power*(jet?.69:1)*.108*Math.exp(-d*.34)
      const bowl=Math.exp(-3.4*d*d),rim=Math.exp(-2.7*(d-1.03)**2)
      const surge=Math.sin(pulse)+.33*Math.cos(8.6*d-t*9.7)+1.32*rim-1.15*bowl
      y+=energy*surge
      const radial=4.7*Math.cos(pulse)-2.838*Math.sin(8.6*d-t*9.7)-.34*surge+7.82*d*bowl-7.128*(d-1.03)*rim
      const slope=energy*radial/d
      dx+=(u-tilt*v)*slope+energy*1.491*Math.cos(2.1*x-t)*Math.cos(pulse)
      dz+=v*slope
    }
  }
  return {y,dx,dz}
}

// Reuse scratch space between the many independent probes along the hull.
// A field owns its phase table. No cached values survive between queries.
const contactScratch=new WeakMap()
// Invert horizontal displacement at the requested world point. The two
// tangents of the parametric surface give a normal in displaced coordinates.
export function sample(field,x,z,time){
  if(![x,z,time].every(Number.isFinite)) throw new TypeError('Expected finite coordinates and time')
  const {waves:w,phase:p,drift} = field
  let trig=contactScratch.get(w)
  if(!trig){
    trig=new Float64Array(w.length/2)
    contactScratch.set(w,trig)
  }
  const orbitalField=field.fft?.orbit
  if(field.fft)field.fft.update(field.fftFrame??time)
  let u=x,v=z
  for(let pass=0;pass<=16;pass++){
    let dx=0,dz=0,y=0,xx=1,zz=1,xz=0,yx=0,yz=0
    for(let i=0;i<w.length;i+=4){
      const a=w[i],b=w[i+1],k=w[i+2],h=w[i+3]
      const theta=k*(u*a+v*b)-p[i/2]*time+p[i/2+1]
      const sinTheta=Math.sin(theta),s=h*sinTheta,c=h*Math.cos(theta)
      dx+=a*drift*c
      dz+=b*drift*c
      trig[i/2]=sinTheta
      trig[i/2+1]=c
      xx-=a*a*drift*s*k
      zz-=b*b*drift*s*k
      xz-=a*b*drift*s*k
    }
    let orbital,zx=xz
    if(orbitalField){
      orbital=field.fft.sample(u,v)
      dx+=orbital.ox
      dz+=orbital.oz
      xx+=orbital.xx
      zz+=orbital.zz
      xz+=orbital.xz
      zx+=orbital.zx??orbital.xz
    }
    const residual=Math.hypot(u+dx-x,v+dz-z)
    if(residual<1e-6 || pass===16){
      // Only the horizontal map and Jacobian enter the inverse solve.
      // Evaluate height, crest sharpening and vertical slopes just once.
      for(let i=0;i<w.length;i+=4){
        const a=w[i],b=w[i+1],k=w[i+2],h=w[i+3]
        const sinTheta=trig[i/2],s=h*sinTheta,c=trig[i/2+1]
        // Sharpen steep crests with a bounded second harmonic. Use the same
        // double-angle identities as the vertex shader, including the slope.
        const harmonic=field.peaks?.[i/4]?field.peaks[i/4]-1:drift?Math.min(.14,field.crestShape*k*h):field.crestShape
        let slope=c*(1+4*harmonic*sinTheta)
        y+=s+harmonic*h*(2*sinTheta*sinTheta-1)
        // A softened cusp on the travelling shoulders. Subtract the mean
        // and fundamental of the square root so neither sea level nor the
        // underlying swell grows. Use the exact derivative for buoyancy.
        if(field.pinch&&i<60){
          const radius=Math.sqrt(1.0009-sinTheta)
          y+=h*field.pinch*(.90147891-radius-.59869553*sinTheta)
          slope+=c*field.pinch*(.5/radius-.59869553)
        }
        yx+=a*slope*k
        yz+=b*slope*k
      }
      // Bound waves travel with the whole packet. Narrow the upper
      // face where components reinforce and relax the negative half.
      if(field.pinch&&field.packetRms>0){
        const radius=Math.sqrt(y*y+.0625*field.packetRms**2)
        const gain=.55*field.pinch,slope=1+gain*y/radius
        y+=gain*(radius-.864*field.packetRms)
        yx*=slope
        yz*=slope
      }
      if(field.fft){
        const extra=orbital||field.fft.sample(u,v)
        y+=extra.height
        yx+=extra.dx
        yz+=extra.dz
      }
      if(field.cascade||field.impacts||field.userWake||field.vessel){
        const change=perturb(field,u,v,time)
        y+=change.y
        yx+=change.dx
        yz+=change.dz
      }
      if(field.vessel||field.userWake){
        const head=hullPressure(field,x,z)
        y+=head.y
        yx+=head.dx*xx+head.dz*zx
        yz+=head.dx*xz+head.dz*zz
      }
      if(field.shore){
        const a=shoreProfile(field.shore,x,z)
        if(a){
          yx=yx*a[0]+y*(xx*a[1]+zx*a[2])
          yz=yz*a[0]+y*(xz*a[1]+zz*a[2])
          y*=a[0]
        }
      }
      if(field.flume){
        const a=field.flume.at(x,z)
        y+=a.height;yx+=a.dx*xx+a.dz*zx;yz+=a.dx*xz+a.dz*zz
      }
      const n=[zx*yz-zz*yx,xx*zz-xz*zx,xz*yx-xx*yz]
      const length=Math.hypot(...n)
      return {height:y,normal:n.map(value=>value/length),residual,converged:residual<1e-6}
    }
    const det=xx*zz-xz*zx
    if(orbital&&det>.24){
      const rx=u+dx-x,rz=v+dz-z
      u-=(zz*rx-xz*rz)/det
      v-=(xx*rz-zx*rx)/det
    }else{
      u=x-dx
      v=z-dz
    }
  }
}
export const weatherProfiles={
  clear:[.235,0,0,.11],breeze:[.37,.28,0,.19],windy:[.49,.58,0,.25],overcast:[.83,.32,0,.44],rain:[.79,0,.72,.47],storm:[.99,1,1,.77]
}
// Limit the boost to part of the remaining headroom so the last few
// slider steps still respond and an explicitly disabled band stays off.
function raiseDetail(value,gain,limit,weight){
  return value+weight*Math.min(gain*value,.75*(limit-value))
}

export function climate(config,state,dt){
  const keyed=advanceTimeline(config,state,dt,ranges)
  if(keyed){
    config={...config,...keyed}
    if(keyed.hour!==undefined)config.cycle=0
  }
  const keys=['clouds','storm','rain','haze']
  const neutral=config.mode==='plain'||config.mode==='current'&&!config.studioLight
  const hour=((config.hour<0?6:config.hour)+(config.cycle?state.clock*24/config.cycle:0))%24
  const track=config.weatherTrack
  const weather=config.weatherCycle?track[Math.floor(hour/3)]:config.weather
  const values=neutral?[0,0,0,0]:weatherProfiles[weather]
  const from=state.weather
  const changes={}
  for(let i=0;i<4;i++){
    const k=keys[i],target=values?values[i]:config[k]
    changes[k]=from[k]=from[k]===undefined||dt===Infinity||!values||neutral ? target : target+(from[k]-target)*Math.exp(-dt*.65/config.weatherEase)
    if(!neutral&&keyed?.[k]!==undefined)changes[k]=keyed[k]
  }
  const storm=changes.storm*config.windResponse
  const result={...config,...changes,weather,hour:config.cycle||config.hour>=0?hour:-1}
  // Residual wave energy can outlive a storm, but lightning cannot.
  if(weather!=='storm'&&weather!=='manual'&&keyed?.storm===undefined)result.flash=false
  if(result.hour>=0&&!neutral){
    const solar=Math.sin((hour-6)*Math.PI/12)
    result.sun=solar*(solar>0?config.sunPeak:24)
    result.bearing=config.bearing+6*Math.sin((hour-12)*Math.PI/12)
    result.intensity*=.48+.52*Math.sqrt(Math.abs(solar))
  }
  // Raise swell and short wind chop together without changing the phase origin.
  // Sheltered pools have little fetch. Wind adds short chop there even in a gale.
  const ocean=config.scene==='ocean'
  const fetch=ocean?.41*config.stormSwell:config.scene==='oasis'?.16:config.scene==='swamp'?.19:config.scene==='falls'?.29:1
  result.height=Math.min(1,config.height+storm*(1-config.height)*.72*fetch)
  result.ripples=Math.min(1.6,config.ripples+(ocean?.23:.47)*storm)
  result.foam=ocean?Math.min(1,config.foam*(1+.86*storm)):Math.min(1,Math.max(config.foam,.98*storm*Math.sqrt(fetch)))
  result.chop=Math.min(1,config.chop+(ocean?.21:.33)*storm)
  if(ocean&&config.area!=='tank'&&!neutral){
    // Ease from the sheltered height to the authored sea state. A shower
    // without wind roughens the skin, but cannot generate ocean swell.
    // Follow the interpolated weather, including manual and looping skies.
    const calm=1-changes.storm
    const response=Math.min(1,config.windResponse)
    result.height*=1-(1-(config.calmHeight??1))*calm*calm*response
    // Short ridges lose height faster than the long swell in light wind.
    // Taper the correction as the wind rises. Use the same live motion for
    // hull sampling and rendering, independent of the colour grade.
    const edge=calm*response*config.ridgeDetail
    if(edge>0){
      result.crestFocus=raiseDetail(config.crestFocus,.125,1,edge)
      result.orbitalChop=raiseDetail(config.orbitalChop,.12,1,edge)
      result.shortWaves=raiseDetail(config.shortWaves,.14,1.75,edge)
      result.rippleCoupling=raiseDetail(config.rippleCoupling,.36,1,edge)
      result.microDetail=raiseDetail(config.microDetail,.095,2,edge)
    }
    const film=config.filmGrade*calm
    if(film>0){
      const cover=Math.max(0,Math.min(1,(changes.clouds-.32)*2))
      const wet=changes.rain
      // Scale the artist's live settings. Leave zeros, the full storm,
      // and the saved slider positions intact when conditions change.
      result.roughness=Math.max(.25,Math.min(2,config.roughness*(1+film*(-.21+.27*cover+.31*wet+.34*changes.storm))))
      result.glitter=Math.min(2,config.glitter*(1+film*(.14-.44*cover-.14*wet-.26*changes.storm)))
      // Preserve the short crosswind band among low swells. Rain adds
      // small impacts without increasing the height of the gravity waves.
      result.ripples=Math.min(1.6,result.ripples*(1+film*response*(.28*wet+.10*calm)))
      result.foam*=1-film*response*(.54-.20*changes.storm)
      result.crestLight*=1-film*(.24+.18*cover)
    }
  }
  if(!ocean&&config.style==='fantasy'&&config.filmGrade>0&&config.area!=='tank'&&!neutral){
    // Local fetch already controls displacement. Keep droplets, diffuse
    // light and glassiness independent of the wave solver and each other.
    const film=config.filmGrade
    const wet=changes.rain
    const cover=Math.max(0,Math.min(1,(changes.clouds-.32)*1.75))
    const wind=Math.min(1,storm)
    const shelter=Math.min(1,config.windResponse)
    result.roughness=Math.min(2,Math.max(.25,config.roughness*(1+film*(.31*wind+.15*cover+.25*wet))))
    result.glitter=config.glitter*(1-film*(.52*cover+.27*wet))
    result.reflection=config.reflection*(1-film*(.13*wet+.09*wind))
    result.ripples=Math.min(1.6,result.ripples*(1+film*shelter*(.38*wet+.16*wind)))
    // Keep foam local to a waterfall even on still days. A wet surface
    // alone cannot generate offshore whitecaps in a protected pool.
    result.foam=Math.min(1,config.foam*(1+film*wind*(.48+.92*fetch)))
    result.crestLight=config.crestLight*(1-film*(.25*cover+.16*wet))
  }
  if(neutral)Object.assign(result,{sun:50,bearing:30,reflection:.62,glitter:0,cloudShadow:0,intensity:1,stars:0,sunColor:'#ffffff'})
  return result
}

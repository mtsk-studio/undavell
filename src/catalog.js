import {presets,resolve} from './surface.js'
import {artDirection,environmentMotion} from './art-direction.js'

export const scenes={
  ocean:['Open Sea','blue-water','squall','polar-night'],
  cove:['Tropical cove','tropical-cove','golden-hour','reef-shelf','living-light','violet-hour','cel-coast'],
  falls:['Waterfall','river-falls'],
  swamp:['Forest swamp','mangrove'],
  oasis:['Palm oasis','jade-oasis'],
  tank:['Glass tank','glass-tank','acid-bath','arctic-drift','cel-tank']
}
export const waterTypes={
  natural:['Realistic','Real-world','Crossing gravity waves and fine ripples'],
  fantasy:['Realistic','Cinematic','Filmic light and directional glints'],
  game:['Game','Game','Turquoise gradients, flowing lines and bright foam'],
  anime:['Animation','Anime','Painted skies, ink contours and light ribbons']
}
export const conditions={
  dawn:['Sunrise',6.4,'breeze'],day:['Daylight',11.4,'clear'],wind:['Windy day',14,'breeze'],
  storm:['Day storm',13,'storm'],gold:['Golden hour',17.55,'clear'],dusk:['Sunset',18.18,'overcast'],
  night:['Moonlight',22,'clear'],tempest:['Midnight storm',0,'storm']
}
// The old combined condition keys stay available for saved links and recipes.
// Studio chooses time and weather independently.
export const dayTimes={
  midnight:['Midnight',0],dawn:conditions.dawn.slice(0,2),day:conditions.day.slice(0,2),noon:['Noon',12],
  gold:conditions.gold.slice(0,2),dusk:conditions.dusk.slice(0,2),night:conditions.night.slice(0,2)
}
// One material vocabulary for the offshore looks. Entries here are
// ordinary Studio settings. A recipe can be stored or rebuilt as plain JSON.
const oceanPaint={
  natural:{
    facetResponse:1,
    ripples:.89,
    roughness:.91,glintExposure:16,reflection:1,glitter:.68,foam:.39,streaks:.41,
    glintSize:.59,glintBreakup:.81,sunSpread:.81,shimmer:1.14,
    deep:'#063e53',shoal:'#20908d',crestLight:1.18,exposure:.96,wash:.92,
    grainScale:.83,microDetail:1.3,waterChroma:1.18,waterContrast:1.08
  },
  fantasy:{
    facetResponse:1,
    ripples:.74,
    grainScale:.82,microDetail:1.18,gustiness:1.18,roughness:.9,glintExposure:18,
    reflection:1.05,glitter:1.18,glintSize:1.08,sunSpread:1.14,crestLight:1.05,
    streaks:.56,foam:.29,foamLife:1.35,wash:.85,wakeFoam:.97,wakeSplit:.44,sprayAmount:1.04,crestSpray:.94,
    deep:'#061b29',shoal:'#286b75',waterTint:'#15516a',surfaceFilter:.94,shafts:.62,waterContrast:1.05,
    mist:.61,cloudDepth:1.16,bloom:.32,exposure:.88
  },
  game:{
    facetResponse:1,deep:'#043554',shoal:'#13b9a6',skyTop:'#1062a2',
    ripples:.72,
    microDetail:1.24,grainScale:.78,gustiness:1.12,exposure:1.03,reflection:1.14,
    glitter:1.17,glintSize:1.35,glintExposure:13,roughness:.87,shimmer:1.19,sunSpread:1.08,bloom:.26,
    wakeFoam:1.34,wakeSplit:.93,foamLife:1.25,waterTint:'#0b6e82',surfaceFilter:.87,shafts:.63,clarity:7,shoreDepth:.55,
    foam:.38,streaks:.63,crestLight:1.53,cloudTower:1.32,cloudDepth:1.27,mist:.38,
    waterChroma:1.19,waterContrast:1.09,foamTint:'#e0ffff',wash:1.13,shipSpeed:4.3,
    bearing:14,heading:41,shipX:-10,shipZ:55,shoreTransparency:.83
  },
  anime:{
    facetResponse:1,deep:'#083188',shoal:'#16dfd9',skyTop:'#1261c8',
    ripples:.36,
    waterTint:'#126895',surfaceFilter:.81,shafts:.67,shoreTransparency:.84,clarity:6.5,
    ink:1,steps:6,inkWeight:.51,brushScale:1.13,brushFlow:.72,paintBreaks:.55,skyBands:7,cloudInk:.78,
    microDetail:.66,grainScale:1.3,reflection:1.14,glitter:1.26,glintSize:1.5,sunSize:1.6,
    roughness:.76,sunSpread:1.34,shimmer:1.23,bloom:.46,exposure:.96,waterChroma:1.19,
    foam:.61,streaks:.84,crestLight:1.28,cloudTower:1.14,cloudDepth:1.38,mist:.23,halo:.86,
    foamTint:'#eeffff',wakeSplit:.75,wash:.89,shipSpeed:3.8,bearing:12,heading:42,shipX:-12,shipZ:55
  }
}
// Keep the same lighting and wave controls for an A/B with Real-world.
// Optional starting points. Exported settings stay ordinary water options,
// with no link to the preview scene, route, camera or a particular time.
export const oceanLooks=Object.freeze({
  crossing:Object.freeze({style:'natural',swellPeriod:8.7,swellTurn:78,swellBalance:1.55,swellMix:.91,
    waveGroups:.84,orbitalChop:1,waveSeed:37,wind:-19,height:.48,scale:1.2,chop:.88,shortWaves:1.24,crossSwell:1.42,
    windPeak:1.05,peakShape:1.2,fftEnergy:.86,fftSpread:.96,rollerBand:1.3,windBandGain:1.15,
    chopBand:1.11,rippleBand:1.69,ripples:1.02,grainScale:.76,gustiness:1.2,gustScale:.94,crossRipples:1,
    microDetail:1.57,windGrain:.82,rippleCoupling:.76,rippleDispersion:1,rippleFilter:.36,distantWaves:.95,
    roughness:.92,reflection:1.16,fresnelPower:3.9,slopeMask:.74,mirrorWarp:.89,glitter:.36,shimmer:1.27,
    glintExposure:21,glintSize:.39,glintLimit:1.23,glintBreakup:.92,glintTint:'#e3f2fe',sunSize:.8,sunSpread:.62,
    deep:'#074361',shoal:'#1daba3',absorbRed:.04,absorbGreen:.01,absorbBlue:.005,
    scatterTint:'#19616a',scatterPower:.025,crestLight:1.22,crestTint:'#52cdbd',crestMix:.43,
    foam:.43,foamLife:1.38,foamCarry:1,foamTransport:1,foamScale:.47,foamEdge:1.19,foamCover:1.12,
    breakBias:.21,streaks:.44,crestSpray:1.05,wakeSplit:.73,wakeFoam:1.28,wakeStrength:1.11,
    bearing:104,shipSpeed:4.8,draft:1.32,stability:1.04,hullInertia:1,hullContact:1,sprayAmount:1.39,wash:1.19,
    surfaceFilter:.72,skyTop:'#2e6597',cloudDepth:1.25,cloudTower:1.16,cloudScale:.96,
    cloudShadow:.77,mist:.25,waterContrast:1.09,waterChroma:1.16,exposure:1.04,bloom:.15}),
  offshore:Object.freeze({style:'natural',swellPeriod:10.8,swellTurn:92,swellBalance:1.94,swellMix:.77,
    waveSeed:37,wind:-19,height:.4,scale:1.24,chop:.88,shortWaves:1.17,crossSwell:1.28,
    windPeak:1.08,peakShape:1.7,fftEnergy:.75,fftSpread:.91,rollerBand:1.13,windBandGain:1.26,
    chopBand:1.11,ripples:.92,grainScale:.62,gustiness:1.37,gustScale:1.12,crossRipples:.95,
    microDetail:1.39,rippleFilter:.34,distantWaves:.72,roughness:.61,reflection:1.15,
    glitter:.76,shimmer:1.74,glintExposure:12,glintSize:.48,glintLimit:.27,sunSize:.85,sunSpread:.65,
    deep:'#032636',shoal:'#1cb19c',absorbRed:.04,absorbGreen:.01,absorbBlue:.005,
    scatterTint:'#134553',scatterPower:.01,crestLight:1.48,foam:.59,foamLife:1.05,foamCarry:.87,
    foamScale:.29,foamEdge:.62,foamCover:1.31,breakBias:.36,streaks:.68,crestSpray:.98,
    wakeSplit:.63,wakeFoam:1.3,wakeStrength:1.04,draft:1.25,stability:1.04,hullInertia:1,
    surfaceFilter:.72,skyTop:'#2e6597',cloudDepth:1.25,cloudTower:1.16,cloudScale:.96,
    cloudShadow:.68,mist:.25,waterContrast:1.09,waterChroma:1.01,exposure:1.04,bloom:.15}),
  pacific:Object.freeze({style:'natural',swellPeriod:10.8,swellTurn:102,swellBalance:1.94,
    waveSeed:37,wind:-19,height:.41,scale:1.02,chop:.88,shortWaves:1.08,crossSwell:1.09,
    windPeak:1.26,fftEnergy:.99,fftSpread:.75,ripples:.8,grainScale:.75,gustiness:1.23,
    gustScale:.78,crossRipples:.68,microDetail:1.21,rippleFilter:.35,roughness:.9,
    reflection:1.08,glitter:1.13,shimmer:1.24,glintExposure:21,glintSize:.81,glintLimit:.3,
    sunSpread:1.03,deep:'#032636',shoal:'#1cb19c',absorbRed:.04,absorbGreen:.01,absorbBlue:.005,
    scatterTint:'#134553',scatterPower:.01,crestLight:1.58,foam:.48,foamLife:1.7,foamScale:.37,
    foamEdge:.88,foamCover:1.11,breakBias:.19,streaks:.58,crestSpray:1,wakeSplit:.63,
    wakeFoam:1.3,wakeStrength:1.04,draft:1.25,surfaceFilter:.72,skyTop:'#2e6597',cloudDepth:1.2,
    cloudTower:1.21,cloudScale:.96,cloudShadow:.68,waterContrast:1.12,waterChroma:1.04,
    exposure:1.04,bloom:.15}),
  passage:Object.freeze({style:'fantasy',waveSeed:91,wind:-57,swellTurn:83,height:.46,scale:1.44,
    chop:.76,shortWaves:1.22,crossSwell:1.28,swellBalance:1.59,stormSwell:1.02,ripples:.61,
    fftSpread:.72,fftEnergy:1.05,windPeak:1.2,chopBand:1.21,rippleBand:1.08,grainScale:.67,
    microDetail:1.26,crossRipples:.9,gustiness:1.34,gustScale:.95,roughness:.83,reflection:1.34,
    glitter:1.71,glintExposure:20,glintLimit:.26,sunSpread:1.45,glintSize:.94,shimmer:1.55,
    crestLight:1.76,foam:.31,foamLife:1.55,foamScale:.3,foamCover:1.13,foamEdge:1.02,breakBias:.03,
    streaks:.62,wakeFoam:.89,wakeSplit:.65,crestSpray:1.56,wash:1.08,deep:'#072634',shoal:'#26b09d',
    cloudDepth:1.48,cloudScale:1.46,cloudHeight:360,cloudShadow:.36,cloudSpeed:1.27,mist:.96,
    lightning:.64,rainStreaks:.98,rainImpact:.83,waterContrast:1.03,waterChroma:1.13,bloom:.36,
    exposure:1.03,sunColor:'#f4e8d2',halo:.58,glintTint:'#ffeacb',shadowTint:'#a3c9d9',
    lightTint:'#fff1e4',skylight:1.22,intensity:1.05,cloudTower:1.78,stormLift:-4,stormWindow:.47,
    stormTint:.69,skyTop:'#395569',mistHeight:.58,bearing:2}),
  atlantic:Object.freeze({style:'natural',wind:-31,waveSeed:32,swellTurn:72,height:.445,scale:1.39,
    chop:.95,crossSwell:1.17,swellBalance:1.44,shortWaves:1.34,fftSpread:.72,fftEnergy:.89,
    windPeak:1.13,grainScale:.73,microDetail:1.26,gustiness:1.34,ripples:.75,roughness:.85,
    reflection:.9,sunSpread:1.08,glintSize:.72,glintExposure:20,glintLimit:.34,crestLight:1.36,foam:.66,
    deep:'#032a36',shoal:'#19b497',wakeSplit:.63,wakeFoam:1.34,crestSpray:1,chopBand:1.23,
    rippleBand:1.13,breakBias:.28,foamScale:.24,foamCover:1.25,foamEdge:.87,waterContrast:1.17,
    waterChroma:.99,glitter:1.04,skyTop:'#286499',cloudShadow:.91,cloudTower:1.26,cloudDepth:1.26,
    cloudScale:.94,exposure:1.07,streaks:.68,shimmer:1.22,crossRipples:.96,gustScale:.72,
    cloudHeight:410}),
  swell:Object.freeze({style:'natural',height:.41,scale:1.41,wind:27,chop:.88,swellMix:1,
    crossSwell:1.13,shortWaves:1.23,swellBalance:1.55,ripples:.87,microDetail:1.21,
    grainScale:.83,foam:.52,crestSpray:.74,foamLife:1.7,roughness:.92,crestLight:1.57,
    reflection:1.09,glitter:1.2,deep:'#042636',shoal:'#209586'}),
  toon:Object.freeze({style:'game',gameStyle:0,ink:.64,inkWeight:.4,steps:4,cloudInk:.5,skyBands:9,
    brushFlow:.81,brushScale:1.21,paintBreaks:.67,foam:.54,foamLife:1.4,wakeSplit:1,
    wakeFoam:1.45,waterContrast:1.04,waterChroma:1.23,height:.25,scale:1.16,
    ripples:.48,microDetail:.85,glintSize:1.62,glitter:1.4,roughness:.81,
    shoreTransparency:.9,clarity:7.8,deep:'#054886',shoal:'#31e0c3'})
})
// Game looks are finish settings only. They do not change a project's
// depth field, wave model, weather, clock, camera or moving objects.
const lagoon={
  gameStyle:1,gameFinish:.82,ink:0,gameCells:0,gameFacets:0,gamePixel:0,gameSparkle:0,
  gameLines:.72,gameScale:1,gameFoam:1,gameDepth:1,gameTint:'#4cded4',
  deep:oceanPaint.game.deep,shoal:oceanPaint.game.shoal,foamTint:oceanPaint.game.foamTint
}
const gameKeys=Object.keys(lagoon)
const swatches=new Map()
export const gameLooks=Object.freeze({
  lagoon:Object.freeze(lagoon),
  paradise:Object.freeze({...lagoon,gameCells:.65,gameSparkle:.93,gameLines:.89,gameScale:1.08,
    gameFoam:1.28,gameDepth:1.06,deep:'#006bd3',gameTint:'#00cbe4',shoal:'#58f6d6',foamTint:'#f4ffff'}),
  bubble:Object.freeze({...lagoon,gameCells:1,gameSparkle:.24,gameLines:1,gameScale:1.46,
    gameFoam:1.73,gameDepth:1.29,deep:'#0842ae',gameTint:'#009ddf',shoal:'#23efd4',foamTint:'#edfcff'}),
  facets:Object.freeze({...lagoon,gameFacets:1,gameSparkle:.12,gameLines:.14,gameScale:1.36,
    gameFoam:1.12,gameDepth:1.35,deep:'#174cae',gameTint:'#098fe2',shoal:'#32efcb',foamTint:'#d8fcff'}),
  pixel:Object.freeze({...lagoon,gamePixel:1,gameSparkle:.67,gameLines:.78,gameScale:1.15,
    gameFoam:1.52,gameDepth:1.24,deep:'#263aa3',gameTint:'#077edf',shoal:'#27ebc2',foamTint:'#fffbe4'})
})
// The motif belongs to the brush. Its pigments depend on the water body.
// Ordered from deep to middle to shallows, followed by aerated water.
const localPigments={
  swamp:{
    paradise:'124d47 439562 abdf72 f9ffda',bubble:'0a4141 40814b 9cd879 f0ffd1',
    facets:'183942 35795b 8ec677 e5f8c2',pixel:'163644 308366 a1d962 fff6bc'},
  oasis:{
    paradise:'036a98 00c6bc 95f5ac ffffe5',bubble:'005e7f 00b2ae 72f3b6 fff8da',
    facets:'155683 10afa3 88ebbc fff3ce',pixel:'13548f 00abb3 76eaab ffefb5'},
  falls:{
    paradise:'07577d 0bb7c7 79f8ce ecffff',bubble:'00436a 008ba6 54e5be efffff',
    facets:'153f61 137f9b 67dbc0 dbfff8',pixel:'193f77 0a8ca8 54e5bf effff1'},
  cove:{
    paradise:'005fb8 00bad9 60f8ca fcffed',bubble:'034593 00a4c0 29f6bf efffff',
    facets:'134495 078dd1 36eec3 e2ffff',pixel:'1a459a 018dcf 37f3b3 fffbcc'},
  tank:{
    paradise:'0063c1 00bee5 6af5e6 f9ffff',bubble:'1232a1 038cde 57e9fc e5fffb',
    facets:'283f9b 217ad8 68ece7 e5fbff',pixel:'382995 236dde 35e3dc fff8ea'}
}
function localLook(scene,id){
  if(!scene||scene==='ocean')return gameLooks[id]
  const key=scene+'/'+id
  if(!swatches.has(key)){
    const colors=localPigments[scene]?.[id]
    let paint
    if(colors){
      const [deep,gameTint,shoal,foamTint]=colors.split(' ').map(c=>'#'+c)
      paint={deep,gameTint,shoal,foamTint}
    }else{
      const {deep,shoal,foamTint,gameTint}=recipe(scene,'game','day')
      paint={deep,shoal,foamTint,gameTint}
    }
    swatches.set(key,{...gameLooks[id],...paint})
  }
  return swatches.get(key)
}
export function gamePatch(cfg,id){
  if(!Object.hasOwn(gameLooks,id))throw RangeError('Unknown Game look')
  return {...localLook(cfg.scene,id)}
}
export function gameLookKey(cfg){
  if(cfg.style!=='game')return
  for(const id of Object.keys(gameLooks)){
    const local=localLook(cfg.scene,id)
    if(gameKeys.every(k=>cfg[k]===local[k])||gameKeys.every(k=>cfg[k]===gameLooks[id][k]))return id
  }
}
// Keyframes control lighting, palette and surface finish. Direct time scrubbing keeps
// the creator's chosen palette and continuously moves the light.
const palettes={
  fantasy:{
    dawn:{sunColor:'#ffe6ca',mist:.72,cloudTower:1.32},
    gold:{sunColor:'#ffe3bd',mist:.56,glintSize:1.19},
    dusk:{sunColor:'#ffc69d',skyTop:'#494467',glitter:1.34},
    storm:{skyTop:'#344b5c',sunColor:'#e6f4ff',mist:.82,mistDrift:1.13,cloudScale:1.18,
      cloudDepth:1.12,cloudTower:1.44,cloudShadow:.41,halo:.67,bloom:.27,glintSize:1.21,
      reflection:1.13,glitter:1.33,sunSpread:1.5,microDetail:1.32,grainScale:.78,glintExposure:16,exposure:.86,crestLight:.83,
      waterChroma:.85,waterContrast:1.05,foam:.26,sprayAmount:1.13},
    night:{skyTop:'#192b44',sunColor:'#c6dfff',mist:.5,glitter:1.11,waterContrast:1.02},
    tempest:{sunColor:'#bad5f4',cloudDepth:1.17,mist:.74,waterContrast:1.01,foam:.21}
  },
  game:{
    dawn:{skyTop:'#6259a5',sunColor:'#ffd1ba',bearing:19,cloudTower:1.43,halo:1.22,mist:.64},
    gold:{skyTop:'#416eab',sunColor:'#ffde9f',bearing:4,glitter:1.43,bloom:.52,cloudScale:1.23},
    dusk:{skyTop:'#58467e',sunColor:'#ffb99c',bearing:-1,halo:1.48,cloudDepth:.73,cloudTower:.72,bloom:.65,mist:.51},
    storm:{skyTop:'#476274',glintSize:1.06,mist:.75,cloudTower:1.53},
    night:{skyTop:'#1a3671',sunColor:'#bddfff',stars:.58},tempest:{sunColor:'#bbdafe',mist:.7}
  },
  anime:{
    dawn:{skyTop:'#7753ac',sunColor:'#ffccb4',bearing:21,cloudScale:1.28,cloudTower:1.31,halo:1.32,deep:'#2a347b',shoal:'#4fd7dd'},
    gold:{skyTop:'#3968b1',sunColor:'#ffdf9c',bearing:6,sunSize:2.1,halo:1.2,deep:'#253788',shoal:'#32c7db',cloudScale:1.13},
    dusk:{skyTop:'#582c96',sunColor:'#ff9d85',bearing:-1,sunSize:2.42,halo:1.37,deep:'#311f6b',shoal:'#a691dc',cloudTower:.81,cloudDepth:.91},
    night:{deep:'#111656',shoal:'#31afde',sunColor:'#c0ddff',skyTop:'#20266c',sunSize:2.26,stars:1},
    wind:{cloudTower:1.4,cloudSpeed:1.66},storm:{cloudTower:1.65,cloudSpeed:1.9,skyBands:5,shoal:'#42b3bd'},
    tempest:{sunColor:'#bbbeff',deep:'#151455',shoal:'#2e89bc',cloudTower:1.42}
  }
}
// All Studio styles start with the same physical response. The authored
// basin sets liquid density and bed depth. Project overrides still win.
const standardMotion={
  physics:'physical',gravity:9.81,drag:1.6,bodyDensity:415,swimSpeed:1.6,
  splashSize:1,splashCohesion:.14,splashCrown:.68,impact:1
}
export function recipe(scene='cove',style='natural',condition='day',overrides={}){
  const waveModel=style==='fft'?'fft':'auto'
  if(style==='fft')style='natural'
  if(style==='cinematic')style='fantasy'
  if(!Object.hasOwn(scenes,scene)||!Object.hasOwn(waterTypes,style)||!Object.hasOwn(conditions,condition))throw RangeError('Unknown water recipe')
  const preset=scenes[scene][1],base=presets[preset]
  const [,hour,weather]=conditions[condition]
  const treatment={
    natural:{},game:{foam:.57,glitter:1.35,reflection:1.28,ripples:.69},
    fantasy:{deep:'#080e4c',shoal:'#17c6dc',waterTint:'#124d88',glow:'#51fff6',emission:1.03,shimmer:1.45,reflection:1.24,glitter:1.46,skyTop:'#5046ac',stars:1,bed:'crystal'},
    anime:{deep:'#104289',shoal:'#00d6d8',steps:5,ripples:.23,foam:.62}
  }[style]
  const film=style==='fantasy'
  if(scene==='ocean'){
    const strait=film&&condition==='storm'
    return resolve({preset,style,waveModel,...standardMotion,mode:'complete',hour,weather,land:strait,boat:true,
      skyTop:film?'#394b66':'#306195',filmGrade:film?1:0,
      mist:.46,mistDrift:film?.86:1,gustiness:1,
      bearing:strait?1:film?7:10,shimmer:film?1.12:1,
      sunSpread:1,glintSize:film?1.04:.94,cloudDepth:.94,cloudTower:film?1.21:.93,
      bloom:.22,heading:strait?29:film?52:36,shipX:strait?-7.5:-12,shipZ:strait?48:film?53:56,
      shipSpeed:strait?5.2:film?2.8:3.5,
      cloudType:weather==='storm'?'front':'cumulus',...oceanPaint[style],...palettes[style]?.[condition],...artDirection(scene,style),...environmentMotion(scene),...overrides})
  }
  return resolve({preset,style,waveModel,...standardMotion,mode:scene==='tank'?'reflection-only':'complete',boat:base.boat,land:base.land,
    hour,weather,cloudType:weather==='storm'?'front':'cumulus',...treatment,...artDirection(scene,style),...environmentMotion(scene),...overrides})
}
for(const group of [scenes,waterTypes,conditions,dayTimes]){
  Object.values(group).forEach(Object.freeze)
  Object.freeze(group)
}

// Carry an override through a style or condition change. Derive keys
// from the recipes, so new controls do not need another migration list.
// Keep the displaced surface and the hull on the same trajectory when
// auditioning another finish. The strait changes the route, so keep land too.
const motionKeys=new Set([
  'swellTurn','swellPeriod','waveGroups','fftVariation','orbitalChop','currentTurn','windPeak','peakShape','oceanBand','rollerBand','windBandGain','chopBand','rippleBand',
  'height','wind','scale','chop','shortWaves','crossSwell','swellBalance','stormSwell',
  'waveSeed','swellMix','waveModel','fftEnergy','fftSpread','gravity','bedDepth','current','speed','foamLife','foamCarry','foamTransport','rippleDispersion','rippleSpeed','physics',
  'boat','land','shipX','shipZ','heading','shipSpeed','followBoat','draft','stability','hullInertia','hullContact','wakeStrength'
])
function transfer(cfg,from,to,keepMotion){
  const hold=keepMotion&&cfg.scene==='ocean'
  // Absorption coefficients describe one medium. When an author changes
  // its colour, retain all three channels even if one matched the preset.
  const absorption=['absorbRed','absorbGreen','absorbBlue']
  const tinted=absorption.some(k=>cfg[k]!==from[k])
  return Object.fromEntries(Object.keys(to).filter(k=>from[k]!==to[k]&&cfg[k]===from[k]&&
    !(tinted&&absorption.includes(k))&&
    !(hold&&motionKeys.has(k))).map(k=>[k,to[k]]))
}
export function conditionKey(cfg){
  return Object.keys(conditions).find(k=>conditions[k][1]===cfg.hour&&conditions[k][2]===cfg.weather)
}
export function conditionPatch(cfg,previousKey,targetKey,keepMotion=false){
  const to=recipe(cfg.scene,cfg.style,targetKey)
  const from=recipe(cfg.scene,cfg.style,previousKey||conditionKey(cfg)||'day')
  const {hour,weather,cloudType}=to
  return {...transfer(cfg,from,to,keepMotion),hour,weather,cloudType,weatherCycle:false,cycle:0}
}
// A time shortcut can recolor the sky without changing weather. A weather
// change can stage the strait without rewinding the clock or a running day.
function regrade(cfg,previous,key,keepMotion){
  if(previous===key)return {}
  const from=recipe(cfg.scene,cfg.style,previous)
  const to=recipe(cfg.scene,cfg.style,key)
  const patch=transfer(cfg,from,to,keepMotion)
  for(const name of ['hour','weather','cloudType','weatherCycle','cycle'])delete patch[name]
  return patch
}
function timeGrade(key){return key==='midnight'?'night':key==='noon'?'day':key||'day'}
export function weatherPatch(cfg,previous,weather,keepMotion=false,live=cfg){
  const from=previous||conditionKey(cfg)||'day'
  if(weather==='manual'){
    const {clouds,haze,rain,storm}=live
    return {palette:from,patch:{weather,weatherCycle:false,clouds,haze,rain,storm}}
  }
  const time=Object.keys(dayTimes).find(key=>Math.abs(cfg.hour-dayTimes[key][1])<1e-5)
  const light=timeGrade(time||(Object.hasOwn(dayTimes,from)?from:'day'))
  const palette=weather==='storm'?'storm':weather==='windy'&&light==='day'?'wind':light
  return {palette,patch:{...regrade(cfg,from,palette,keepMotion),weather,weatherCycle:false,
    cloudType:weather==='storm'?'front':'cumulus'}}
}
export function timePatch(cfg,previous,key,keepMotion=false){
  if(!Object.hasOwn(dayTimes,key))throw RangeError('Unknown time of day')
  const from=previous||conditionKey(cfg)||'day'
  const palette=cfg.weather==='storm'?(from==='tempest'?'tempest':'storm'):
    cfg.weather==='windy'&&key==='day'?'wind':timeGrade(key)
  return {palette,patch:{...regrade(cfg,from,palette,keepMotion),hour:dayTimes[key][1],cycle:0}}
}
export function stylePatch(cfg,style,options={}){
  const previousKey=typeof options==='string'?options:options.condition
  const key=previousKey||conditionKey(cfg)||(cfg.weather==='storm'?'storm':'day')
  const variant=(name,id)=>cfg.scene==='ocean'&&Object.hasOwn(oceanLooks,name)&&oceanLooks[name].style===id?oceanLooks[name]:{}
  const from=recipe(cfg.scene,cfg.style,key,variant(options.fromLook,cfg.style))
  const to=recipe(cfg.scene,style,key,variant(options.look,style==='cinematic'?'fantasy':style))
  const patch={...transfer(cfg,from,to,options.keepMotion),style:to.style}
  if(style==='fft')patch.waveModel='fft'
  if(cfg.style==='game'&&(to.style!=='game'||options.look)){
    // Reset just the swatch values when leaving a Game look. A hand edit
    // survives, including edits to colors in a customized Game preset.
    const local=Object.keys(gameLooks).map(id=>localLook(cfg.scene,id))
    const look=local.concat(Object.values(gameLooks)).find(s=>
      (s.gameTint===cfg.gameTint)+(s.deep===cfg.deep)+(s.shoal===cfg.shoal)>=2)||
      local.find(s=>s.gameScale===cfg.gameScale&&s.gameDepth===cfg.gameDepth&&s.gameSparkle===cfg.gameSparkle)
    if(look)for(const key of gameKeys)if(cfg[key]===look[key])patch[key]=to[key]
  }
  return patch
}

// Scene palettes remain ordinary options. Host and user overrides take priority.
// Metres to the floor and horizontal visibility are independent of the
// surface pigment. These are starting points for the illustrated environments.
const inkScenes={
  ocean:{visibility:31,absorbRed:.045,absorbGreen:.01,waterTint:'#0b5189',shaftTint:'#93edff',
    shafts:1.03,overheadGain:1.15,particles:.57,particleSize:1.21,schoolSpread:1.23,fish:34,plants:.12,rocks:.29},
  cove:{deep:'#09349b',shoal:'#23e8d8',waterTint:'#077ec9',
    foam:.48,clarity:5.7,ripples:.39,reflection:.93,skyTop:'#1268d4',
    inkWeight:.73,brushScale:1.32,paintBreaks:.54,waterChroma:1.12,
    visibility:21,absorbRed:.035,bedGrain:.65,causticFocus:1.51,shafts:1.12,fish:32,schoolSpread:1.28},
  oasis:{deep:'#074499',shoal:'#36f4d4',waterTint:'#129898',depth:1.5,
    foam:.13,clarity:4.9,ripples:.41,reflection:.96,skyTop:'#127ace',caustics:.88,
    steps:6,brushScale:1.48,paintBreaks:.57,shimmer:1.19,glitter:1.28,waterChroma:1.15,
    visibility:13,bedGrain:.55,causticFocus:1.64,causticScale:.84,
    floorTint:'#ffe1af',shaftTint:'#fff2cd',shafts:.77,overheadGain:1.05},
  swamp:{deep:'#122f3c',shoal:'#81cfa1',waterTint:'#465b37',
    foam:.13,ripples:.29,reflection:1.13,skyTop:'#429dbb',motes:.77,clarity:1.5,haze:.39,
    bed:'mud',visibility:3.5,bedGrain:.91,
    plants:.79,rocks:.08,fish:6,caustics:.28,absorbBlue:.24,absorbRed:.05,
    particles:.93,particleSize:1.46,particleDrift:.022,shafts:1.18,shaftTint:'#ffe699',inkWeight:.78},
  falls:{deep:'#063770',shoal:'#47f3db',waterTint:'#048a9d',depth:1.5,
    foam:.59,ripples:.42,reflection:.82,skyTop:'#2563c9',clarity:4.9,
    inkWeight:.77,brushScale:1.27,paintBreaks:.49,waterChroma:1.09,
    bed:'stone',visibility:11,plants:.16,particles:.74,
    particleDrift:.17,rocks:.74,fish:4,shaftTint:'#c1fff7',shafts:.98,causticFocus:1.43},
  tank:{deep:'#233db8',shoal:'#57f5ed',waterTint:'#087de3',
    foam:.42,ripples:.35,reflection:.71,skyTop:'#295fd3',bubbles:.68,transmission:.64,shafts:1.18,caustics:.89,
    brushScale:1.36,paintBreaks:.64,steps:6,
    floorTint:'#ffe5bd',inkWeight:.69,causticFocus:1.36,schoolSpread:1.18}
}
const gameScenes={
  ocean:{sunSpread:1.32,shimmer:1.26,roughness:.79,waterTint:'#08518f',visibility:30,shafts:1.06,absorbRed:.045,particles:.49,plants:.17},
  cove:{waterTint:'#047dae',shaftTint:'#c5ffed',causticFocus:1.48,deep:'#004778',shoal:'#20d3b0',ripples:.65,foam:.36,clarity:6.2},
  oasis:{gameTint:'#21bec1',waterTint:'#0b9693',visibility:14,floorTint:'#ffdaa4',shaftTint:'#fff2bb',
    causticFocus:1.55,deep:'#075d77',shoal:'#30d6b9',depth:1.5,ripples:.54,foam:.14,clarity:6.5,reflection:1},
  swamp:{gameTint:'#499a64',waterTint:'#456d40',bed:'mud',visibility:4,bedGrain:.83,
    caustics:.43,absorbBlue:.21,absorbRed:.045,particles:.86,particleSize:1.37,particleDrift:.034,
    shafts:1.1,shaftTint:'#ffed9a',skyTop:'#488eb3',haze:.36,clarity:1.4,motes:.74,deep:'#063537',shoal:'#60a56f',ripples:.41,foam:.15,reflection:1.27},
  falls:{gameTint:'#129db0',waterTint:'#08768b',bed:'stone',visibility:12,plants:.16,particles:.78,
    particleDrift:.16,rocks:.72,shaftTint:'#c0fff4',deep:'#013d52',shoal:'#1ec7a9',depth:1.5,ripples:.63,foam:.44,reflection:1.18},
  tank:{waterTint:'#087ec9',floorTint:'#ffe3ad',deep:'#063874',shoal:'#32d5d3',ripples:.48,foam:.39,transmission:.73}
}
// One physical starting state per environment, independent of the finish.
// Material presets may change optical depth. Only bedDepth changes the floor.
const sceneMotion={
  ocean:{swellMix:1,fftVariation:.96,height:.31,wind:32,scale:1,chop:.81,shortWaves:1.07,crossSwell:1,
    swellBalance:1.31,stormSwell:.82,bedDepth:42},
  cove:{windResponse:.68,basinRelief:.97,bedDepth:9,shoreRange:2.7,shoreDamping:.81,height:.155,scale:1.02,
    wind:32,waveSeed:37,crossSwell:1.31,chop:.68,fftEnergy:.86},
  falls:{windResponse:.56,basinRelief:.97,bedDepth:4.5,shoreRange:1.9,shoreDamping:.91,zoneDrift:.81,flow:1.11,
    height:.075,scale:.57,wind:166,waveSeed:17,crossSwell:1.44,chop:.67,fftEnergy:.61},
  swamp:{windResponse:.42,basinRelief:.96,bedDepth:1.2,shoreRange:.9,shoreDamping:.89,height:.015,scale:.54,
    wind:13,waveSeed:11,crossSwell:1.21,chop:.23,fftEnergy:.35},
  oasis:{windResponse:.68,basinRelief:.99,bedDepth:2.6,shoreRange:1.4,shoreDamping:.94,height:.025,scale:.57,
    wind:-57,waveSeed:8,crossSwell:1.25,chop:.25,fftEnergy:.42},
  tank:{windResponse:.04,bedDepth:4,height:.045,scale:.44,wind:68,waveSeed:21,chop:.26,fftEnergy:.34}
}
export function environmentMotion(scene){
  return {...sceneMotion[scene]}
}
const naturalScenes={
  cove:{depth:9,clarity:8.6,deep:'#053452',shoal:'#28c5b7',waterTint:'#157f8a',floorTint:'#fff5d4',
    shaftTint:'#cbf3ff',microDetail:1.31,grainScale:.81,windGrain:.97,rippleSpeed:.91,ripples:.74,
    crestLight:1.14,glintLimit:1.08,glitter:.67,reflection:.96,roughness:.83,mirrorWarp:.91,bearing:57,
    skyTop:'#366c9e',foam:.34,foamScale:.62,visibility:25,surfaceFilter:.67,absorbRed:.075,absorbGreen:.01,
    absorbBlue:.015,shafts:1.15,shaftSpread:.85,causticFocus:1.46,caustics:.57,causticScale:1.02,bedGrain:.79,
    plants:.37,rocks:.58,fish:23,particles:.38},
  falls:{depth:4.5,bed:'stone',deep:'#194548',shoal:'#6ca6a0',waterTint:'#3a7e77',floorTint:'#b9b5a4',
    shaftTint:'#bbf3f2',microDetail:1.12,windGrain:.87,grainScale:.66,ripples:.59,glintLimit:1.23,
    roughness:1.29,reflection:1.07,mirrorWarp:.84,glitter:.51,foam:.64,foamScale:.43,visibility:7,clarity:2.8,
    absorbRed:.11,absorbGreen:.045,absorbBlue:.04,surfaceFilter:.63,bedGrain:1.38,caustics:.41,
    causticSpeed:1.41,causticScale:.67,plants:.09,rocks:.89,foamTint:'#f9f9f2',fish:3,particles:.87,
    particleDrift:.14},
  swamp:{depth:1.2,bed:'mud',deep:'#141e1e',shoal:'#735b37',waterTint:'#564d29',floorTint:'#c7a27b',
    shaftTint:'#ffe1a4',microDetail:.79,windGrain:.73,grainScale:.65,ripples:.22,rippleSpeed:.51,reflection:1.4,
    roughness:.74,glintLimit:1.54,glitter:.41,foam:.03,visibility:3.5,clarity:.6,absorbRed:.17,absorbGreen:.23,
    absorbBlue:.83,shafts:.94,overheadGain:1.12,caustics:.06,surfaceFilter:.76,bedGrain:1.52,causticSpeed:.56,
    causticScale:1.21,fish:4,plants:.82,rocks:.05,particles:.86,particleSize:.91,particleDrift:.019,bankCover:.68,
    mirrorWarp:.71,skyTop:'#507798'},
  oasis:{depth:2.6,bed:'sand',deep:'#093335',shoal:'#62bc95',waterTint:'#286c62',floorTint:'#ffe2b1',
    shaftTint:'#fff3cd',microDetail:.9,windGrain:.74,grainScale:.55,rippleSpeed:.62,ripples:.21,roughness:.75,
    reflection:1.27,glintLimit:1.35,glitter:.78,foam:.01,visibility:7,clarity:2.95,absorbRed:.09,absorbGreen:.05,
    absorbBlue:.115,surfaceFilter:.6,shafts:.53,caustics:.43,causticScale:.78,causticFocus:1.36,
    causticSpeed:.51,bedGrain:1.17,fish:0,plants:0,rocks:0,mirrorWarp:.81,particles:.24,skyTop:'#417bb2'},
  tank:{depth:4,ripples:.31,grainScale:.46,rippleSpeed:.84,windGrain:.74,microDetail:1.04,foam:.02,
    deep:'#154054',shoal:'#a2d3d6',waterTint:'#619fa7',floorTint:'#eddfc2',clarity:12,visibility:22,
    reflection:1.04,roughness:.67,glitter:.68,glintLimit:1.28,absorbRed:.05,absorbGreen:.015,absorbBlue:.01,
    transmission:.77,tankRefraction:.53,tankFade:.11,surfaceSeal:.34,bubbles:.07,bubbleSize:.7,bubbleSpeed:.8,
    caustics:.68,causticScale:.7,causticSpeed:.64,causticFocus:1.32,contactFoam:.26,plants:.51,rocks:.38,
    fish:15,shafts:.62}
}
export function artDirection(scene,style){
  if(style==='natural')return {...naturalScenes[scene]}
  if(style==='game')return {gameStyle:1,gameFinish:.82,sunPeak:36,...gameScenes[scene]}
  if(style!=='anime')return {}
  if(scene==='ocean')return {...inkScenes.ocean}
  return {ink:1,inkWeight:.62,steps:5,skyBands:7,cloudInk:.88,sunPeak:39,
    brushScale:1.05,brushFlow:.85,paintBreaks:.57,foamTint:'#edffff',
    sunSize:1.42,glitter:1.23,cloudTower:1.16,...inkScenes[scene]}
}

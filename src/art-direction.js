// Scene palettes remain ordinary options. Host and user overrides take priority.
// Metres to the floor and horizontal visibility are independent of the
// surface pigment. These are starting points for the illustrated environments.
const inkScenes={
  ocean:{visibility:31,absorbRed:.045,absorbGreen:.01,waterTint:'#0b5189',shaftTint:'#93edff',
    shafts:1.03,overheadGain:1.15,particles:.57,particleSize:1.21,schoolSpread:1.23,fish:34,plants:.12,rocks:.29},
  cove:{deep:'#0a3c9d',shoal:'#32d9c9',waterTint:'#057db0',foam:.38,clarity:5.1,ripples:.46,reflection:.85,
    skyTop:'#0c69c9',inkWeight:.69,brushScale:1.09,paintBreaks:.68,waterChroma:1.12,visibility:21,
    absorbRed:.035,bedGrain:.65,causticFocus:1.51,shafts:1.12,fish:32,schoolSpread:1.28,brushFlow:.7,
    caustics:.67,glitter:.84,glintLimit:.8,foamTint:'#e6fcff',floorTint:'#ffe8ae',shaftTint:'#aefff8',
    bearing:28,sunPeak:44},
  oasis:{deep:'#005478',shoal:'#4ee9c0',waterTint:'#0b9d8a',depth:1.5,foam:.05,clarity:4.3,ripples:.34,
    reflection:1,skyTop:'#0c75ce',caustics:.72,steps:6,brushScale:1.17,paintBreaks:.65,shimmer:1.19,
    glitter:1.06,waterChroma:1.15,visibility:13,bedGrain:.55,causticFocus:1.64,causticScale:.84,
    floorTint:'#ffe1af',shaftTint:'#fff2cd',shafts:.77,overheadGain:1.05,brushFlow:.48,inkWeight:.74,
    glintLimit:.52,glintTint:'#ffefd0',foamTint:'#fff7d8',sunColor:'#ffe2bc',bearing:-22,sunPeak:47},
  swamp:{deep:'#0c303b',shoal:'#83c18b',waterTint:'#475c32',foam:.06,ripples:.31,reflection:1.05,
    skyTop:'#3c7b98',motes:.61,clarity:1.5,haze:.39,bed:'mud',visibility:3.5,bedGrain:.91,plants:.79,
    rocks:.08,fish:6,caustics:.28,absorbBlue:.24,absorbRed:.05,particles:.93,particleSize:1.46,
    particleDrift:.022,shafts:1.18,shaftTint:'#ffe699',inkWeight:.82,brushFlow:.33,brushScale:.85,
    paintBreaks:.71,steps:5,bankCover:.65,glitter:.57,glintTint:'#ffe9a3',foamTint:'#deead2',mist:.53,
    sunColor:'#ffe4af',sunPeak:42,bearing:8},
  falls:{deep:'#0b3c6c',shoal:'#4ce8c8',waterTint:'#0f798e',depth:1.5,foam:.66,ripples:.59,reflection:.92,
    skyTop:'#3273ba',clarity:4.9,inkWeight:.8,brushScale:.92,paintBreaks:.57,waterChroma:1.09,bed:'stone',
    visibility:11,plants:.16,particles:.74,particleDrift:.17,rocks:.74,fish:4,shaftTint:'#befaff',
    shafts:.98,causticFocus:1.43,brushFlow:1,foamScale:.59,foamCover:1.06,glitter:.91,glintLimit:.85,
    mist:.52,foamTint:'#f2fffb',bearing:-27,sunPeak:46,caustics:.58},
  tank:{deep:'#192888',shoal:'#44f9ea',waterTint:'#1565dc',foam:.26,ripples:.35,reflection:.85,
    skyTop:'#295fd3',bubbles:.53,transmission:.64,shafts:1.18,caustics:.77,brushScale:1.08,
    paintBreaks:.73,steps:5,floorTint:'#ffe5bd',inkWeight:.8,causticFocus:1.36,schoolSpread:1.18,
    bubbleSize:.8,bubbleSpeed:.7,brushFlow:.64,foamTint:'#edffff',glitter:1.02,glintTint:'#d5fffc',
    causticScale:.79,surfaceSeal:.44,tankFade:.19}
}
const gameScenes={
  ocean:{sunSpread:1.32,shimmer:1.26,roughness:.79,waterTint:'#08518f',visibility:30,shafts:1.06,absorbRed:.045,particles:.49,plants:.17},
  cove:{waterTint:'#078db5',shaftTint:'#c5ffed',causticFocus:1.48,deep:'#062e85',shoal:'#52f6c7',ripples:.76,
    foam:.4,clarity:5.5,gameTint:'#048db9',gameScale:.71,gameLines:.68,gameDepth:1.44,gameFoam:1.14,
    glitter:1.14,caustics:.77,reflection:1.08,sunPeak:42,skyTop:'#2391c4',foamTint:'#dbfff8',
    glintTint:'#f3fff6',gameFinish:.91},
  oasis:{gameTint:'#009aa9',waterTint:'#058d82',visibility:14,floorTint:'#ffdaa4',shaftTint:'#fff2bb',
    causticFocus:1.55,deep:'#04587b',shoal:'#73e7ad',depth:1.5,ripples:.4,foam:.07,clarity:4.8,
    reflection:1.18,gameScale:.68,gameLines:.47,gameDepth:1.23,gameFoam:.66,foamTint:'#fffbdd',
    glitter:.94,caustics:.71,glintTint:'#ffedbc',sunPeak:48,sunColor:'#ffefd0',skyTop:'#2b91c7'},
  swamp:{gameTint:'#3b8062',waterTint:'#486636',bed:'mud',visibility:4,bedGrain:.83,caustics:.26,
    absorbBlue:.21,absorbRed:.045,particles:.86,particleSize:1.37,particleDrift:.034,shafts:1.1,
    shaftTint:'#ffe791',skyTop:'#5496a6',haze:.36,clarity:1.1,motes:.58,deep:'#113446',shoal:'#91bf64',
    ripples:.35,foam:.08,reflection:1.37,gameScale:.56,gameLines:.31,gameDepth:1.52,gameFoam:.51,
    foamTint:'#e5f2cf',glitter:.52,glintTint:'#fff1a9',bankCover:.67,sunColor:'#ffe6bc',sunPeak:45},
  falls:{gameTint:'#0da3ac',waterTint:'#08788a',bed:'stone',visibility:12,plants:.16,particles:.78,
    particleDrift:.16,rocks:.72,shaftTint:'#c0fff4',deep:'#073667',shoal:'#4be7bb',depth:1.5,ripples:.82,
    foam:.63,reflection:1.34,gameScale:.64,gameLines:.59,gameDepth:1.11,gameFoam:1.38,foamScale:.69,
    foamTint:'#effffb',glitter:.97,caustics:.54,mist:.54,clarity:4,skyTop:'#3a89c4',sunPeak:44},
  tank:{waterTint:'#008fdb',floorTint:'#ffe3ad',deep:'#0a318e',shoal:'#64ffeb',ripples:.54,foam:.24,
    transmission:.68,gameTint:'#09b6da',gameScale:.55,gameLines:.82,gameDepth:1.38,gameFoam:.9,
    reflection:1.04,glitter:1.08,tankRefraction:.63,tankFade:.13,surfaceSeal:.39,bubbles:.31,
    bubbleSize:1.5,bubbleSpeed:.7,caustics:.93}
}
// One physical starting state per environment, independent of the finish.
// Material presets may change optical depth. Only bedDepth changes the floor.
const sceneMotion={
  // The incoming swell was generated outside the local wind field.
  // Keep the two directions independent of time, weather and perspective.
  ocean:{swellMix:1,fftVariation:.96,height:.31,wind:32,scale:1,chop:.81,shortWaves:1.07,
    swellTurn:-165,crossSwell:1.54,fftSpread:.91,rippleSpeed:.79,
    swellBalance:1.31,stormSwell:.82,bedDepth:42},
  cove:{windResponse:.68,basinRelief:.97,bedDepth:9,shoreRange:2.7,shoreDamping:.87,height:.14,scale:.92,
    wind:32,windAlignment:.28,waveSeed:37,swellTurn:96,crossSwell:1.5,fftSpread:.86,chop:.65,
    fftEnergy:.86},
  falls:{windResponse:.56,basinRelief:.97,bedDepth:4.5,shoreRange:1.9,shoreDamping:.91,zoneDrift:.81,flow:1.18,
    height:.085,scale:.51,wind:166,waveSeed:17,crossSwell:1.57,chop:.72,fftEnergy:.61,swellTurn:112,
    fftSpread:.94,windAlignment:.13},
  swamp:{windResponse:.36,basinRelief:.96,bedDepth:1.2,shoreRange:.9,shoreDamping:.89,height:.015,scale:.47,
    wind:13,waveSeed:11,crossSwell:1.48,chop:.19,fftEnergy:.35,swellTurn:-119,fftSpread:.9},
  oasis:{windResponse:.55,basinRelief:.99,bedDepth:2.6,shoreRange:1.4,shoreDamping:.94,height:.02,scale:.49,
    wind:-57,waveSeed:8,crossSwell:1.52,chop:.21,fftEnergy:.42,swellTurn:105,fftSpread:.84},
  tank:{windResponse:.04,bedDepth:4,height:.04,scale:.4,wind:68,waveSeed:21,chop:.31,fftEnergy:.34,
    crossSwell:1.57,swellTurn:-127,fftSpread:.96}
}
export function environmentMotion(scene){
  return {...sceneMotion[scene]}
}
const naturalScenes={
  cove:{depth:9,clarity:7.4,deep:'#043154',shoal:'#38c7b1',waterTint:'#12778c',floorTint:'#ffefcc',
    shaftTint:'#cbf3ff',microDetail:1.4,grainScale:.81,windGrain:.97,rippleSpeed:.84,ripples:.83,
    crestLight:1.14,glintLimit:1.19,glitter:.83,reflection:1.04,roughness:.93,mirrorWarp:1.05,bearing:16,
    skyTop:'#226493',foam:.34,foamScale:.62,visibility:25,surfaceFilter:.67,absorbRed:.09,absorbGreen:.01,
    absorbBlue:.01,shafts:1.15,shaftSpread:.85,causticFocus:1.46,caustics:.68,causticScale:1.02,
    bedGrain:.79,plants:.57,rocks:.63,fish:45,particles:.50,bubblePlume:.68,diveLamp:.37,sunPeak:45,
    shoreTransparency:.85,lightTint:'#fff8e9'},
  falls:{depth:4.5,bed:'stone',deep:'#103747',shoal:'#69b6a0',waterTint:'#257871',overheadGain:.94,
    floorTint:'#b7b1a0',shaftTint:'#bbf3f2',microDetail:1.31,windGrain:.87,grainScale:.66,ripples:.74,
    glintLimit:1.23,roughness:1.1,reflection:1.13,mirrorWarp:1.18,glitter:.59,foam:.71,foamScale:.57,
    visibility:7,clarity:2.5,absorbRed:.11,absorbGreen:.045,absorbBlue:.04,surfaceFilter:.63,
    bedGrain:1.38,caustics:.31,causticSpeed:1.41,causticScale:.67,plants:.09,rocks:.89,foamTint:'#f9f9f2',
    fish:3,particles:.87,particleDrift:.14,foamCover:1.14,rippleSpeed:1.09,mist:.51,bearing:-39,
    sunPeak:60,foamEdge:.85,skyTop:'#38699b',motes:.13},
  swamp:{depth:1.2,bed:'mud',deep:'#1d251c',shoal:'#91733e',waterTint:'#645d31',diveLamp:.16,
    floorTint:'#c7a27b',shaftTint:'#ffebba',microDetail:.92,windGrain:.73,grainScale:.65,ripples:.27,
    rippleSpeed:.4,reflection:1.24,roughness:.83,glintLimit:1.54,glitter:.32,foam:.02,visibility:3,
    clarity:.7,absorbRed:.17,absorbGreen:.23,absorbBlue:.83,shafts:.94,overheadGain:.94,caustics:.06,
    surfaceFilter:.76,bedGrain:1.52,causticSpeed:.56,causticScale:1.21,fish:4,plants:.82,rocks:.48,
    particles:.86,particleSize:.91,particleDrift:.019,bankCover:.76,mirrorWarp:.87,skyTop:'#507798',
    sunColor:'#fff0cf',lightTint:'#fff4db',bearing:5,sunPeak:52,skylight:1.12,mist:.48,motes:.52},
  oasis:{depth:2.6,bed:'sand',deep:'#07343c',shoal:'#71cfa4',waterTint:'#227e75',floorTint:'#ffe2b1',
    shaftTint:'#fff3cd',microDetail:.9,windGrain:.74,grainScale:.55,rippleSpeed:.5,ripples:.18,
    roughness:.86,reflection:1.15,glintLimit:1.35,glitter:.6,foam:0,visibility:7,clarity:3.4,
    absorbRed:.09,absorbGreen:.05,absorbBlue:.115,surfaceFilter:.6,shafts:.53,caustics:.52,
    causticScale:.72,causticFocus:1.36,causticSpeed:.51,bedGrain:1.04,fish:0,plants:0,rocks:0,
    mirrorWarp:.7,particles:.24,skyTop:'#417bb2',sunColor:'#fff0d1',bearing:-32,sunPeak:57,
    glintTint:'#ffebc7',shadowTint:'#cedfea',motes:.08},
  tank:{depth:4,ripples:.4,grainScale:.46,rippleSpeed:.71,windGrain:.74,microDetail:1.17,foam:.02,
    deep:'#0a4153',shoal:'#a4e1de',waterTint:'#80c8cc',floorTint:'#eddfc2',clarity:13.4,visibility:22,
    reflection:.82,roughness:.67,glitter:.52,glintLimit:1.28,absorbRed:.05,absorbGreen:.015,
    absorbBlue:.01,transmission:.86,tankRefraction:.62,tankFade:.08,surfaceSeal:.26,bubbles:.11,
    bubbleSize:.9,bubbleSpeed:.8,caustics:.8,causticScale:.61,causticSpeed:.53,causticFocus:1.32,
    contactFoam:.26,plants:.51,rocks:.38,fish:15,shafts:.62,glintTint:'#eafbff'}
}
// Start with the local floor, visibility, materials and wildlife. The film
// treatment changes light and surface detail without changing the simulation.
// Unset keys intentionally retain the optical properties of the Real-world basin.
const filmScenes={
  cove:{deep:'#02264e',shoal:'#27d8bc',waterTint:'#007f91',crestTint:'#6df9db',crestMix:.68,skyTop:'#195a97',
    sunColor:'#fff4df',bearing:10,cloudDepth:1.03,cloudTower:1.08,lensBloom:.28,clarity:7.9,
    absorbRed:.105,caustics:.85,shafts:1.32,shaftSpread:.69,shaftTint:'#96feec',diveLamp:.52,
    bubblePlume:.83,foam:.29,roughness:.99,reflection:1.09,ripples:.84,microDetail:1.23,glitter:1.04,
    crestLight:1.58,glintSize:.79,glintBreakup:.93,glintTint:'#ffefcf',glow:'#1cddbe',emission:.04,
    mirrorWarp:1.14,sunPeak:34,glintLimit:.84,shimmer:1.14,waterContrast:1.13,waterChroma:1.14},
  falls:{deep:'#072d40',shoal:'#4bc3ac',waterTint:'#167778',crestTint:'#9bf8e4',crestMix:.62,skyTop:'#346699',
    sunColor:'#fff3df',bearing:-21,mist:.66,lensBloom:.21,lightTint:'#fff9e4',clarity:3.1,caustics:.57,
    shafts:1.44,foam:.67,foamTint:'#e6fffa',foamCover:1.09,roughness:1.05,reflection:1.26,ripples:.67,
    microDetail:1.18,glitter:.85,crestLight:1.34,glintSize:.82,glintBreakup:.74,glow:'#50dbce',
    emission:.04,foamScale:.46,foamEdge:.73,mirrorWarp:1.18,glintLimit:.91,shaftTint:'#a2f5e3',
    shadowTint:'#a6cedc',sunPeak:43,waterContrast:1.12,glintTint:'#ffecc9'},
  swamp:{deep:'#19271f',shoal:'#8d9742',waterTint:'#52612d',diveLamp:.19,floorTint:'#a9be62',bankCover:.78,
    skyTop:'#547e91',sunColor:'#ffd896',bearing:6,sunPeak:34,mist:.54,motes:.39,lensBloom:.23,clarity:.5,
    visibility:3.5,surfaceFilter:.82,absorbRed:.34,absorbGreen:.18,absorbBlue:.87,shaftTint:'#ffe2a5',
    shaftSpread:.51,shafts:1.33,overheadGain:1.04,caustics:.04,foam:.01,shadowTint:'#92c4c1',ripples:.24,
    rippleSpeed:.43,microDetail:1.09,roughness:.86,reflection:1.32,mirrorWarp:.8,glintTint:'#ffd991',
    glitter:.47,glintSize:.86,glintBreakup:.68,glow:'#d7ff74',emission:.02,lightTint:'#ffe7bc',
    glintLimit:1.12,waterContrast:1.09},
  oasis:{deep:'#023347',shoal:'#45d6b1',waterTint:'#008b80',floorTint:'#ffdc97',skyTop:'#205889',
    sunColor:'#ffe2a9',bearing:-12,cloudDepth:.82,cloudTower:.78,lensBloom:.2,clarity:3.8,caustics:.79,
    causticFocus:1.5,shafts:.84,visibility:9,foam:.01,ripples:.23,rippleSpeed:.53,microDetail:1.12,
    roughness:.78,reflection:1.19,mirrorWarp:.71,glintTint:'#ffe0a1',glitter:.93,glintSize:.68,
    glintBreakup:.84,glow:'#4fdfb7',emission:.03,absorbRed:.12,absorbGreen:.04,absorbBlue:.055,sunPeak:41,
    shadowTint:'#a3cede',lightTint:'#fff1c8',glintLimit:.84,waterContrast:1.11,waterChroma:1.14},
  tank:{deep:'#031b40',shoal:'#3ef2df',waterTint:'#04a9b5',glow:'#15dcee',emission:.13,skyTop:'#284776',
    bearing:42,sunPeak:47,floorTint:'#ffedc5',shafts:.84,transmission:.66,surfaceSeal:.39,
    tankRefraction:.79,caustics:1.16,bubbles:.19,reflection:1.16,roughness:.67,ripples:.47,glitter:.92,
    glintSize:.8,glintBreakup:.61,lensBloom:0,tankFade:.18,causticScale:.74,bubbleSize:1.25,
    glintTint:'#d3fffc',shadowTint:'#a4cafb',waterChroma:1.15,waterContrast:1.12,clarity:9.7}
}
export function artDirection(scene,style){
  if(style==='fantasy'&&filmScenes[scene])return {
    ...naturalScenes[scene],filmGrade:1,waterChroma:1.1,waterContrast:1.055,
    sunSpread:1.08,skylight:1.06,cloudShadow:.52,bloom:.29,shadowTint:'#c5e2eb',
    lightTint:'#fff9ef',glintLimit:.65,shimmer:1.26,glintScatter:.72,
    rainSize:.75,rainImpact:.78,rainStreaks:.68,lightning:.6,...filmScenes[scene]
  }
  if(style==='natural')return {...naturalScenes[scene]}
  if(style==='game')return {gameStyle:1,gameFinish:.82,sunPeak:36,...gameScenes[scene]}
  if(style!=='anime')return {}
  if(scene==='ocean')return {...inkScenes.ocean}
  return {ink:1,inkWeight:.62,steps:5,skyBands:7,cloudInk:.88,sunPeak:39,
    brushScale:1.05,brushFlow:.85,paintBreaks:.57,foamTint:'#edffff',
    sunSize:1.42,glitter:1.23,cloudTower:1.16,...inkScenes[scene]}
}

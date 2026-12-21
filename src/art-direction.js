// Scene palettes remain ordinary options. Host and user overrides take priority.
// Metres to the floor and horizontal visibility are independent of the
// surface pigment. These are starting points for the illustrated environments.
const inkScenes={
  ocean:{visibility:31,absorbRed:.045,absorbGreen:.01,waterTint:'#0b5189',shaftTint:'#93edff',
    shafts:1.03,overheadGain:1.15,particles:.57,particleSize:1.21,schoolSpread:1.23,fish:34,plants:.12,rocks:.29},
  cove:{deep:'#09349b',shoal:'#23e8d8',waterTint:'#077ec9',height:.27,scale:1.12,
    foam:.48,clarity:5.7,ripples:.39,reflection:.93,skyTop:'#1268d4',
    inkWeight:.73,brushScale:1.32,paintBreaks:.54,waterChroma:1.12,
    visibility:21,absorbRed:.035,bedGrain:.65,causticFocus:1.51,shafts:1.12,fish:32,schoolSpread:1.28},
  oasis:{deep:'#074499',shoal:'#36f4d4',waterTint:'#129898',height:.105,depth:1.5,scale:.94,
    foam:.13,clarity:4.9,ripples:.41,reflection:.96,skyTop:'#127ace',caustics:.88,
    steps:6,brushScale:1.48,paintBreaks:.57,shimmer:1.19,glitter:1.28,waterChroma:1.15,
    visibility:13,bedGrain:.55,causticFocus:1.64,causticScale:.84,
    floorTint:'#ffe1af',shaftTint:'#fff2cd',shafts:.77,overheadGain:1.05},
  swamp:{deep:'#122f3c',shoal:'#81cfa1',waterTint:'#465b37',height:.07,
    foam:.13,ripples:.29,reflection:1.13,skyTop:'#429dbb',motes:.77,clarity:1.5,haze:.39,
    bed:'mud',visibility:3.5,bedRelief:.72,bedGrain:.91,
    plants:.79,rocks:.08,fish:6,caustics:.28,absorbBlue:.24,absorbRed:.05,
    particles:.93,particleSize:1.46,particleDrift:.022,shafts:1.18,shaftTint:'#ffe699',inkWeight:.78},
  falls:{deep:'#063770',shoal:'#47f3db',waterTint:'#048a9d',height:.155,depth:1.5,
    foam:.59,ripples:.42,reflection:.82,skyTop:'#2563c9',clarity:4.9,flow:1.08,
    inkWeight:.77,brushScale:1.27,paintBreaks:.49,waterChroma:1.09,
    bed:'stone',bedRelief:.93,visibility:11,plants:.16,particles:.74,
    particleDrift:.17,rocks:.74,fish:4,shaftTint:'#c1fff7',shafts:.98,causticFocus:1.43},
  tank:{deep:'#233db8',shoal:'#57f5ed',waterTint:'#087de3',height:.4,
    foam:.42,ripples:.35,reflection:.71,skyTop:'#295fd3',bubbles:.68,transmission:.64,shafts:1.18,caustics:.89,
    brushScale:1.36,paintBreaks:.64,steps:6,
    floorTint:'#ffe5bd',inkWeight:.69,causticFocus:1.36,schoolSpread:1.18}
}
const gameScenes={
  ocean:{sunSpread:1.32,shimmer:1.26,roughness:.79,waterTint:'#08518f',visibility:30,shafts:1.06,absorbRed:.045,particles:.49,plants:.17},
  cove:{waterTint:'#047dae',shaftTint:'#c5ffed',causticFocus:1.48,deep:'#004778',shoal:'#20d3b0',height:.21,ripples:.65,foam:.36,clarity:6.2},
  oasis:{gameTint:'#21bec1',waterTint:'#0b9693',visibility:14,floorTint:'#ffdaa4',shaftTint:'#fff2bb',
    causticFocus:1.55,deep:'#075d77',shoal:'#30d6b9',height:.08,depth:1.5,ripples:.54,foam:.14,clarity:6.5,reflection:1},
  swamp:{gameTint:'#499a64',waterTint:'#456d40',bed:'mud',visibility:4,bedRelief:.62,bedGrain:.83,
    caustics:.43,absorbBlue:.21,absorbRed:.045,particles:.86,particleSize:1.37,particleDrift:.034,
    shafts:1.1,shaftTint:'#ffed9a',skyTop:'#488eb3',haze:.36,clarity:1.4,motes:.74,deep:'#063537',shoal:'#60a56f',height:.075,ripples:.41,foam:.15,reflection:1.27},
  falls:{gameTint:'#129db0',waterTint:'#08768b',bed:'stone',bedRelief:.87,visibility:12,plants:.16,particles:.78,
    particleDrift:.16,rocks:.72,shaftTint:'#c0fff4',deep:'#013d52',shoal:'#1ec7a9',height:.135,depth:1.5,ripples:.63,foam:.44,reflection:1.18},
  tank:{waterTint:'#087ec9',floorTint:'#ffe3ad',deep:'#063874',shoal:'#32d5d3',height:.35,ripples:.48,foam:.39,transmission:.73}
}
export function artDirection(scene,style){
  if(style==='game')return {gameStyle:1,gameFinish:.82,sunPeak:36,...gameScenes[scene]}
  if(style!=='anime')return {}
  if(scene==='ocean')return {...inkScenes.ocean}
  return {ink:1,inkWeight:.62,steps:5,skyBands:7,cloudInk:.88,sunPeak:39,
    brushScale:1.05,brushFlow:.85,paintBreaks:.57,foamTint:'#edffff',
    sunSize:1.42,glitter:1.23,cloudTower:1.16,...inkScenes[scene]}
}

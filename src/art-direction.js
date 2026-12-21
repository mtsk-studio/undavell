// Scene palettes remain ordinary options. Host and user overrides take priority.
const inkScenes={
  cove:{deep:'#10388d',shoal:'#28e5cf',waterTint:'#1070a4',height:.27,scale:1.12,
    foam:.48,clarity:5.7,ripples:.39,reflection:1.06,skyTop:'#1268d4'},
  oasis:{deep:'#07539e',shoal:'#34ead0',waterTint:'#118eab',height:.085,scale:.87,
    foam:.14,clarity:4.4,ripples:.31,reflection:.89,skyTop:'#127ace',caustics:1.13},
  swamp:{deep:'#103853',shoal:'#66dab1',waterTint:'#18847d',height:.071,
    foam:.18,ripples:.26,reflection:1.23,skyTop:'#3e99bc',motes:.77,clarity:2.9,haze:.39},
  falls:{deep:'#093577',shoal:'#3be4d8',waterTint:'#1298b5',height:.156,
    foam:.52,ripples:.42,reflection:.96,skyTop:'#2563c9',clarity:4.9,flow:1.08},
  tank:{deep:'#233db8',shoal:'#57f5ed',waterTint:'#087de3',height:.4,
    foam:.56,ripples:.35,reflection:.88,skyTop:'#295fd3',bubbles:.68,transmission:.54,shafts:.94,caustics:1.17}
}
const gameScenes={
  ocean:{sunSpread:1.32,shimmer:1.26,roughness:.79},
  cove:{deep:'#004778',shoal:'#20d3b0',height:.21,ripples:.65,foam:.36,clarity:6.2},
  oasis:{deep:'#075d77',shoal:'#30d6b9',height:.082,ripples:.54,foam:.143,clarity:6.5,reflection:1},
  swamp:{gameTint:'#45c1a6',deep:'#063537',shoal:'#60a56f',height:.076,ripples:.41,foam:.15,reflection:1.27},
  falls:{deep:'#013d52',shoal:'#1ec7a9',height:.133,ripples:.63,foam:.44,reflection:1.18},
  tank:{deep:'#063874',shoal:'#32d5d3',height:.35,ripples:.48,foam:.39,transmission:.73}
}
export function artDirection(scene,style){
  if(style==='game')return {gameStyle:1,gameFinish:.82,sunPeak:36,...gameScenes[scene]}
  if(style!=='anime'||scene==='ocean')return {}
  return {ink:1,inkWeight:.62,steps:5,skyBands:7,cloudInk:.88,sunPeak:39,
    brushScale:1.05,brushFlow:.85,paintBreaks:.57,foamTint:'#edffff',
    sunSize:1.42,glitter:1.23,cloudTower:1.16,...inkScenes[scene]}
}

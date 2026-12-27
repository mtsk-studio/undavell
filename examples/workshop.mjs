// Dependency-free recipes for a host's own canvas or Three.js scene.
// Import the built library once. The baking helpers only prepare terrain.
import {water,addWater} from '../dist/undavell-water.js'
import {joinChannel,waterChannel} from '../dist/undavell-bake.js'

export const beach={
  mode:'inherit',boat:false,land:false,bedFollowsDepth:true,shelf:true,
  shoreDepth:.2,shelfWidth:22,shelfOffset:0,shelfAngle:15,
  shoreDamping:.92,shoreFade:.4,shoreTransparency:.8,
  colorRamp:{axis:'depth',mode:'linear',min:0,max:12,stops:[
    {at:0,color:'#90d9c0'},{at:.28,color:'#1e9b9b'},{at:1,color:'#0d385c'}]},
  waveLayers:[{name:'Swell',wavelength:18,height:.31,direction:25,crest:.7},
    {name:'Chop',wavelength:3.6,height:.08,direction:72,spread:39,rate:1.13}]
}

export function fork(){
  const bounds=[-30,-8,30,36],resolution=160
  const main=waterChannel({bounds,resolution,points:[
    {x:-29,z:10,width:6},{x:-8,z:17,width:9},{x:5,z:13,width:7},{x:29,z:19,width:8}]})
  const arm=joinChannel({bounds,resolution,points:[
    {x:4,z:35,width:4},{x:-4,z:25,width:5},{x:-8,z:17,width:7}]},main)
  return {...arm,mode:'inherit',land:false,boat:false,zoneDrift:1,height:.06,depth:1}
}

export const tank={
  preset:'glass-tank',mode:'inherit',bioEnabled:true,bioObject:true,bioLight:'always',
  bioColor:'#3deabe',bioGradient:true,bioTail:'#0677b8',bioFade:3,
  finishLayers:[{name:'Surface veins',input:'noise',output:'emission',high:'#4ea39a',amount:.16,power:3}]
}
export const graphic={
  mode:'plain',area:'rectangle',width:16,length:12,centerZ:6,boat:false,land:false,
  style:'anime',bioEnabled:true,bioLight:'always',bioColor:'#d7ff35',bioTouch:true,
  deep:'#183632',shoal:'#b8d754',ink:.9,underwater:false,
  finishLayers:[{name:'Crests',input:'crest',output:'foam',amount:.83,high:'#e6efb5'}]
}
export const channels={
  mode:'inherit',land:false,boat:false,style:'game',waveLayers:[{wavelength:12,height:.2,crest:.7}],
  bioEnabled:true,bioArea:'paint',bioSource:'ferry',bioLight:'night',bioGradient:true,bioSpill:.16,
  regions:[{name:'Luminous passage',kind:'habitat',paths:[{points:[[3,12],[4,25]],radius:6}]}]
}
export const storm={
  mode:'included',land:false,boat:false,scene:'ocean',waveModel:'fft',weather:'manual',
  waveSeed:71,windBuild:.85,orbitalChop:.8,
  timeline:{duration:36,mode:'pingpong',tracks:['storm','rain','clouds','height'].map((key,i)=>({
    key,points:[{time:0,value:[.03,0,.14,.14][i]},{time:36,value:[.96,.83,.92,.66][i]}]
  }))}
}
export const pool={
  mode:'included',boat:false,land:false,height:.02,underwater:false,
  flume:true,flumeHead:1.2,flumeLink:.32,flumeFill:1.25,flumeVortex:.4,flumeLoop:10
}

export function liquidPage(canvas){
  const controller=water(canvas,graphic)
  controller.look({x:0,z:-3,pitch:32,altitude:6})
  controller.controls()
  return controller
}
export function ferryScene(THREE,scene,pivot){
  const surface=addWater(THREE,scene,channels)
  const release=surface.attachBoat(pivot,{id:'ferry',length:7,beam:2,sections:[[-3,1.3],[0,2],[3,.6]]})
  return {surface,dispose(){release();surface.dispose()}}
}

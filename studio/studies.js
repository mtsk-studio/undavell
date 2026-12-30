import {waterChannel,channelPath} from '../src/channel.js'
import {channelTemplate} from './channel-tools.js'
import {recipe,gameLooks,gamePatch,waterMaterials,waterRamps,blendWater} from './undavell.js'
import {climate,resolve} from '../src/surface.js'
import {capturePlayback} from '../src/transport.js'
import {motionStudy} from './keys.js'
import {sceneView} from './library.js'
import {depthTemplate} from './brush.js'
import {zoneTemplate,zoneFrame} from './zones.js'

// Each study is a plain project. The artist can remove every layer, export
// the result or open the file in a version of Studio without these examples.
export function starterProjects(){
  return {
    squall:['Storm passage','Cinematic','Follow the boat through a changing storm. Adjust the rain, cross waves and light on the Timeline.'],
    channel:['Island channel','Game','Paint the shallow banks and move the current in Zones. The four bands follow the bend of the channel.'],
    falls:['Pool of clouds','Anime','Try the two pool cameras, then change the tide and foam on the Timeline.'],
    reef:['Azure reef','Real-world','Use Paint to move the reef. A saved camera lets you look up from under the surface.'],
    palms:['Amber palms','Game','Scrub from afternoon to night. Use Mix to change the way the water catches the light.'],
    grove:['After rain','Real-world','Inspect the local stream between the trees. Vary the speed and roughness in Zones.'],
    tank:['Coral garden','Anime','Move between the aquarium views. Adjust the fish count and bubbles, or try an empty tank.'],
    cove:['Sunset inlet','Cinematic','Try two lenses at the same time of day. Use the timeline to shift the light across the bay.']
  }
}

export function starterProject(id,quality='auto'){
  const projects=starterProjects()
  if(!Object.hasOwn(projects,id))throw RangeError('Choose a sample project.')
  const [title]=projects[id]
  let base,first={},second={},frame=null,endFrame=null,motion,at=0,extra
  let pins=[['height','Motion'],['reflection','Surface'],['shoal','Surface'],['deep','Surface']]
  const build=(scene,style,condition,props)=>recipe(scene,style,condition,{quality,...props})
  if(id==='squall'){
    base=build('ocean','fantasy','storm',{waveModel:'fft',hour:16.3,weather:'manual',
      height:.32,shipSpeed:4.2,followBoat:true,filmGrade:.88})
    motion='squall'
    at=8.5
    first={yaw:-1.6,altitude:5.9,pitch:5.5,fov:48}
    second={x:3,yaw:-5.8,altitude:3.6,pitch:3.5,fov:43}
    pins=[['height','Motion'],['foam','Motion'],['shipSpeed','Boat'],['haze','Weather']]
  }else if(id==='channel'){
    const depthPaint=depthTemplate('channel',[-48,-2,48,62],12)
    const center=v=>96*(.19*Math.sin(6.28*v+.35)+.04*Math.sin(15*v))
    const path=[.1,.24,.56,.77,.92]
    const [mask]=zoneTemplate(zoneFrame({depthPaint}),'flow',1)
    const zones=path.slice(1).map((b,i)=>{
      const a=path[i]
      return {...mask,name:'Passage '+(i+1),x0:center(a),z0:64*a-2,x1:center(b),z1:64*b-2,
        radius:5.8,feather:.88,foam:.22,tintStrength:.16,tint:'#1e9fda',speed:1.55,roughness:1.17}
    })
    base=build('ocean','game','day',{...gameLooks.paradise,land:false,boat:false,followBoat:false,
      depthPaint,bedFollowsDepth:true,depth:12,bed:'sand',height:.115,clarity:3.65,shoreFoam:.17,foamCover:.66,gameFoam:.92,
      gameCells:.53,gameScale:1.27,caustics:.74,glitter:.93,zones,zoneDrift:.8,weather:'clear'})
    first={x:6,z:6,altitude:29,pitch:52,yaw:-9,fov:50}
    second={x:15,z:7,altitude:21,pitch:44,yaw:-25,fov:46}
    extra={x:0,z:19,altitude:42,pitch:75,yaw:0,fov:59}
  }else if(id==='reef'){
    base=build('ocean','natural','day',{...waterMaterials.blue,depthPaint:depthTemplate('reef',[-36,-5,36,43],9),
      depth:9,bedFollowsDepth:true,bedDepth:9,height:.104,boat:false,land:false,followBoat:false,underwater:true,
      crossing:'connected',bed:'sand',clarity:1.86,shoal:'#61e7c7',
      floorTint:'#fff2e2',waterTint:'#006184',bedGrain:1.35,causticFocus:1.23,caustics:1.31,
      visibility:29,shafts:1.21,surfaceFilter:.64,overheadGain:1.13,schoolSpread:.78,hour:13.5,weather:'clear'})
    first={x:5,z:0,altitude:16,pitch:40,yaw:-9,fov:53}
    second={x:8,z:4,altitude:9,pitch:28,yaw:-17,fov:56}
    extra={x:3,z:4,altitude:-3.28,pitch:-6,yaw:-7,fov:67}
  }else if(id==='falls'){
    base=build('falls','anime','day',{hour:13.2})
    motion='tide'
    second={x:1.5,fov:51,pitch:-2.4,yaw:-3,altitude:2.3}
  }else if(id==='palms'){
    base=build('oasis','game','gold',gamePatch({scene:'oasis'},'paradise'))
    motion='sunset'
    at=12
    second={x:-1.5,yaw:13,pitch:6,altitude:2.1,fov:50}
  }else if(id==='grove'){
    const grove=build('swamp','natural','dawn',{...waterMaterials.jade,hour:8.1})
    const [stream]=zoneTemplate(zoneFrame(grove),'flow',1)
    base=resolve({zones:[{...stream,name:'Inlet',z0:2,z1:14,radius:3.7,
      foam:.13,speed:.89,tintStrength:.16,tint:'#75b591'}]},grove)
    second={x:-1,yaw:13,pitch:4,fov:56,altitude:1.8}
  }else if(id==='tank'){
    base=build('tank','anime','day',{tankLife:true,fish:22,plants:.68,rocks:.46,bed:'sand'})
    frame={yaw:-27,pitch:20,zoom:1}
    endFrame={yaw:17,pitch:14,zoom:.91}
    pins=[['height','Motion'],['deep','Surface'],['fish','Dive'],['bubbles','Dive']]
  }else{
    base=build('cove','fantasy','gold',{hour:17.6})
    motion='sunset'
    at=16.5
    second={x:2.2,yaw:-8,pitch:6.5,altitude:2.5,fov:46}
  }
  const settings=motion?resolve({timeline:motionStudy(motion,base)},base):base
  const {scene,area,tankView,followBoat}=settings
  function camera(view,framing){
    return {scene,area,tankView,followBoat,view:{...sceneView(scene),...view},framing}
  }
  const lens=camera(first,frame)
  const views=[{name:'Opening view',...lens},{name:'Close view',...camera(second,endFrame)}]
  if(extra)views.push({name:extra.altitude<0?'Below the reef':'Overhead',...camera(extra,null)})
  if(id==='reef')views.push({name:'Snell’s window',...camera({...extra,x:3.75,z:6,pitch:-57,yaw:18,fov:73},null)})
  const env={sequenceTime:at,sequencePlaying:true,weather:{},clock:0}
  climate(settings,env,0)
  const alt=resolve(id==='grove'?waterMaterials.amber:waterMaterials.jade,settings)
  return {title,settings,baseline:settings,pins,playing:true,environment:true,keepMotion:true,
    playback:capturePlayback(2.75,env,{dx:0,dz:0,travelled:id==='squall'?19:0}),camera:lens,views,
    mix:{A:blendWater(settings,settings,0),B:blendWater(alt,alt,0),scope:'finish',percent:0}}
}
// Portable example that combines the path, depth map, material and section
// inspectors. Keep this a variant of Island channel in the project launcher.
export function estuaryStudy(quality='balanced'){
  const project=starterProject('channel',quality)
  const channel=channelPath({...channelTemplate(project.settings,'mouth'),
    fit:true,link:true,currents:true,background:.375})
  // The bed and the four current zones come from one path and remain
  // identical between the turquoise and sediment-rich finishing passes.
  const settings=resolve({...waterChannel(channel),colorRamp:waterRamps.lagoon,rampAmount:.68,
    bedDepth:13,depth:13,caustics:1.14,causticFocus:1.18,bedGrain:1.12,bedRelief:.32,
    floorTint:'#ffefcf',waterTint:'#036b80',shafts:1.12,shaftSpread:1.2,
    plants:.32,rocks:.23,fish:14,schoolSpread:.74,particles:.28},project.settings)
  const silt=resolve({...waterMaterials.jade,colorRamp:waterRamps.estuary,rampAmount:.91,
    shoal:'#a4d2a2',deep:'#064058',gameTint:'#318e87',waterTint:'#0d6759',
    floorTint:'#eed1a4',caustics:.62,clarity:1.9,visibility:16},settings)
  const lens=(x,z,altitude,yaw,pitch,fov)=>({...project.camera,area:settings.area,
    view:{x,z,altitude,yaw,pitch,fov}})
  const camera=lens(4,17,21,9,68,51)
  const views=[
    {name:'Estuary',...camera},
    {name:'Upstream shallows',...lens(-12,23,7.5,23,48,42)},
    {name:'Mouth of the river',...lens(20,19,9,20,53,49)},
    {name:'Over the bend',...lens(1,24,24,1,75,59)},
    {name:'Under the current',...lens(21,26,-2.8,62,-18,67)}
  ]
  const pins=[['rampAmount','Material'],['clarity','Shore'],['shoreDamping','Shore'],
    ['height','Motion'],['caustics','Shore'],['causticFocus','Dive']]
  const mix={scope:'finish',percent:0,A:blendWater(settings,settings,0),B:blendWater(silt,silt,0)}
  return {...project,title:'Estuary',settings,baseline:settings,camera,views,channel,pins,mix}
}

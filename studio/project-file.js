import {channelPath} from '../src/channel.js'
import {blendWater,choices,defaultView} from './undavell.js'
import {resolve} from '../src/surface.js'
import {validatePlayback} from '../src/transport.js'

// A look is runtime configuration. A project also stores authoring state.
// Keep this format out of the distributable water module.
export function workspaceJSON(workspace){
  const {settings,baseline,...rest}=workspace
  // Usually the reset state shares a depth grid with the current look.
  // Write only differences, avoiding up to 65,536 duplicated samples.
  const reset=Object.fromEntries(Object.entries(baseline).filter(([k,v])=>settings[k]!==v))
  return JSON.stringify({format:'undavell-studio',version:1,settings,reset,...rest})
}

export function cameraBookmark(sea){
  const {scene,area,tankView,followBoat}=sea.settings
  return {scene,area,tankView,followBoat,view:sea.view,framing:sea.framing}
}

// Validate the entire file before touching the live preview, including
// inactive mix slots and views. Copy only the recognized editor fields.
export function readWorkspace(data){
  const invalid=message=>{throw TypeError(message||'Choose a valid Undavell project file.')}
  if(data?.format!=='undavell-studio'||data.version!==1)
    invalid(data?.preset?'This is a water look. Open it in My looks.':'Choose an Undavell Studio v1 project.')
  function yesno(value){return typeof value==='boolean'?value:invalid()}
  function title(value){
    if(typeof value!=='string'||!value.trim()||value.length>64)invalid('Invalid name in project.')
    return value.trim()
  }
  function listed(options,value){return options.includes(value)?value:invalid()}
  function number(n,min,max){
    if(!Number.isFinite(n)||n<min||n>max)invalid('Invalid project value.')
    return n
  }
  function camera(c){
    const {scene,area,tankView,followBoat,view,framing}=c||{}
    listed(choices.scene,scene)
    listed(choices.area,area)
    listed(choices.tankView,tankView)
    yesno(followBoat)
    const clean={}
    for(const key of Object.keys(defaultView))clean[key]=number(view?.[key],-1e6,1e6)
    number(clean.fov,1,150)
    if(framing!==null&&area!=='tank')invalid('A fitted view needs a glass tank.')
    return {scene,area,tankView,followBoat,view:clean,framing:framing===null?null:{
      yaw:number(framing?.yaw,-3600,3600),pitch:number(framing?.pitch,-90,90),zoom:number(framing?.zoom,.1,3)
    }}
  }
  if(!data.settings?.preset||!data.reset||Array.isArray(data.reset)||typeof data.reset!=='object')invalid()
  const settings=resolve(data.settings)
  const baseline=Object.keys(data.reset).length?resolve({...settings,...data.reset}):settings
  const current=camera(data.camera)
  if(current.scene!==settings.scene||current.area!==settings.area)invalid('The camera and scene do not match.')
  if(!Array.isArray(data.views)||data.views.length>12)invalid('Use up to twelve saved camera views.')
  const views=Array.from(data.views,item=>({name:title(item?.name),...camera(item)}))
  const attrs=data.mix
  if(!attrs||!Number.isInteger(attrs.percent))invalid()
  const mix={scope:listed(['all','finish','motion','lighting'],attrs.scope),percent:number(attrs.percent,0,100)}
  const blendable=blendWater(settings,settings,0)
  for(const key of ['A','B']){
    const item=attrs[key]
    if(item===null){mix[key]=null;continue}
    if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).some(k=>!Object.hasOwn(blendable,k)))
      invalid('Invalid mix slot '+key)
    const s=resolve(item,settings)
    mix[key]=blendWater(s,s,0)
  }
  if(!Array.isArray(data.pins)||data.pins.length>256)invalid()
  const pins=Array.from(data.pins,item=>{
    if(!Array.isArray(item)||item.length!==2||typeof item[0]!=='string'||
        !Object.hasOwn(settings,item[0])||typeof settings[item[0]]==='object')invalid('Invalid pinned control.')
    return [item[0],title(item[1])]
  })
  const extra={}
  if(data.channel!==undefined){
    if(!settings.depthPaint)invalid('An editable channel requires its depth map.')
    extra.channel=channelPath(data.channel)
  }
  return {title:title(data.title),settings,baseline,mix,pins,views,camera:current,...extra,
    playing:yesno(data.playing),environment:yesno(data.environment),keepMotion:yesno(data.keepMotion),
    playback:validatePlayback(data.playback)}
}

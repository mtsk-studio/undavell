// Portable data only. These routines are also bundled into Studio so that
// the still, the live editor and the exported JSON use the same settings.
import {recipe,presets,scenes,conditions,defaultView,gamePatch,oceanLooks,ranges,weatherPatch} from './undavell.js'

export function previewCamera(scene){
  return {...defaultView,...({
    falls:{pitch:-3.5,altitude:3.1,fov:57},swamp:{pitch:2.65,altitude:1.34,fov:61,yaw:5},
    oasis:{pitch:7.6,altitude:3.35,fov:59,yaw:9},ocean:{altitude:5.7,pitch:5.7,fov:53}
  }[scene]||{})}
}

export function previewRequest(search='',hash=''){
  const spec=Object.create(null)
  if(hash.startsWith('#water=')){
    if(hash.length>16000)throw RangeError('Link too long. Paste the settings JSON instead.')
    const data=JSON.parse(decodeURIComponent(hash.slice(7)))
    if(!data||Array.isArray(data)||typeof data!=='object')throw TypeError('Expected water settings')
    Object.assign(spec,data)
  }
  const seen=new Set()
  for(const [key,value] of new URLSearchParams(search)){
    if(seen.has(key))throw RangeError('Repeated parameter '+key)
    seen.add(key)
    if(value.trim()==='')throw RangeError('Missing value for '+key)
    if(Object.hasOwn(ranges,key)||['x','z','pitch','yaw','altitude','fov','t'].includes(key)){
      if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value))throw TypeError('Expected a number for '+key)
      spec[key]=Number(value)
    }else if(['true','false'].includes(value))spec[key]=value==='true'
    else spec[key]=/^[0-9a-f]{6}$/i.test(value)&&String(presets['blue-water'][key]).startsWith('#')?'#'+value:value
  }
  return {...spec}
}

export function previewPlan(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw TypeError('Use a JSON object of water settings')
  const {preset,look,game,type,condition='day',angle='scene',t=0,x,z,pitch,yaw,altitude,fov,...edits}=input
  if(typeof condition!=='string'||!Object.hasOwn(conditions,condition))throw RangeError('Unknown condition')
  if(!Number.isFinite(t)||t<0||t>8)throw RangeError('Choose t from 0 to 8 seconds')
  let base
  if(preset!==undefined){
    if(typeof preset!=='string'||!Object.hasOwn(presets,preset))throw RangeError('Unknown preset')
    if(type!==undefined||game!==undefined||look!==undefined||input.condition!==undefined)
      throw RangeError('Use a saved preset or a scene recipe, not both')
    base={preset,...presets[preset]}
  }else{
    if(look!==undefined&&(typeof look!=='string'||!Object.hasOwn(oceanLooks,look)))throw RangeError('Unknown ocean look')
    const scene=edits.scene??'ocean'
    const style=type??edits.style??oceanLooks[look]?.style??(game===undefined?'natural':'game')
    if(typeof scene!=='string'||typeof style!=='string'||!Object.hasOwn(scenes,scene))throw RangeError('Unknown scene or style')
    if(type!==undefined&&edits.style!==undefined)throw RangeError('Use type or style once')
    delete edits.scene
    delete edits.style
    const id=look??(scene==='ocean'?({natural:'windsea',fantasy:'stormlight',cinematic:'stormlight'})[style]:undefined)
    const finish=id?oceanLooks[id]:null
    if(look!==undefined&&(scene!=='ocean'||finish.style!==(style==='cinematic'?'fantasy':style)))
      throw RangeError('Ocean look and scene or type do not match')
    base=recipe(scene,style,condition,finish||{})
    if(game!==undefined){
      if(typeof game!=='string'||base.style!=='game')throw RangeError('Choose Game to use a Game look')
      base={...base,...gamePatch(base,game)}
    }
    if(edits.weather!==undefined&&edits.weather!==base.weather){
      if(scene==='tank')throw RangeError('Glass tank uses indoor lighting')
      const {patch}=weatherPatch(base,condition,edits.weather)
      if(finish)for(const key of Object.keys(finish))delete patch[key]
      base={...base,...patch}
    }
  }
  for(const key of Object.keys(edits)){
    if(!Object.hasOwn(presets[base.preset],key))throw TypeError('Unknown setting '+key)
    if(Object.hasOwn(ranges,key)){
      const [lo,hi,step]=ranges[key],n=edits[key]
      if(!Number.isFinite(n)||n<lo||n>hi||step===1&&!Number.isInteger(n))
        throw RangeError(key+' must be '+(step===1?'an integer ':'')+'from '+lo+' to '+hi)
    }
  }
  // Supplying a complete base avoids reapplying a style to a Studio export.
  const settings=recipe(base.scene,base.style,'day',{...base,...edits})
  const tank=settings.area==='tank'
  const camera=previewCamera(settings.scene)
  if(angle==='drone')Object.assign(camera,{altitude:settings.scene==='ocean'?58:18,pitch:66,fov:72})
  else if(angle==='waterline')Object.assign(camera,{altitude:.68,pitch:4,fov:64})
  else if(angle==='dive')Object.assign(camera,{altitude:-Math.min(2,.42*settings.bedDepth),pitch:-14,fov:65})
  else if(angle!=='scene')throw RangeError('Unknown camera angle')
  if(tank&&angle!=='scene')throw RangeError('Use scene angle for Glass tank')
  const bounds={x:[-10000,10000],z:[-10000,10000],yaw:[-360,360],pitch:[-84,75],altitude:[-500,tank?5000:320],fov:[27,76]}
  const view={x,z,yaw,pitch,altitude,fov}
  for(const [k,v] of Object.entries(view)){
    if(v===undefined)continue
    if(!Number.isFinite(v)||v<bounds[k][0]||v>bounds[k][1])throw RangeError('Invalid camera '+k)
    camera[k]=v
  }
  if(camera.altitude<0&&!settings.underwater)throw RangeError('Enable underwater for this view')
  return {settings,camera:tank&&Object.values(view).every(v=>v===undefined)?null:camera,t}
}

export function compactPreview(settings,camera,t=0){
  const values={preset:settings.preset}
  const base=presets[settings.preset]
  for(const [key,v] of Object.entries(settings)){
    if(key!=='preset'&&JSON.stringify(v)!==JSON.stringify(base[key]))values[key]=v
  }
  return {...values,...camera,...(t?{t}:{})}
}

// Keep common share URLs short and readable. Complex settings stay in the
// fragment so large arrays never go in the HTTP request.
export function previewAddress(input){
  const fields=Object.entries(input)
  if(fields.length&&fields.every(([,v])=>['number','boolean','string'].includes(typeof v))){
    const query='?'+new URLSearchParams(input)
    if(query.length<=1000){
      const parsed=previewRequest(query)
      if(fields.every(([k,v])=>parsed[k]===v))return query
    }
  }
  return previewHash(input)
}

export function previewHash(input){
  const value='#water='+encodeURIComponent(JSON.stringify(input))
  return value.length>16000?'':value
}

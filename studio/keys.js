import {ranges,timelineFrame} from './undavell.js'
import {trackValue} from '../src/timeline.js'

// Motion studies are ordinary editable tracks. Time is measured in simulation
// seconds so exported setups play at the same rate in both renderers.
export function motionStudy(id,settings){
  const duration=id==='squall'?24:id==='sunset'?32:12
  const tracks=[]
  function channel(key,values){
    tracks.push({key,points:values.map((value,i)=>({time:i*duration/(values.length-1),value}))})
  }
  if(id==='squall'){
    channel('storm',[.04,.29,.97,.58,.04])
    channel('clouds',[.32,.72,1,.68,.32])
    channel('haze',[.16,.32,.57,.44,.16])
    channel('rain',[0,.07,.74,.12,0])
    channel('shortWaves',[.86,1.14,1.54,1.27,.86])
    channel('exposure',[1,.98,.86,.93,1])
    channel('lightTint',['#fff9ee','#a4c8e6','#fff9ee'])
  }else if(id==='sunset'){
    channel('hour',[15.1,16.9,17.76,18.38,19.6])
    channel('sunColor',['#fff8e9','#ffda99','#ff9f70','#ffbb9c','#acccff'])
    channel('skyTop',['#4683be','#5382b4','#535589','#333e71','#1c284e'])
    channel('glintTint',['#fffbe8','#ffcb90','#b7dcff'])
    channel('clouds',[.24,.54,.23])
    channel('haze',[.19,.32,.18])
  }else if(id==='tide'){
    const base=settings.height
    channel('height',[base,Math.min(.95,base*1.54+.08),base,base*.47,base])
    channel('deep',[settings.deep,'#2468a3','#003c60','#085048',settings.deep])
    channel('shoal',[settings.shoal,'#86f8df',settings.shoal])
    channel('foam',[settings.foam,.58,settings.foam,.08,settings.foam])
    channel('ripples',[settings.ripples,1.13,settings.ripples])
  }else throw RangeError('Unknown motion study')
  return {duration,mode:id==='sunset'?'pingpong':'loop',enabled:true,tracks}
}

export function freezeMotion(s,conditions,seconds){
  const patch=timelineFrame(s.timeline,seconds)
  if(patch.hour!==undefined)patch.cycle=0
  const sky=['storm','clouds','rain','haze']
  // A weather preset owns all four properties. Preserve the values on
  // unkeyed channels before transferring those controls to manual editing.
  if(sky.some(k=>k in patch)){
    patch.weather='manual'
    patch.weatherCycle=false
    for(const k of sky)patch[k]??=conditions[k]
  }
  return {...patch,timeline:null}
}

export function scaleMotion(clip,duration){
  if(!Number.isFinite(duration)||duration<1||duration>600)throw RangeError('Choose 1 to 600 seconds')
  const tracks=clip.tracks.map(track=>({...track,points:track.points.map(p=>({
    ...p,time:p.time===clip.duration?duration:p.time/clip.duration*duration
  }))}))
  return {...clip,duration,tracks}
}

// Keep point order stable while scrubbing. Neighbours can be closer than a
// hundredth of a second when a long clip is compressed to a short one.
export function movePoint(clip,track,index,patch){
  const p=track.points[index],points=track.points.slice()
  if(!p)throw RangeError('Choose an existing key')
  let time=p.time
  if(Number.isFinite(patch.time)){
    const before=points[index-1],after=points[index+1]
    const lo=before?Math.min(p.time,before.time+.001):0
    const hi=after?Math.max(p.time,after.time-.001):clip.duration
    time=Math.max(lo,Math.min(hi,patch.time))
  }
  points[index]={...p,...patch,time}
  return {...track,points}
}

export function chartFor(clip,track){
  const bounds=ranges[track.key]
  const limits=bounds?[track.key==='hour'?0:bounds[0],bounds[1]]:null
  // Sample a single channel, even when it is muted. This keeps the graph
  // responsive with 32 tracks, and avoids changing the live simulation.
  const values=Array.from({length:97},(_,i)=>trackValue(track,i*clip.duration/96,ranges))
  return {limits,values}
}

// A track is a sparse sequence of values for one setting. Do not animate
// topology, resource budgets or phase terms. Interpolating a wave direction
// directly would rotate an entire infinite ocean around the origin.
const fixed=new Set([
  'flumeX','flumeZ','flumeDepth','flumeLink','flumeSlope','flumeSize','flumeHead','flumeLoop','bioSeed',
  'centerX','centerZ','width','length','bedDepth','bedRelief','fallsHeight','flow',
  'quality','renderScale','reflectionScale','speed','cycle','sun','wind','windPeak',
  'waveSeed','gravity','density','bodyDensity','bounce','drag','drop','scale',
  'swellTurn','swellPeriod','waveGroups','crestFocus','fftVariation','orbitalChop','currentTurn','current','crossSwell','swellMix','fftSpread','peakShape',
  'oceanBand','rollerBand','windBandGain','chopBand','rippleBand','foamLife',
  'heading','shipX','shipZ','shipSpeed','sailingLimit','draft','stability','wakeStrength',
  'particleDrift','schoolSpeed','schoolSpread','shaftSpread','fish','plants','rocks','vegetation','swimSpeed','objectColor',
  'cloudSpeed','cloudScale','rippleSpeed','rippleDispersion','causticSpeed','mistDrift','brushFlow',
  'foamScale','grainScale','gustScale','cloudHeight','brushScale','gameScale','causticScale','weatherEase'
])
export function availableTracks(ranges,defaults){
  return Object.freeze(Object.keys(defaults).filter(key=>!fixed.has(key)&&
    (Object.hasOwn(ranges,key)||typeof defaults[key]==='string'&&defaults[key].startsWith('#'))))
}
const modes=['loop','once','pingpong'],curves=['smooth','linear','hold','easeIn','easeOut']
const checked=new WeakSet()
function fields(obj,allowed){
  if(!obj||typeof obj!=='object'||Object.keys(obj).some(k=>!allowed.includes(k)))throw TypeError('Invalid timeline fields')
}
export function normalizeTimeline(sequence,ranges,available){
  if(sequence===null||checked.has(sequence))return sequence
  fields(sequence,['duration','mode','enabled','tracks'])
  const {duration,mode='pingpong',enabled=true,tracks}=sequence
  if(!Number.isFinite(duration)||duration<1||duration>600||!modes.includes(mode)||typeof enabled!=='boolean')
    throw RangeError('Choose a timeline length from 1 to 600 seconds, and a valid repeat mode')
  if(!Array.isArray(tracks)||tracks.length>32)throw RangeError('Use up to 32 animation tracks')
  const used=new Set()
  const valid=Array.from(tracks,track=>{
    fields(track,['key','muted','points'])
    const {key,muted=false,points}=track
    if(!available.includes(key)||used.has(key)||typeof muted!=='boolean')throw RangeError('Choose a unique animatable setting')
    used.add(key)
    if(!Array.isArray(points)||points.length<1||points.length>64)throw RangeError('Each track needs 1 to 64 keys')
    let last=-1
    const data=Array.from(points,p=>{
      fields(p,['time','value','ease'])
      const {time,value,ease='smooth'}=p
      if(!Number.isFinite(time)||time<0||time<=last||time>duration||!curves.includes(ease))
        throw RangeError('Keep keys in increasing time order, within the clip')
      last=time
      const limit=ranges[key]
      const ok=limit?Number.isFinite(value)&&value>=(key==='hour'?0:limit[0])&&value<=limit[1]&&
        (limit[2]!==1||Number.isInteger(value)):typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)
      if(!ok)throw RangeError('Invalid keyframe for '+key)
      return Object.freeze({time,value,ease})
    })
    return Object.freeze({key,muted,points:Object.freeze(data)})
  })
  const snapshot=Object.freeze({duration,mode,enabled,tracks:Object.freeze(valid)})
  checked.add(snapshot)
  return snapshot
}

// Ease belongs to the segment leaving the left key, as in a curve editor.
function amount(x,curve){
  if(curve==='hold')return 0
  if(curve==='smooth')return x*x*(3-2*x)
  if(curve==='easeIn')return x*x
  if(curve==='easeOut')return x*(2-x)
  return x
}
function lerpColor(a,b,t){
  let result='#'
  for(let i=1;i<7;i+=2){
    const x=parseInt(a.slice(i,i+2),16),y=parseInt(b.slice(i,i+2),16)
    const byte=Math.round(((1-t)*x**2.2+t*y**2.2)**(1/2.2))
    result+=byte.toString(16).padStart(2,'0')
  }
  return result
}
export function trackValue(track,seconds,ranges){
  const p=track.points
  let i=0,j=p.length-1
  if(seconds<=p[i].time)return p[i].value
  if(seconds>=p[j].time)return p[j].value
  while(j-i>1){
    const m=(i+j)>>1
    if(seconds<p[m].time)j=m
    else i=m
  }
  const a=p[i],b=p[j]
  const t=amount((seconds-a.time)/(b.time-a.time),a.ease)
  if(!t||a.value===b.value)return a.value
  if(typeof a.value==='string')return lerpColor(a.value,b.value,t)
  let v=a.value+t*(b.value-a.value)
  if(track.key==='bearing'||track.key==='shelfAngle'){
    const delta=((b.value-a.value+540)%360)-180
    v=((a.value+t*delta+540)%360)-180
  }
  const [lo,hi,step]=ranges[track.key]
  return Math.min(hi,Math.max(lo,step===1?Math.round(v):v))
}
export function atPosition(clip,time,ranges){
  const patch={}
  for(const track of clip.tracks)if(!track.muted)patch[track.key]=trackValue(track,time,ranges)
  return patch
}
export function timelineCursor(config,state){
  const {timeline}=config
  const raw=state.sequenceTime||0
  if(!timeline)return 0
  const length=timeline.duration
  if(raw<=length)return raw
  if(timeline.mode==='loop')return raw%length
  if(timeline.mode==='pingpong')return length-Math.abs(raw%(2*length)-length)
  return length
}
export function running(config,state){
  const clip=config.timeline
  return !!clip?.enabled&&state.sequencePlaying!==false&&
    (clip.mode!=='once'||(state.sequenceTime||0)<clip.duration)
}
// A direct clock edit takes ownership of the matching animation channels.
// Keep the keys so the artist can restore them by unmuting the tracks.
export function manualChannels(cfg,patch){
  const clip=cfg.timeline
  if(!clip?.enabled)return patch
  const time=patch.hour!==undefined||patch.cycle!==undefined
  const weather=patch.weather!==undefined||patch.weatherCycle!==undefined
  const affects=t=>!t.muted&&(time&&t.key==='hour'||weather&&['clouds','haze','storm','rain'].includes(t.key))
  if(!clip.tracks.some(affects))return patch
  return {...patch,timeline:{...clip,tracks:clip.tracks.map(t=>affects(t)?{...t,muted:true}:t)}}
}
export function advanceTimeline(config,state,dt,ranges){
  if(!config.timeline?.enabled)return null
  if(dt>0&&Number.isFinite(dt)&&running(config,state))state.sequenceTime=(state.sequenceTime||0)+dt
  return atPosition(config.timeline,timelineCursor(config,state),ranges)
}
export function timelineDriver(getSettings,state,refresh){
  // Seeking affects water properties only. It never rewinds physics, a
  // user-controlled boat, transient splashes or the host animation loop.
  return {
    get timelineTime(){return timelineCursor(getSettings(),state)},
    get timelinePlaying(){return running(getSettings(),state)},
    seekTimeline(seconds){
      const {timeline}=getSettings()
      if(!timeline||!Number.isFinite(seconds)||seconds<0||seconds>timeline.duration)
        throw RangeError('Seek to a time within the selected timeline')
      state.sequenceTime=seconds
      state.sequencePlaying=false
      refresh()
    },
    playTimeline(on=true){
      if(typeof on!=='boolean')throw TypeError('Expected playback on or off')
      const {timeline}=getSettings()
      if(!timeline?.enabled)return false
      if(on&&timeline.mode==='once'&&state.sequenceTime>=timeline.duration)state.sequenceTime=0
      state.sequencePlaying=on
      refresh()
      return true
    }
  }
}
export function resetTimeline(state,before,after,preset){
  if(preset||!after.timeline||!before.timeline){
    state.sequenceTime=0
    state.sequencePlaying=true
  }else if(before.timeline!==after.timeline){
    // Keep edits at the displayed time, including the return leg of a
    // ping-pong loop. Changing length scales all keys and the playhead.
    const ratio=after.timeline.duration/before.timeline.duration
    const cursor=timelineCursor(before,state)
    const back=before.timeline.mode==='pingpong'&&after.timeline.mode==='pingpong'&&
      (state.sequenceTime||0)%(2*before.timeline.duration)>before.timeline.duration
    state.sequenceTime=(back?2*before.timeline.duration-cursor:cursor)*ratio
  }
}

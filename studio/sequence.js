import {ranges,timelineKeys} from './undavell.js'
import {trackValue} from '../src/timeline.js'
import {motionStudy,movePoint,scaleMotion,freezeMotion} from './keys.js'
import {curveEditor} from './curve.js'

export function sequenceEditor(sea,{apply,refresh,play,labels,search,describe}){
  let focused,clip,track,serial=0,writing=false,raf=0,previousTime
  const root=document.createElement('div')
  root.className='clip-editor'
  function el(tag,parent,text,css){
    const node=document.createElement(tag)
    if(css)node.className=css
    if(text)node.textContent=text
    parent.append(node)
    return node
  }
  const row=(parent,cls='')=>el('div',parent,null,'clip-row '+cls)
  function button(parent,name,fn,cls,help){
    const b=el('button',parent,name,cls)
    b.type='button'
    b.onclick=fn
    if(help){b.title=help;b.setAttribute('aria-label',help)}
    return b
  }
  function input(parent,title,type){
    const n=el('input',parent)
    n.type=type
    n.setAttribute('aria-label',title)
    return n
  }
  function number(parent,title,fn){
    const n=input(parent,title,'number')
    n.inputMode='decimal'
    n.step='any'
    n.onfocus=()=>n.select()
    n.onchange=()=>{
      const value=n.valueAsNumber
      if(Number.isFinite(value))fn(value)
      paint(true)
    }
    n.onkeydown=e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();paint(true);n.blur()}
      if(e.key==='Enter'){e.preventDefault();n.blur()}
    }
    return n
  }
  function select(parent,title,items,fn){
    const n=el('select',parent)
    n.setAttribute('aria-label',title)
    for(const [id,caption] of items)el('option',n,caption).value=id
    n.onchange=()=>fn(n.value)
    return n
  }
  const names=key=>key==='hour'?'Time of day':labels[key]||key
  const empty=el('div',root,null,'clip-empty')
  el('strong',empty,'Animate water')
  el('small',empty,'Start with an editable sequence, or add a control below to animate it from scratch.')
  const starters=row(empty,'clip-studies')
  function study(id){
    const next=motionStudy(id,sea.settings)
    focused=next.tracks[0].key
    commit(next,0,null,true)
  }
  const storm=button(starters,'Squall',()=>study('squall'))
  const sunset=button(starters,'Sunset',()=>study('sunset'))
  button(starters,'Tide',()=>study('tide'))
  const body=el('div',root,null,'clip-body')
  const head=row(body)
  const master=input(head,'Enable timeline','checkbox')
  master.title='Toggle all tracks'
  master.onchange=()=>commit({...clip,enabled:master.checked},sea.timelineTime,null,master.checked)
  const run=button(head,'Play',()=>{
    if(!clip.enabled)return commit({...clip,enabled:true},sea.timelineTime,null,true)
    const active=sea.timelinePlaying&&sea.playing
    sea.playTimeline(!active)
    if(!active)play()
    paint()
  },'clip-primary')
  const mode=select(head,'Playback mode',[['pingpong','Ping-pong'],['loop','Loop'],['once','Once']],
    mode=>commit({...clip,mode},sea.timelineTime,null,sea.timelinePlaying))
  const length=number(head,'Duration in seconds',v=>{
    const d=Math.min(600,Math.max(1,v))
    commit(scaleMotion(clip,d),sea.timelineTime*d/clip.duration,null,sea.timelinePlaying)
  })
  length.min=1
  length.max=600
  length.title='Duration in seconds. Rescales all key times.'
  el('span',head,'s')
  const layer=row(body)
  const tracks=select(layer,'Active animation track',[],key=>{focused=key;sync(true)})
  tracks.className='clip-fill'
  const mute=button(layer,'Mute',()=>replace({...track,muted:!track.muted},sea.timelineTime,null,sea.timelinePlaying))
  const remove=button(layer,'Delete',()=>removeTrack(),'clip-delete','Delete this track')
  const chart=el('div',body,null,'clip-chart')
  const graph=curveEditor(chart,{seek,move})
  const transport=row(body)
  button(transport,'‹',()=>skip(-1),'clip-skip','Previous key')
  const time=number(transport,'Playhead in seconds',seek)
  time.min=0
  el('span',transport,'s')
  button(transport,'›',()=>skip(1),'clip-skip','Next key')
  const add=button(transport,'Add key',()=>insert(),'clip-add')
  const erase=button(transport,'−',()=>eraseKey(),'clip-delete','Delete key')
  const editing=el('div',body,null,'clip-editing')
  const valueLine=row(editing)
  const caption=el('strong',valueLine)
  const level=input(valueLine,'Key color','color')
  const value=number(valueLine,'Key value',n=>tweak(n/factor()))
  const hex=input(valueLine,'Hex color','text')
  hex.maxLength=7
  hex.spellcheck=false
  hex.onchange=()=>{
    if(/^#[0-9a-f]{6}$/i.test(hex.value))tweak(hex.value)
    paint(true)
  }
  hex.onkeydown=e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();paint(true);hex.blur()}
    if(e.key==='Enter')hex.blur()
  }
  const unit=el('span',valueLine)
  const range=input(editing,'Key value slider','range')
  function continuous(n){
    let group
    n.oninput=()=>tweak(n.type==='range'?n.valueAsNumber:n.value,group??='clip-value-'+(++serial))
    n.onchange=n.onblur=()=>{group=null}
  }
  continuous(level)
  continuous(range)
  const settings=row(editing)
  const keyText=el('span',settings)
  const retime=number(settings,'Selected key time in seconds',t=>move(current(),{time:t}))
  const ease=select(settings,'Ease to next key',[['smooth','Smooth'],['linear','Linear'],['hold','Hold'],['easeIn','Ease in'],['easeOut','Ease out']],
    ease=>move(current(),{ease}))
  const help=el('small',body)
  const append=row(root)
  const available=select(append,'Choose a control to animate',[],()=>{})
  available.className='clip-fill'
  const newTrack=button(append,'Add track',()=>addTrack(available.value),'clip-primary')
  const footer=row(root,'clip-footer')
  const freeze=button(footer,'Keep this frame',()=>{
    const patch=freezeMotion(sea.settings,sea.conditions,sea.timelineTime)
    apply(patch)
    sync(true)
  },null,'Turn the current frame into editable static settings')
  button(footer,'Clear timeline',()=>commit(null),'clip-delete')
  const note=el('small',root)
  note.textContent='Waves and objects keep moving while you edit. Use Undo to recover a removed track.'

  function factor(){
    return track.key!=='hour'&&describe(track.key,1).endsWith('%')?100:1
  }
  function current(){
    return track.points.findIndex(p=>Math.abs(p.time-sea.timelineTime)<1e-7)
  }
  function commit(next,cursor,group,resume=false){
    writing=true
    try{
      sea.set({timeline:next})
      clip=sea.settings.timeline
      if(clip){
        const nextTime=Math.min(cursor,clip.duration)
        if(!resume||Math.abs(nextTime-sea.timelineTime)>1e-7)sea.seekTimeline(nextTime)
        if(resume&&clip.enabled){sea.playTimeline(true);play()}
      }
      refresh(group)
    }finally{writing=false}
    sync(true,!!group)
  }
  function replace(item,cursor,group,resume){
    commit({...clip,tracks:clip.tracks.map(t=>t===track?item:t)},cursor,group,resume)
  }
  function addTrack(key){
    if(!timelineKeys.includes(key)||clip?.tracks.length>=32||clip?.tracks.some(t=>t.key===key))return
    // Sample unmodified settings. Reading live height would apply the
    // storm multiplier twice on the first key.
    let initial=['clouds','storm','rain','haze','hour'].includes(key)?sea.conditions[key]:sea.settings[key]
    if(key==='hour'&&initial<0)initial=12
    const next=clip||{duration:10,mode:'pingpong',enabled:true,tracks:[]}
    const item={key,points:[{time:0,value:initial},{time:next.duration,value:initial}]}
    focused=key
    commit({...next,tracks:[...next.tracks,item]},0)
  }
  function removeTrack(){
    const tracks=clip.tracks.filter(item=>item!==track)
    focused=tracks[0]?.key
    commit(tracks.length?{...clip,tracks}:null,sea.timelineTime,null,sea.timelinePlaying)
  }
  function seek(seconds){
    sea.seekTimeline(Math.max(0,Math.min(clip.duration,seconds)))
    paint()
  }
  function skip(sign){
    const p=track.points,t=sea.timelineTime
    const dest=sign>0?p.find(k=>k.time>t+1e-7)||p[0]:p.slice().reverse().find(k=>k.time<t-1e-7)||p.at(-1)
    seek(dest.time)
  }
  function insert(v=trackValue(track,sea.timelineTime,ranges),group){
    if(current()>=0||track.points.length>=64)return
    const point={time:sea.timelineTime,value:v}
    replace({...track,points:[...track.points,point].sort((a,b)=>a.time-b.time)},point.time,group)
  }
  function eraseKey(){
    const i=current()
    if(i<0||track.points.length<2)return
    replace({...track,points:track.points.filter((_,index)=>i!==index)},sea.timelineTime)
  }
  function move(index,patch,group){
    if(index<0)return
    const item=movePoint(clip,track,index,patch)
    replace(item,item.points[index].time,group)
  }
  function tweak(v,group){
    const i=current()
    if(typeof v==='number'){
      const [lo,hi,step]=ranges[track.key]
      v=Math.max(track.key==='hour'?0:lo,Math.min(hi,step===1?Math.round(v):v))
    }
    if(i<0)insert(v,group)
    else move(i,{value:v},group)
  }

  function paint(force=false){
    if(!track)return
    const t=sea.timelineTime,index=current(),point=track.points[index]
    const playing=sea.timelinePlaying&&sea.playing
    const assign=(n,v)=>{if(force||document.activeElement!==n)n.value=v}
    graph.cursor(t)
    assign(time,+t.toFixed(3))
    assign(length,+clip.duration.toFixed(3))
    run.textContent=playing?'Pause':'Play'
    run.title=sea.settings.speed?'Toggle the timeline':'Set a nonzero wave speed in Motion to run time'
    const full=track.points.length>=64
    add.disabled=!!point||full
    add.textContent=point?'Key '+(index+1)+' / '+track.points.length:full?'64 keys':'Add key'
    erase.disabled=!point||track.points.length===1
    keyText.textContent=point?'Key at (s)':'Between keys'
    retime.hidden=!point
    ease.disabled=!point||index===track.points.length-1
    if(point){assign(retime,+point.time.toFixed(4));ease.value=point.ease}
    const v=trackValue(track,t,ranges)
    value.disabled=range.disabled=level.disabled=hex.disabled=full&&!point
    if(typeof v==='number'){
      range.value=v
      range.style.setProperty('--v',(v-range.min)/(range.max-range.min)*100+'%')
      assign(value,+(v*factor()).toFixed(4))
    }else{level.value=v;assign(hex,v)}
    help.textContent=!clip.enabled?'Timeline off. Enable it to preview keys.':
      track.muted?'Muted track. The base setting is in use.':
      !sea.settings.speed?'Motion speed is zero. Scrub to preview or increase speed.':
      !point?'Editing a value between keys inserts a new key.':
      'Drag a diamond to move a key. Easing applies to the next segment.'
  }
  function animate(now){
    raf=0
    if(!root.isConnected||!track||root.closest('[hidden]'))return
    if(!previousTime||now-previousTime>40){
      previousTime=now
      if(sea.timelineTime!==lastTime||sea.playing!==lastPlaying){
        paint()
        lastTime=sea.timelineTime
        lastPlaying=sea.playing
      }
    }
    raf=requestAnimationFrame(animate)
  }
  let lastTime,lastPlaying,source
  function sync(force=false,fast=false){
    if(writing||!root.isConnected)return
    const s=sea.settings
    if(!force&&source===s)return
    source=s
    clip=s.timeline
    track=clip?.tracks.find(t=>t.key===focused)||clip?.tracks[0]
    focused=track?.key
    const tank=s.area==='tank'
    empty.hidden=!!track
    body.hidden=footer.hidden=!track
    storm.hidden=sunset.hidden=tank
    note.hidden=!track
    if(!fast){
      const choices=new Map([['height','Wave height'],['foam','Foam'],['deep','Deep color']])
      if(!tank)choices.set('hour','Time of day')
      if(sea.settings.waveLayers?.length)choices.set('bandGain','Band strength')
      for(const [,label,key] of search())if(timelineKeys.includes(key))choices.set(key,label||names(key))
      const used=new Set(clip?.tracks.map(t=>t.key))
      available.replaceChildren()
      for(const [key,name] of [...choices].sort((a,b)=>a[1].localeCompare(b[1]))){
        if(!used.has(key))el('option',available,name).value=key
      }
      if(!used.has('height'))available.value='height'
      available.disabled=newTrack.disabled=used.size>=32||!available.options.length
      if(track){
        tracks.replaceChildren()
        for(const t of clip.tracks)el('option',tracks,(t.muted?'○ ':'')+names(t.key)).value=t.key
        tracks.value=focused
      }
    }
    if(!track)return
    master.checked=clip.enabled
    freeze.disabled=!clip.enabled||clip.tracks.every(t=>t.muted)
    mute.textContent=track.muted?'Unmute':'Mute'
    mode.value=clip.mode
    time.max=retime.max=clip.duration
    retime.min=0
    const limits=ranges[focused]
    caption.textContent=names(focused)
    if(limits){
      range.min=focused==='hour'?0:limits[0]
      range.max=limits[1]
      range.step=limits[2]
      value.min=range.min*factor()
      value.max=range.max*factor()
      unit.textContent=focused==='hour'?'h':describe(focused,1).replace(/^[\d.]+/,'').trim()
    }
    value.hidden=range.hidden=unit.hidden=!limits
    level.hidden=hex.hidden=!!limits
    graph.plot(clip,track)
    paint()
    if(!raf)raf=requestAnimationFrame(animate)
  }
  return {
    sync,
    resume(){if(root.isConnected&&track&&!raf)raf=requestAnimationFrame(animate)},
    mount(parent){parent.append(root);sync(true)},
    focus(key){focused=key;sync(true)}
  }
}

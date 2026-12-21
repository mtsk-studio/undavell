import {water,blendWater,activeWaveModel} from './undavell.js'

// Keep both sides on a common clock. Never modify the live Studio camera,
// slots, prop velocities or timeline to make a comparison.
export function compareSettings(base,slots){
  if(!slots.A||!slots.B)throw RangeError('Capture A and B first.')
  return ['A','B'].map(id=>{
    const slot=slots[id]
    const patch=blendWater(slot,slot,0,slots.scope)
    return {...base,...patch}
  })
}

export function compareWater(sea,{make,choose}){
  const dialog=make('dialog',document.body)
  dialog.id='compareWater'
  dialog.setAttribute('aria-labelledby','compareHeading')
  const bar=make('div',dialog)
  bar.className='compare-bar'
  make('h2',bar,'Compare water').id='compareHeading'
  const performanceLabel=make('output',bar)
  const button=(parent,label,fn)=>{
    const b=make('button',parent,label)
    b.type='button'
    b.onclick=fn
    return b
  }
  button(bar,'Close',()=>dialog.close())
  const stage=make('div',dialog)
  stage.className='compare-stage'
  const surfaces=make('div',stage)
  const left=make('span',stage,'A'),right=make('span',stage,'B')
  const line=make('div',stage)
  line.className='compare-line'
  line.setAttribute('aria-hidden','true')
  make('span',line,'‹  ›')
  const slider=make('input',stage)
  slider.setAttribute('aria-label','Visible share of A')
  Object.assign(slider,{type:'range',min:0,max:100,step:.1,value:50})
  function split(value){
    slider.value=value
    const ratio=slider.valueAsNumber
    stage.style.setProperty('--split',ratio+'%')
    slider.setAttribute('aria-valuetext',Math.round(ratio)+'% A, '+Math.round(100-ratio)+'% B')
    left.hidden=ratio<10
    right.hidden=ratio>90
  }
  slider.oninput=()=>split(slider.valueAsNumber)
  const controls=make('div',dialog)
  controls.className='compare-actions'
  const run=button(controls,'Play',()=>toggle(!playing))
  button(controls,'Restart',()=>{
    if(players.length!==2)return
    players.forEach(p=>p.restorePlayback(origin))
    advance(0)
  })
  button(controls,'50 / 50',()=>split(50))
  button(controls,'Save split PNG',()=>{
    if(players.length!==2)return
    const [a,b]=surfaces.children
    const canvas=Object.assign(document.createElement('canvas'),{width:a.width,height:a.height})
    const out=canvas.getContext('2d')
    const x=Math.round(slider.valueAsNumber/100*a.width)
    players[0].render()
    if(x)out.drawImage(a,0,0,x,a.height,0,0,x,a.height)
    players[1].render()
    if(x<b.width)out.drawImage(b,x,0,b.width-x,b.height,x,0,b.width-x,b.height)
    canvas.toBlob(blob=>{
      if(!blob)return
      const a=document.createElement('a')
      a.href=URL.createObjectURL(blob)
      a.download='undavell-split.png'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),2000)
    })
  })
  for(const k of ['A','B'])button(controls,'Use '+k,()=>dialog.close(k))
  const notice=make('small',dialog)
  const players=[]
  let origin,id=0,last=0,count=0,start=0,playing=false,resume=false
  function toggle(on){
    playing=on
    run.textContent=on?'Pause':'Play'
    if(on){
      start=last=performance.now()
      count=0
      if(!id)id=requestAnimationFrame(pair)
    }else{
      cancelAnimationFrame(id)
      id=0
      performanceLabel.value='Paused'
    }
    dialog.dataset.playing=String(on)
  }
  function advance(dt){
    try{
      for(const p of players)p.step(dt)
    }catch(e){failed(e)}
  }
  function pair(now){
    id=0
    if(!playing||!dialog.open)return
    if(!document.hidden&&now-last>=32){
      advance(Math.min(.1,(now-last)*.001))
      count++
      last=now
      if(now-start>900){
        performanceLabel.value=Math.round(count*1000/(now-start))+' FPS · pair'
        start=now
        count=0
      }
    }
    if(playing)id=requestAnimationFrame(pair)
  }
  function release(){
    toggle(false)
    for(const p of players)p.dispose()
    players.length=0
    for(const c of surfaces.children)c.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
    surfaces.replaceChildren()
  }
  function failed(e){
    release()
    controls.hidden=true
    notice.textContent='Comparison unavailable. '+e.message
  }
  dialog.onclose=()=>{
    release()
    if(resume)sea.play()
    if(['A','B'].includes(dialog.returnValue))choose(dialog.returnValue)
    origin=null
  }
  dialog.onkeydown=e=>{
    if(e.key===' '&&e.target!==run&&e.target.tagName!=='BUTTON'&&!controls.hidden){
      e.preventDefault()
      if(!e.repeat)toggle(!playing)
    }
  }
  return slots=>{
    if(dialog.open)return
    const configs=compareSettings(sea.settings,slots)
    resume=sea.playing
    origin=sea.capturePlayback()
    const view=sea.view,framing=sea.framing
    sea.pause()
    split(50)
    dialog.returnValue=''
    dialog.showModal()
    slider.focus({preventScroll:true})
    controls.hidden=true
    performanceLabel.value='Preparing…'
    notice.textContent='Preparing both looks at the current camera and wave time…'
    // Allow the dialog to paint before a new pair of shader programs starts.
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(!dialog.open)return
      try{
        const budget=innerWidth<660?'low':'balanced'
        const quality=sea.stats.quality==='low'?'low':budget
        for(const config of configs){
          const canvas=make('canvas',surfaces)
          canvas.setAttribute('aria-hidden','true')
          // Lower the picture budget for a pair without switching wave models.
          const p=water(canvas,{...config,quality,waveModel:activeWaveModel(config),
            renderScale:Math.min(1,sea.settings.renderScale)})
          players.push(p)
          p.pause()
          if(framing)p.frame(framing)
          else p.look(view)
          p.setEnvironmentEnabled(sea.environmentEnabled)
          p.restorePlayback(origin)
          p.step(0)
        }
        controls.hidden=false
        const keyed=sea.settings.timeline?.enabled&&sea.settings.timeline.tracks.some(t=>!t.muted)
        notice.textContent='Drag the divider. Both previews use '+quality+' detail. Temporary objects restart.'+
          (keyed?' Active animation tracks override their sliders on both sides.':'')
        toggle(false)
      }catch(e){failed(e)}
    }))
  }
}

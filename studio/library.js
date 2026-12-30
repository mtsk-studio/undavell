import {waterMaterials,waterTools,activeWaveModel,conditionKey,stylePatch,weatherPatch,timePatch,dayTimes} from './undavell.js'
import {manualChannels} from '../src/timeline.js'
import {water,scenes,waterTypes,conditions,recipe,oceanLooks,gameLooks,gamePatch,gameLookKey,defaultView,choices,ranges} from './undavell.js'

// Populated by the build with small WebP captures from this renderer.
// A changed clock, wave, lighting, or style invalidates the entire key.
const starterPreviews={}
export function previewSignature(key){
  let a=2166136261,b=5381
  for(let i=0;i<key.length;i++){
    const c=key.charCodeAt(i)
    a=Math.imul(a^c,16777619)
    b=Math.imul(b,33)^c
  }
  return (a>>>0).toString(36)+'-'+(b>>>0).toString(36)
}
function displayTime(hour){
  const minutes=Math.round(hour*60)%1440
  return hour<0?'Manual':[Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':')
}
// A direct clock edit takes ownership of that channel. Keep the animation
// data and all unrelated tracks, including the other half of the sky.
export function clockPriority(cfg,patch){
  return manualChannels(cfg,patch)
}
import {previewCamera} from './preview-spec.js'
export function sceneView(scene){return previewCamera(scene)}
export function library(sea,api){
  const {make,$,on,refresh,update,loadLook,enablePlay,createPreview=water}=api
  const query=new URLSearchParams(location.search)
  const lib=$('gallery'),tiles=$('tiles'),variants=$('variants')
  let stage=0,palette='day',generation=0,preview,canvas
  // Store the last few completed stills, never a live renderer per tile.
  // At 280 x 160, 18 RGBA previews need about 3.1 MiB of pixel data.
  const stills=new Map()
  let activeLook,outdoor
  // A closed aquarium has its own light. Pause the outdoor clock while
  // viewing it and resume the same sky when returning to open water.
  const tankLight={weather:'clear',hour:12,cycle:0,weatherCycle:false,cloudType:'cumulus'}
  function skyState(){
    const {hour}=sea.conditions
    const {weather,cloudType,weatherCycle,cycle,sun,storm,rain,clouds,haze}=sea.settings
    return {weather,cloudType,cycle,weatherCycle,hour:Math.min(23.99,hour),
      ...(hour<0?{sun}:{}),...(weather==='manual'?{storm,rain,clouds,haze}:{})}
  }
  function changeArea(tank){
    if(tank&&sea.settings.area!=='tank')outdoor={...skyState(),mode:sea.settings.mode}
    return tank?{...tankLight,mode:'reflection-only'}:outdoor||{mode:'complete'}
  }
  const initial=query.get('scene')
  const requested=query.get('type')==='cinematic'?'fantasy':query.get('type')
  const preset=query.get('preset')
  const timing=query.get('condition')
  const gameNames={lagoon:'Lagoon',paradise:'Sunlit reef',bubble:'Bubble reef',facets:'Faceted surf',pixel:'Pixel tide'}
  const gameMenu=$('gameLook')
  make('option',gameMenu,'Custom').disabled=true
  gameMenu.options[0].value=''
  for(const [id,label] of Object.entries(gameNames))make('option',gameMenu,label).value=id
  function applyGame(id){
    if(sea.settings.style!=='game'||!Object.hasOwn(gameLooks,id))return
    activeLook=undefined
    sea.set(gamePatch(sea.settings,id))
    update()
    refresh()
    title()
  }
  gameMenu.onchange=()=>applyGame(gameMenu.value)
  const extraNames={windsea:'Wind sea',northSea:'North Sea',crossing:'Crossing swells',offshore:'Offshore daylight',pacific:'Pacific daylight',atlantic:'Atlantic daylight',stormlight:'Stormlight',passage:'Silver passage',swell:'Ocean swell',toon:'Toon surf'}
  const names=['Water type','Scene','Weather']
  const prompts=['Choose a water type','Choose a scene','Choose weather']
  const builtins=$('builtins')
  make('option',builtins,'Choose a preset…').disabled=true
  for(const [id,label] of Object.entries(extraNames))make('option',builtins,label).value=id
  for(const [label,...keys] of Object.values(scenes)){
    const group=make('optgroup',builtins)
    group.label=label
    for(const key of keys)make('option',group,key.split('-').map(k=>k.charAt(0).toUpperCase()+k.slice(1)).join(' ')).value=key
  }
  builtins.selectedIndex=0
  builtins.onchange=()=>{
    const id=builtins.value
    if(Object.hasOwn(oceanLooks,id))chooseType(oceanLooks[id].style,id)
    else if(loadLook(id)){activeLook=undefined;palette=conditionKey(sea.settings)||'day';title()}
    builtins.selectedIndex=0
    $('looks').close()
  }
  const weatherLabels={clear:'Clear',breeze:'Breeze',windy:'Windy',overcast:'Overcast',rain:'Rain',storm:'Storm',manual:'Manual'}
  const weatherNotes={clear:'Open sky and calm air',breeze:'Light wind and small ripples',windy:'Stronger wind and crossing chop',
    overcast:'Cloud cover and softer light',rain:'Rainfall without lightning',storm:'Heavy clouds, rain and swells'}
  const lightMode=s=>s.mode==='plain'||s.mode==='inherit'||s.mode==='current'&&!s.studioLight
  function nightNote(){
    const s=sea.settings
    $('nightNote').hidden=!(sea.environmentEnabled&&s.style==='natural'&&s.scene==='ocean'&&!lightMode(s)&&sea.conditions.sun<0&&s.nightLift>.01&&sea.view.altitude>=0)
  }
  function title(){
    const s=sea.settings
    $('name').textContent=scenes[s.scene][0]
    $('waterKind').textContent=waterTypes[s.style][1]
    gameMenu.hidden=s.style!=='game'
    if(!gameMenu.hidden)gameMenu.value=gameLookKey(s)||''
    clockRefresh()
  }
  // The Studio starts every Cinematic sea with one wave train. The
  // underlying library still lets projects switch finishes on the same
  // physical water. A deliberate choice of another look takes priority.
  const defaultLook=(scene,style)=>scene!=='ocean'?undefined:style==='fantasy'?'stormlight':style==='natural'?'windsea':undefined
  function apply(scene,style,key,move=true,look,overrides={}){
    activeLook=look??defaultLook(scene,style)
    palette=key
    // A named look owns its tuned surface and lighting. A scene transfer
    // still supplies the live clock, weather, wave model and quality.
    const settings=look?{...overrides,...oceanLooks[look]}:{...oceanLooks[activeLook],...overrides}
    const config=recipe(scene,style,key,{quality:sea.settings.quality,...settings,...(scene==='tank'?changeArea(true):{})})
    sea.set(config)
    if(move&&scene!=='tank')sea.look(sceneView(scene))
    if(scene==='tank')sea.frame()
    $('drone').value=0
    $('heightText').textContent=sea.view.altitude.toFixed(1)+' m'
    update()
    refresh()
    title()
  }
  const locked=()=>$('keepMotion').checked
  const previewStyle=(style,look=defaultLook(sea.settings.scene,style))=>stylePatch(sea.settings,style,{condition:palette,keepMotion:locked(),fromLook:activeLook,look})
  function styleChange(style,look){
    const patch=previewStyle(style,look)
    activeLook=look??defaultLook(sea.settings.scene,style)
    return patch
  }
  $('keepMotion').onchange=()=>{
    const control=$('fields').querySelector('[name=keepMotion]')
    if(control)control.checked=locked()
    show(stage,$('stages').hidden)
    $('keepMotion').focus()
  }
  function studioLight(s){
    return lightMode(s)?{mode:s.area==='tank'?'reflection-only':'included'}:{}
  }
  // An explicit setting can equal the previous palette's default. Keep it
  // through weather and time changes, including a weather-only URL, while
  // allowing the condition to stage the strait and its boat route.
  function keepLook(change){
    if(activeLook)for(const key of Object.keys(oceanLooks[activeLook]))delete change.patch[key]
    return change
  }
  function setWeather(key,enableLight=true){
    const change=keepLook(weatherPatch(sea.settings,palette,key,locked(),sea.conditions))
    palette=change.palette
    applyClock(change.patch,enableLight)
  }
  // Reuse the current sky in a new setting, including a running clock or a
  // manually positioned sun. A scene's depth, terrain and hull stay local.
  function sceneOptions(style,destination){
    const cfg=sea.settings
    const {mode,...sky}=cfg.area==='tank'&&outdoor?outdoor:skyState()
    const keep={frameRate:cfg.frameRate,renderScale:cfg.renderScale,reflectionScale:cfg.reflectionScale,weatherTrack:cfg.weatherTrack,
      waveModel:cfg.waveModel,
      physics:cfg.physics,gravity:cfg.gravity,drag:cfg.drag,bodyDensity:cfg.bodyDensity,bounce:cfg.bounce,
      swimSpeed:cfg.swimSpeed,impact:cfg.impact,splashCrown:cfg.splashCrown,
      splashCohesion:cfg.splashCohesion,splashSize:cfg.splashSize,splashPigment:cfg.splashPigment,
      flash:cfg.flash,...sky}
    for(const key of Object.keys(cfg))if(key.startsWith('bio')||['finishLayers','waveLayers','regions'].includes(key))keep[key]=cfg[key]
    if(cfg.area!=='tank'&&destination!=='tank')Object.assign(keep,{underwater:cfg.underwater,simpleBed:cfg.simpleBed,crossing:cfg.crossing})
    const defaults=recipe(cfg.scene,cfg.style,palette,activeLook?oceanLooks[activeLook]:{})
    // Only carry hand-authored bands into other basins. A stock ocean
    // spectrum would otherwise replace the waves of the swamp or tank.
    if(defaults.waveLayers&&JSON.stringify(cfg.waveLayers)===JSON.stringify(defaults.waveLayers))delete keep.waveLayers
    for(const key of ['density','windResponse','fftEnergy','fftSpread','skylight','rainImpact','rainSize','rainStreaks','lightning']){
      if(cfg[key]!==defaults[key])keep[key]=cfg[key]
    }
    // Transfer hand-edited finish settings without overwriting the distinct
    // default artwork of each scene with the current scene's preset.
    if(style===cfg.style){
      const initial={...defaults}
      if(style==='game'){
        // The three motif controls identify each Game look even if both
        // pattern size and depth shading were edited. For a blended motif,
        // also check the local and original swatch scales.
        const motif=['gamePixel','gameCells','gameFacets']
        const ids=Object.keys(gameLooks)
        const swatch=gameLookKey(cfg)||ids.find(id=>motif.every(k=>cfg[k]===gameLooks[id][k]))||
          ids.find(id=>{
            const keys=[...motif,'gameScale','gameDepth']
            return [gamePatch(cfg,id),gameLooks[id]].some(g=>keys.filter(k=>cfg[k]===g[k]).length>=4)
          })
        if(swatch){
          Object.assign(initial,gamePatch(cfg,swatch))
          Object.assign(keep,gamePatch({scene:destination},swatch))
        }
      }
      for(const key of [...Object.keys(waterTools),...Object.keys(gameLooks.lagoon),'ink','steps','inkWeight','brushScale','brushFlow','paintBreaks','skyBands','cloudInk','foamTint','sunPeak']){
        if(cfg[key]!==initial[key])keep[key]=cfg[key]
      }
    }
    return keep
  }
  function chooseType(style,look,direct=false){
    const current=sea.settings
    if(look&&(current.scene!=='ocean'||current.area==='tank')){
      apply('ocean',style,palette,true,look,sceneOptions(style,'ocean'))
    }else if(current.style!==style||look||activeLook){
      sea.set(styleChange(style,look))
      update()
      refresh()
      title()
    }
    if(look||direct){if(lib.open)lib.close()}
    else show(1)
  }
  $('stages').onkeydown=event=>{
    const count=$('stages').children.length
    const next={ArrowLeft:(stage+count-1)%count,ArrowRight:(stage+1)%count,Home:0,End:count-1}
    if(!Object.hasOwn(next,event.key))return
    event.preventDefault()
    show(next[event.key])
  }
  // Only the library and first visit guide users through all three steps.
  // The labels on the preview edit one choice and return to the same view.
  function show(which,direct=false){
    const current=sea.settings
    const tank=current.area==='tank'
    if(tank&&which===2)which=1
    stage=which
    $('galleryTitle').textContent=direct?prompts[which]:'Water library'
    $('stages').hidden=direct
    const live=sea.conditions
    const openSea=current.scene==='ocean'&&current.area!=='tank'
    const jobs=[]
    const token=++generation
    tiles.replaceChildren()
    variants.replaceChildren()
    variants.hidden=direct||which!==1||current.style!=='game'
    if(!variants.hidden){
      const key=gameLookKey(current)
      for(const [id,label] of Object.entries(gameNames)){
        const b=make('button',variants,label)
        b.setAttribute('aria-pressed',String(key===id))
        b.style.setProperty('--deep',gamePatch(current,id).deep)
        b.style.setProperty('--shoal',gamePatch(current,id).shoal)
        b.onclick=()=>{applyGame(id);show(1)}
      }
    }
    $('stages').replaceChildren()
    if(!direct)names.slice(0,tank?2:3).forEach((name,i)=>{
      const b=make('button',$('stages'),(i+1)+'  '+name)
      b.setAttribute('aria-pressed',String(i===which))
      b.onclick=()=>show(i)
    })
    function card(label,note,active,config,choose){
      const b=make('button',tiles)
      b.setAttribute('aria-label',label)
      b.setAttribute('aria-pressed',String(active))
      const frame=make('canvas',b)
      if(config.area==='tank'&&config.style==='anime')frame.style.background='radial-gradient(ellipse at 50% 46%,#497aab,#213b68 50%,#101934)'
      frame.width=280
      frame.height=160
      make('span',b,label)
      if(note)make('small',b,note)
      b.onclick=choose
      const enabled=config.area==='tank'||sea.environmentEnabled
      const hour=tank?config.hour:Math.min(23.99,live.hour)
      const settings={...config,hour,...(config.area==='tank'?tankLight:{}),cycle:0,weatherCycle:false,
        waveModel:activeWaveModel(config),quality:'low',object:'none'}
      // A dynamic map would make the cache both large and short-lived.
      const key=settings.depthPaint?null:JSON.stringify([enabled,settings])
      const cached=stills.get(key)
      const source=key&&!direct&&which<2&&starterPreviews[previewSignature(key)]
      if(cached){
        frame.getContext('2d').drawImage(cached,0,0)
        stills.delete(key)
        stills.set(key,cached)
      }else if(source){
        const image=new Image()
        frame.setAttribute('aria-busy','true')
        image.onload=()=>{
          if(!lib.open||generation!==token)return
          frame.getContext('2d').drawImage(image,0,0)
          frame.setAttribute('aria-busy','false')
        }
        // Missing assets or unsupported WebP must not strand a card.
        image.onerror=()=>{
          if(!lib.open||generation!==token)return
          jobs.push({settings,frame,key,enabled})
          schedule()
        }
        image.src=source
      }else{
        frame.setAttribute('aria-busy','true')
        jobs.push({settings,frame,key,enabled})
      }
    }
    if(which===0){
      // The guided picker compares types in Open Sea. A direct edit
      // previews the result in the user's existing scene and weather.
      for(const [id,[,label,hint]] of Object.entries(waterTypes)){
        const config=direct||openSea&&current.area==='infinite'
          ?id===current.style&&(direct||!activeLook)?current:{...current,...previewStyle(id)}
          :recipe('ocean',id,palette,{...oceanLooks[defaultLook('ocean',id)],...sceneOptions(id,'ocean')})
        card(label,hint,id===current.style,config,()=>{
          if(direct&&id===current.style)lib.close()
          else chooseType(id,undefined,direct)
        })
      }
    }else if(which===1){
      const style=current.style
      for(const [id,[label]] of Object.entries(scenes)){
        const selected=id===current.scene
        const config=selected?current:recipe(id,style,palette,{...oceanLooks[defaultLook(id,style)],...sceneOptions(style,id)})
        card(label,'',selected,config,()=>{
          if(!selected)apply(id,style,palette,true,undefined,sceneOptions(style,id))
          if(direct||id==='tank')lib.close()
          else show(2)
        })
      }
    }else{
      for(const id of choices.weather){
        if(id==='manual')continue
        const {patch}=keepLook(weatherPatch(current,palette,id,locked(),live))
        const config={...current,...patch,...studioLight(current)}
        const thunder=config.scene==='ocean'&&config.style==='fantasy'&&id==='storm'&&config.land
        card(weatherLabels[id],thunder?'Thunder Strait · strong swells':weatherNotes[id],id===live.weather,config,()=>{
          if(!direct||id!==current.weather||current.weatherCycle||current.timeline?.enabled)setWeather(id)
          lib.close()
        })
      }
    }
    $('holdMotion').hidden=which!==0||!openSea
    tiles.dataset.stage=which
    if(!lib.open)lib.showModal()
    lib.scrollTop=0
    const focus=direct?tiles.querySelector('[aria-pressed="true"]')||tiles.firstElementChild:$('stages').children[which]
    focus.focus({preventScroll:true})
    if(direct&&focus.getBoundingClientRect().bottom>lib.getBoundingClientRect().bottom)
      focus.scrollIntoView({block:'nearest',inline:'nearest'})
    // One thumbnail per frame. A detached, paused renderer keeps the working scene untouched.
    let queued=false
    function schedule(){
      if(queued||!jobs.length)return
      queued=true
      requestAnimationFrame(paint)
    }
    async function paint(){
      if(!lib.open||generation!==token||!jobs.length)return
      if(!preview){
        canvas=document.createElement('canvas')
        canvas.width=280
        canvas.height=160
        preview=createPreview(canvas,{quality:'low'})
        preview.pause()
      }
      const {settings,frame,key,enabled}=jobs.shift()
      preview.setEnvironmentEnabled(enabled)
      preview.set(settings)
      if(settings.area==='tank')preview.frame()
      else preview.look(sceneView(settings.scene))
      // A scene or weather change may reuse this context before the
      // driver is done. A superseded task must never publish that frame.
      if(preview.prepare){
        try{await preview.prepare()}catch(error){
          if(!lib.open||generation!==token)return
          throw error
        }
        if(!lib.open||generation!==token)return
      }
      preview.render()
      frame.getContext('2d').drawImage(canvas,0,0)
      frame.setAttribute('aria-busy','false')
      // Keep the snapshot independent of the button and its event closures.
      const copy=document.createElement('canvas')
      copy.width=frame.width
      copy.height=frame.height
      copy.getContext('2d').drawImage(frame,0,0)
      if(key){
        if(stills.size>=18)stills.delete(stills.keys().next().value)
        stills.set(key,copy)
      }
      queued=false
      schedule()
    }
    schedule()
  }
  on('catalog',()=>show(0))
  on('waterKind',()=>show(0,true))
  on('name',()=>show(1,true))
  on('conditionsBtn',()=>show(2,true))
  on('closeGallery',()=>lib.close())
  lib.onclose=()=>{if(!lib.open)generation++}
  const slider=$('hour'),editor=$('hourText'),shortcut=$('timePreset')
  let scrubFrame=0,finishScrub=false,timeEdited=false
  for(const w of choices.weather)make('option',$('skyWeather'),weatherLabels[w]).value=w
  function matchingTime(hour){
    return hour<0?'':Object.keys(dayTimes).find(k=>Math.round(dayTimes[k][1]*60)===Math.round(hour*60)%1440)||''
  }
  function timeOptions(select,enableLight=true){
    make('option',select,'Custom').disabled=true
    select.options[0].value=''
    for(const [key,[label,hour]] of Object.entries(dayTimes)){
      make('option',select,label+' · '+displayTime(hour)).value=key
    }
    select.value=matchingTime(sea.conditions.hour)
    select.onchange=()=>{
      const change=keepLook(timePatch(sea.settings,palette,select.value,locked()))
      palette=change.palette
      applyClock(change.patch,enableLight)
    }
  }
  timeOptions(shortcut)
  function showTime(hour){
    const text=displayTime(hour)
    $('clock').querySelector('span').textContent=text
    if(document.activeElement!==editor)editor.value=hour<0?'':text
    if(document.activeElement!==shortcut)shortcut.value=matchingTime(hour)
    slider.setAttribute('aria-valuetext',text)
  }
  function clockRefresh(){
    const cfg=sea.settings,live=sea.conditions
    nightNote()
    const keyed=cfg.timeline?.enabled&&cfg.timeline.tracks.filter(t=>!t.muted).map(t=>t.key)
    const keyedWeather=keyed&&['storm','rain','haze','clouds'].some(k=>keyed.includes(k))
    $('conditionsBtn').textContent=keyedWeather?'Animated':weatherLabels[live.weather]
    if(!scrubFrame)showTime(live.hour)
    if($('day').hidden)return
    if(!scrubFrame)slider.value=live.hour<0?720:Math.round(live.hour*60)%1440
    if(document.activeElement!==$('skyWeather'))$('skyWeather').value=live.weather
    const summary='Sun '+Math.round(live.sun)+'°   ·   Clouds '+Math.round(live.clouds*100)+'%   ·   Rain '+Math.round(live.rain*100)+'%'
    if($('skySummary').textContent!==summary)$('skySummary').textContent=summary
    $('autoSky').checked=cfg.weatherCycle
    $('runDay').textContent=cfg.cycle?'Stop day cycle':'Play full day'
    $('clockNote').textContent=editor.getAttribute('aria-invalid')==='true'?'Enter a time between 00:00 and 23:59.':
      keyedWeather||keyed&&keyed.includes('hour')?'Editing time or weather mutes its matching animation tracks. Unmute them in Timeline.':
      lightMode(cfg)?'Changing time or weather enables Studio lighting.':
      cfg.weatherCycle?'Weather changes every three simulated hours.':''
    $('clockNote').hidden=!$('clockNote').textContent
  }
  function toggleDay(open){
    $('day').hidden=!open
    $('clock').setAttribute('aria-expanded',String(open))
    clockRefresh()
  }
  on('clock',()=>toggleDay($('day').hidden))
  on('closeDay',()=>toggleDay(false))
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#day,#clock'))toggleDay(false)})
  document.addEventListener('keydown',e=>{if(e.key==='Escape')toggleDay(false)})
  function applyClock(patch,enableLight=true){
    cancelAnimationFrame(scrubFrame)
    scrubFrame=0
    finishScrub=false
    if(patch.hour!==undefined)patch.hour=Math.min(23.99,patch.hour)
    sea.set(clockPriority(sea.settings,{...patch,...(enableLight?studioLight(sea.settings):{})}))
    update(false)
    title()
    refresh()
  }
  // Pointer events can outpace rendering. Keep the thumb and clock immediate,
  // batch the simulation update, and rebuild Customize only on release.
  function scrub(){
    scrubFrame=0
    const hour=slider.valueAsNumber/60
    if(sea.settings.hour!==hour||sea.settings.cycle||sea.settings.timeline?.enabled){
      sea.set(clockPriority(sea.settings,{cycle:0,hour,...studioLight(sea.settings)}))
    }
    if(finishScrub){
      finishScrub=false
      update(false)
      refresh()
    }
    clockRefresh()
  }
  slider.oninput=()=>{
    showTime(slider.valueAsNumber/60)
    if(!scrubFrame)scrubFrame=requestAnimationFrame(scrub)
  }
  slider.onchange=()=>{
    finishScrub=true
    if(!scrubFrame)scrubFrame=requestAnimationFrame(scrub)
  }
  editor.onfocus=()=>{timeEdited=false;editor.select()}
  editor.oninput=()=>{timeEdited=true;editor.removeAttribute('aria-invalid')}
  function commitTime(){
    const parts=/^([01]?\d|2[0-3]):?([0-5]\d)$/.exec(editor.value.trim())
    if(!parts){
      editor.setAttribute('aria-invalid','true')
      clockRefresh()
      return false
    }
    editor.removeAttribute('aria-invalid')
    timeEdited=false
    const hour=Number(parts[1])+Number(parts[2])/60
    editor.value=displayTime(hour)
    applyClock({hour,cycle:0})
    return true
  }
  editor.onkeydown=e=>{
    if(e.key==='Enter'){
      e.preventDefault()
      if(commitTime())editor.blur()
    }else if(e.key==='Escape'){
      e.stopPropagation()
      timeEdited=false
      editor.value=displayTime(sea.conditions.hour)
      editor.blur()
    }
  }
  editor.onblur=()=>{
    if(timeEdited)commitTime()
    editor.removeAttribute('aria-invalid')
    clockRefresh()
  }
  for(const [key,delta] of [['backHour',-60],['backMinute',-1],['nextMinute',1],['nextHour',60]]){
    $(key).onclick=()=>{
      if(scrubFrame){cancelAnimationFrame(scrubFrame);scrub()}
      const h=sea.conditions.hour
      const minute=Math.round((h<0?12:h)*60)
      applyClock({hour:((minute+1440+delta)%1440)/60,cycle:0})
    }
  }
  $('skyWeather').onchange=()=>setWeather($('skyWeather').value)
  $('autoSky').onchange=()=>applyClock({weatherCycle:$('autoSky').checked,weather:sea.conditions.weather})
  $('daySpeed').onchange=()=>{if(sea.settings.cycle)applyClock({hour:sea.conditions.hour,cycle:Number($('daySpeed').value)})}
  on('runDay',()=>{
    const s=sea.settings
    applyClock({cycle:s.cycle?0:Number($('daySpeed').value),hour:sea.conditions.hour<0?6:Math.min(23.99,sea.conditions.hour)})
    enablePlay()
  })
  setInterval(()=>{if(!document.hidden&&(sea.settings.cycle||sea.settings.timeline?.enabled||!$('day').hidden))clockRefresh()},240)
  if(preset&&loadLook(preset)){palette=conditionKey(sea.settings)||'day'}
  else if((!initial||initial==='ocean')&&Object.hasOwn(oceanLooks,query.get('look'))){
    const look=query.get('look')
    apply('ocean',oceanLooks[look].style,Object.hasOwn(conditions,timing)?timing:'day',true,look)
  }else if(initial==='ocean'&&(requested==='fft'||query.get('waveModel')==='fft')&&Object.hasOwn(waterTypes,query.get('fftBase'))){
    const vessel=query.get('vessel'),speed={still:0,fast:6,off:0}
    palette=Object.hasOwn(conditions,timing)?timing:'day'
    const style=query.get('fftBase')
    activeLook=defaultLook('ocean',style)
    const config=recipe('ocean',style,palette,{quality:sea.settings.quality,...oceanLooks[activeLook]})
    sea.set({...config,waveModel:'fft',followBoat:true,...(vessel==='off'?{boat:false,land:false}:{}),
      ...(Object.hasOwn(speed,vessel)?{shipSpeed:speed[vessel]}:{})})
    sea.look(sceneView('ocean'))
    update()
    refresh()
  }else{
    const scene=Object.hasOwn(scenes,initial)?initial:requested==='fft'?'ocean':'cove'
    const valid=Object.hasOwn(waterTypes,requested)
    apply(scene,valid?requested:'natural',Object.hasOwn(conditions,timing)?timing:'day')
  }
  const weather=query.get('weather'),hour=Number(query.get('hour')),patch={}
  for(const key of ['kelvinWake','wakeGlow','windAlignment','diveLamp','bubblePlume','windBuild','wakeDuration','shipSpeed']){
    const value=query.get(key)?.trim()
    if(value&&Number.isFinite(+value)){
      const [lo,hi]=ranges[key]
      patch[key]=Math.max(lo,Math.min(hi,+value))
    }
  }
  if(requested==='fft')patch.waveModel='fft'
  else if(choices.waveModel.includes(query.get('waveModel')))patch.waveModel=query.get('waveModel')
  if(sea.settings.style==='game'&&Object.hasOwn(gameLooks,query.get('game')))Object.assign(patch,gamePatch(sea.settings,query.get('game')))
  if(sea.settings.area==='tank'&&query.get('aquarium')==='1')Object.assign(patch,{tankLife:true})
  if(sea.settings.area!=='tank'&&choices.weather.includes(weather)&&weather!==sea.settings.weather){
    const change=keepLook(weatherPatch(sea.settings,palette,weather,false,sea.conditions))
    palette=change.palette
    Object.assign(patch,change.patch)
  }
  if(sea.settings.area!=='tank'&&query.get('hour')&&hour>=0&&hour<=23.99)Object.assign(patch,{hour,cycle:0})
  const material=query.get('material')
  if(Object.hasOwn(waterMaterials,material))Object.assign(patch,waterMaterials[material])
  // A preview link can use a smaller canvas without changing the wave
  // model, forcing an outdoor sky, or changing any preset's defaults.
  const adjustLight=Object.keys(patch).length>0
  const scale=Number(query.get('renderScale'))
  const [minScale,maxScale,step]=ranges.renderScale
  if(scale>=minScale&&scale<=maxScale)patch.renderScale=Number((Math.round(scale/step)*step).toFixed(2))
  // A shared URL describes the opening frame. Apply its weather before
  // the first draw, without easing from the gallery's default clear sky.
  // Interactive changes below still transition on the simulation clock.
  if(adjustLight||patch.renderScale){
    const openingWeather=sea.playing&&patch.weather!==undefined
    if(openingWeather)sea.pause()
    try{applyClock(patch,adjustLight)}finally{if(openingWeather)sea.play()}
  }
  if(query.get('shelf')==='1'&&sea.settings.scene==='ocean'){
    sea.set({shelf:true,followBoat:false})
    sea.look({altitude:10,pitch:25,fov:54})
    update()
    refresh()
  }
  if(query.get('sail')==='1'&&sea.vessel){
    sea.set({shipSpeed:5.8,followBoat:true})
    sea.look({...sceneView('ocean'),altitude:4.65,pitch:3.1})
    refresh()
    update()
  }
  if(!initial&&!preset&&!activeLook&&requested!=='fft'&&!api.openingProject)
    show(Object.hasOwn(waterTypes,requested)?1:0)
  title()
  return {nightNote,title,show,timeOptions,setWeather,
    styleChange,applyGame,gameNames,changeArea,
    restore(){
      activeLook=undefined
      palette=conditionKey(sea.settings)||(sea.settings.weather==='storm'?'storm':'day')
      title()
    },
    close:()=>toggleDay(false)}

}

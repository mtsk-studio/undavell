import {flumeDefaults} from './flume.js'
import {bioDefaults} from './fields.js'
import {waterMaterials,blendWater} from './blend.js'
import {waterTools} from './tools.js'
import {choices,ranges,activeWaveModel,resolve} from './surface.js'
import {waterTypes,stylePatch} from './catalog.js'
import {manualChannels} from './timeline.js'
import {parkSkyClock} from './transport.js'
import {waterRamps,rampRange} from './ramp.js'
import {zoneLimits,curveLimits,hasFlow} from './zones.js'

// Validate the source before producing any patch. A water transfer never
// takes ownership of the host's clock, world coordinates or attachments.
export function waterPatch(source,scope='water'){
  let data=typeof source==='string'?JSON.parse(source):source
  if(data?.format==='undavell-studio'){
    if(data.version!==1)throw TypeError('Unsupported Studio project version')
    data=data.settings
  }
  if(!data||typeof data!=='object'||Array.isArray(data)||!Object.hasOwn(data,'preset'))
    throw TypeError('Choose a water JSON or Studio project with a preset')
  const s=resolve(data)
  if(scope==='scene')return s
  const take=keys=>Object.fromEntries(keys.map(k=>[k,s[k]]))
  if(scope==='timeline'){
    if(!s.timeline?.tracks.length)throw RangeError('This file has no animation tracks')
    return {timeline:s.timeline}
  }
  if(scope==='zones'){
    if(!s.zones.length)throw RangeError('This file has no current zones')
    return take(['zones','zoneDrift'])
  }
  if(scope==='flow'){
    if(!s.flume||s.area==='tank')throw RangeError('Choose a bounded water setup.')
    return take([...Object.keys(flumeDefaults),'regions','depthPaint','depth','shelf','shoreDepth','shelfWidth',
      'shelfOffset','shelfAngle','shelfRoughness','zones','zoneDrift','bedFollowsDepth','area','centerX','centerZ','width','length'])
  }
  if(scope==='regions'){
    if(!s.regions?.length)throw RangeError('This file has no region layers.')
    return {regions:s.regions}
  }
  if(scope==='map'){
    if(!s.depthPaint&&!s.shelf)throw RangeError('This file has no painted depth or shelf')
    return take(['depthPaint','depth','shelf','shoreDepth','shelfWidth','shelfOffset','shelfAngle',
      'shelfRoughness','shoreTransparency','shoreFoam','shoreRange','shoreDamping','shoreFade','bedFollowsDepth'])
  }
  if(!['finish','motion','water'].includes(scope))throw RangeError('Choose a valid water transfer')
  const patch={}
  if(scope!=='motion')Object.assign(patch,blendWater(s,s,0,'finish'),take(['style','surfaceFilter',...Object.keys(bioDefaults).filter(k=>k!=='waveLayers')]))
  if(scope!=='finish')Object.assign(patch,blendWater(s,s,0,'motion'),take(['waveModel','waveSeed','waveLayers']))
  return patch
}

// Run before mounting water. Return data only. The application decides whether
// to use the suggested bounds and viewpoint or keep its own camera.
export function inspectScene(T,scene,camera,region=scene){
  const box=new T.Box3().setFromObject(region)
  if(box.isEmpty())throw RangeError('Select a mesh or a populated group as the region')
  const center=box.getCenter(new T.Vector3())
  const size=box.getSize(new T.Vector3())
  const maxDim=Math.max(size.x,size.z,1)
  const eye=camera.getWorldPosition(new T.Vector3())
  const direction=eye.clone().sub(center)
  direction.y=0
  if(direction.lengthSq()<.00001)direction.z=1
  direction.normalize()
  const fov=(camera.getEffectiveFOV?.()||camera.fov||50)*Math.PI/180
  const distance=Math.hypot(size.x,size.z)*.58/(Math.tan(fov*.5)*Math.min(camera.aspect||1,1))+maxDim*.5
  const position=direction.multiplyScalar(distance).add(center)
  position.y=Math.max(size.y*.65,maxDim*.4,1.8)
  const clamp=(n,min,max)=>Math.max(min,Math.min(n,max))
  const options={mode:'inherit',area:'rectangle',width:clamp(size.x,1,500),length:clamp(size.z,1,500),
    centerX:clamp(center.x,-250,250),centerZ:clamp(center.z,-250,250)}
  return {options,position:position.toArray(),target:[center.x,0,center.z],
    boundsClamped:size.x<1||size.z<1||size.x>500||size.z>500||Math.abs(center.x)>250||Math.abs(center.z)>250}
}

// Preserve the public setting names in search so an AI brief and the host
// inspector refer to the same controls, even with different visible labels.
const groups={
  Flow:Object.keys(flumeDefaults).join(' '),
  Bioluminescence:Object.keys(bioDefaults).filter(k=>k.startsWith('bio')&&k!=='bioSource').join(' '),
  Water:'mode style material deep shoal opacity clarity reflection glitter shimmer roughness microDetail grainScale crossRipples windGrain rippleCoupling rippleDispersion rippleFilter distantWaves slopeMask skySoftness glintBreakup glintScatter gustScale crestLight crestTint crestMix facetResponse glow emission',
  Material:'rampAmount absorbRed absorbGreen absorbBlue scatterTint scatterPower ior fresnelPower mirrorWarp mirrorTint glintTint glintLimit shadowTint lightTint iridescence filmWidth',
  Finish:'exposure filmGrade nightLift waterContrast waterChroma ink steps inkWeight brushScale brushFlow paintBreaks skyBands cloudInk gameStyle gameTint gameCells gameFacets gamePixel gameSparkle gameFoam gameDepth gameLines gameScale gameFinish',
  Motion:'waveModel height scale chop wind current speed ripples shortWaves crossSwell swellMix swellBalance swellPeriod waveGroups windBuild crestFocus calmCrests ridgeDetail fftVariation orbitalChop waveSeed swellTurn currentTurn gustiness streaks rippleSpeed windPeak peakShape oceanBand rollerBand windBandGain chopBand rippleBand fftEnergy fftSpread windAlignment',
  Foam:'foam foamLife foamCarry foamTransport foamTint foamScale foamEdge foamCover breakBias crestSpray wash wakeStrength wakeFoam wakeSplit kelvinWake wakeGlow sprayAmount',
  Shore:'depth basinRelief bankCover shelf shoreDepth shelfWidth shelfOffset shelfAngle shelfRoughness shoreDamping shoreRange shoreFade shoreFoam shoreTransparency bedFollowsDepth',
  Lighting:'hour sun sunPeak bearing intensity skylight skyTop sunColor halo sunSize sunSpread bloom lensBloom glintSize glintExposure stars stormLift stormWindow stormTint',
  Weather:'weather cycle weatherCycle weatherEase windResponse storm calmHeight stormSwell flash lightning rain rainStreaks rainSize rainImpact haze mist mistHeight mistDrift clouds cloudType cloudDepth cloudTower cloudScale cloudSpeed cloudShadow cloudHeight',
  Underwater:'underwater simpleBed crossing underwaterView bed bedDepth bedRelief surfaceFilter waterTint visibility overheadGain diveFalloff shafts shaftTint shaftSpread caustics causticScale causticFocus causticSpeed floorTint bedGrain bubblePlume diveLamp particles particleSize particleDrift plants rocks fish schoolSpeed schoolSpread swimSpeed',
  Aquarium:'tankLife bed bedDepth bedRelief waterTint transmission tankRefraction tankFade surfaceSeal marbling bubbles bubbleSize bubbleSpeed contactFoam visibility diveFalloff shafts caustics causticScale causticFocus causticSpeed floorTint coral fish schoolSpeed schoolSpread plants rocks',
  Scene:'area width length centerX centerZ land landShadows motes vegetation fallsHeight flow boat heading shipSpeed sailingLimit shipX shipZ draft stability hullInertia hullContact followBoat',
  Physics:'physics gravity density drag bounce bodyDensity impact splashSize splashPigment splashCrown splashCohesion object objectColor drop wakeTrail wakeDuration wakeSpread wakeDrift',
  Currents:'zoneDrift',
  Quality:'quality renderScale reflectionScale frameRate'
}
const essentials=new Set('mode style material waveModel weather hour deep shoal height foam reflection area quality'.split(' '))
const tankHidden=new Set('kelvinWake wakeGlow bubblePlume diveLamp weather hour cycle weatherCycle rainStreaks rainImpact flash gustiness crestSpray wash wakeSplit wakeFoam wakeStrength sprayAmount land boat vegetation motes landShadows'.split(' '))
const openWater=new Set('swellPeriod waveGroups windBuild crestFocus calmCrests ridgeDetail fftVariation orbitalChop windGrain rippleCoupling rippleDispersion rippleFilter distantWaves slopeMask skySoftness glintBreakup glintScatter crestTint crestMix foamCarry foamTransport shipSpeed sailingLimit draft stability hullInertia hullContact shipX shipZ heading followBoat wash crestSpray wakeSplit wakeFoam wakeStrength sprayAmount calmHeight stormSwell mistDrift gustScale crossRipples microDetail facetResponse gustiness streaks crestLight'.split(' '))
const oceanSky=new Set(['cloudHeight','stormLift','stormWindow','stormTint','mistHeight'])
const captions={
  mode:'Lighting',style:'Water style',waveModel:'Wave model',weather:'Weather',cycle:'Day length (s)',weatherCycle:'Auto weather',hour:'Start hour',
  height:'Swell (m)',wind:'Wind direction (°)',scale:'Wave scale',speed:'Time scale',current:'Current (m/s)',swellMix:'Crossing seas',crossSwell:'Wave spread',
  swellBalance:'Long swell',grainScale:'Ripple size',gustiness:'Wind patches',microDetail:'Surface grain',waveSeed:'Wave seed',fftEnergy:'FFT energy',fftSpread:'FFT spread',
  rainImpact:'Rain ripples',flash:'Lightning flashes',lightning:'Flash brightness',cloudType:'Clouds',cloudTower:'Cloud height',clouds:'Cloud cover',
  foamLife:'Foam life (s)',glintExposure:'Glint exposure (ms)',sun:'Manual elevation (°)',sunPeak:'Midday elevation (°)',sunColor:'Key color',bearing:'Light direction (°)',
  deep:'Deep tint',shoal:'Shallow tint',reflection:'Reflections',opacity:'Opacity',roughness:'Roughness',ink:'Illustration',steps:'Water bands',
  gameStyle:'Game stylization',gameTint:'Midwater tint',gameLines:'Water lines',gameScale:'Line scale',gameFinish:'Game lighting',gameCells:'Ripple cells',
  gameFacets:'Facets',gamePixel:'Pixel grid',gameSparkle:'Star glints',gameFoam:'Foam accents',gameDepth:'Depth gradient',
  clarity:'Clarity (m)',shelf:'Depth shelf',shoreDepth:'Near depth (m)',shelfWidth:'Shelf width (m)',shelfOffset:'Shelf start (m)',shelfAngle:'Shelf direction (°)',
  shelfRoughness:'Shore variation',depth:'Optical depth (m)',bedDepth:'Floor depth (m)',bedFollowsDepth:'Depth map drives seabed',surfaceFilter:'Overhead wave filtering',
  simpleBed:'Simple interior',crossing:'Surface connection',underwaterView:'Underwater camera',tankLife:'Aquarium',transmission:'Glass clarity',fish:'Fish',area:'Shape',width:'Width (m)',length:'Length (m)',
  centerX:'Center X',centerZ:'Center Z',shipX:'Boat X',shipZ:'Boat Z',shipSpeed:'Boat speed (m/s)',sailingLimit:'Offshore limit (m)',heading:'Heading (°)',draft:'Draft (m)',stability:'Hull stability',
  wakeStrength:'Wake height',wash:'Hull foam',sprayAmount:'Hull spray',renderScale:'Render resolution',reflectionScale:'Reflection resolution',physics:'Physics',quality:'Quality'
}
function labelFor(key){
  const info=waterTools[key]
  return info?info[0]+(info[1]&&info[1]!=='%'?' ('+info[1].trim()+')':''):
    captions[key]||key[0].toUpperCase()+key.slice(1).replace(/[A-Z]/g,c=>' '+c.toLowerCase())
}
function inContext(cfg,group,key,hasCanvas){
  if(key==='rampAmount')return !!cfg.colorRamp
  const tank=cfg.area==='tank'
  const offshore=!tank&&cfg.scene==='ocean'
  const filmBasin=!offshore&&cfg.style==='fantasy'&&cfg.filmGrade>0
  if(group==='Flow')return !tank&&(key==='flume'||cfg.flume)
  if(key==='bioSpill')return !hasCanvas&&cfg.bioEnabled
  if(key==='lensBloom')return !tank&&(offshore||filmBasin)&&hasCanvas&&['complete','included'].includes(cfg.mode)
  if(oceanSky.has(key))return offshore&&cfg.mode!=='inherit'&&cfg.mode!=='plain'&&(cfg.mode!=='current'||cfg.studioLight)
  if(tank&&(['Weather','Underwater','Shore','Currents'].includes(group)||tankHidden.has(key)))return false
  if(!tank&&group==='Aquarium')return false
  if(tank&&key==='causticFocus'&&cfg.style!=='natural'&&!filmBasin)return false
  if(filmBasin&&['glintBreakup','glintScatter','crestTint','crestMix'].includes(key))return true
  if(!offshore&&openWater.has(key))return (cfg.style==='natural'||filmBasin)&&['microDetail','windGrain','crestLight'].includes(key)
  if(offshore&&(key==='glow'||key==='emission'))return false
  if(offshore&&key==='peakShape')return true
  if(['windAlignment','windPeak','peakShape','fftEnergy','fftSpread','fftVariation','orbitalChop'].includes(key))return activeWaveModel({...cfg,fftEnergy:1})==='fft'
  if(['rain','storm','clouds','haze'].includes(key))return !cfg.weatherCycle&&cfg.weather==='manual'
  if(key==='hullContact'&&cfg.physics==='off')return false
  if(key==='hullInertia'&&(cfg.physics==='off'||activeWaveModel({...cfg,fftEnergy:1})!=='fft'))return false
  // The Three.js adapter can drive an external hull without the Studio boat.
  if(!hasCanvas&&['draft','stability','hullInertia','hullContact'].includes(key))return offshore
  if(key==='sailingLimit'&&!cfg.land)return false
  if(['shipSpeed','sailingLimit','draft','heading','shipX','shipZ','stability','hullInertia','hullContact','followBoat'].includes(key))return cfg.boat&&cfg.area==='infinite'&&['current','complete'].includes(cfg.mode)
  if(key==='boat'||key==='land')return ['complete','current'].includes(cfg.mode)
  if(key==='fallsHeight'||key==='flow')return cfg.scene==='falls'
  if(key==='vegetation'&&offshore)return cfg.mode==='complete'&&cfg.land
  if(['vegetation','motes','landShadows'].includes(key))return ['oasis','swamp','falls'].includes(cfg.scene)
  if(group==='Underwater'&&key!=='underwater'){
    if(!cfg.underwater)return false
    if(cfg.simpleBed&&!['simpleBed','crossing','underwaterView','waterTint','floorTint','bedDepth','overheadGain','diveFalloff','visibility','swimSpeed'].includes(key))return false
  }
  if(key==='underwaterView')return !hasCanvas&&cfg.crossing==='separate'
  if(key==='bounce')return cfg.physics==='cartoon'
  if(key==='sun')return cfg.hour<0
  if(key==='basinRelief')return cfg.scene!=='ocean'&&cfg.mode==='complete'&&cfg.land&&cfg.area==='infinite'&&!cfg.depthPaint&&!cfg.shelf
  if(key==='bankCover')return !offshore&&!tank
  if(key==='shelf'&&cfg.depthPaint)return false
  if(['shoreDepth','shelfWidth','shelfOffset','shelfAngle','shelfRoughness'].includes(key))return cfg.shelf&&!cfg.depthPaint
  if(['renderScale','frameRate','followBoat','swimSpeed'].includes(key))return hasCanvas
  if(key==='zoneDrift')return cfg.flume||hasFlow(cfg)
  return true
}

export function mountControls(sea,parent=document.body){
  const root=document.createElement('div')
  const layer=root.attachShadow({mode:'open'})
  const make=(tag,parent,text='')=>{
    const e=document.createElement(tag)
    e.textContent=text
    parent.append(e)
    return e
  }
  const css=make('style',layer)
  css.textContent=`
    :host{display:block;position:fixed;right:12px;bottom:12px;z-index:99;color-scheme:dark;color:#f5fbff;font:14px system-ui}
    *{box-sizing:border-box}
    details{background:#071e2bf5;border:1px solid #ffffff40;border-radius:17px;padding:15px;max-height:80dvh;width:min(334px,100vw - 24px);overflow:auto;scrollbar-width:thin;scrollbar-color:#438d94 transparent;overscroll-behavior:contain}
    summary{font-size:15px;font-weight:650;cursor:pointer}
    label,.numeric,.tools{display:grid;grid-template-columns:minmax(0,1fr) 50%;align-items:center;margin-top:10px;gap:4px 9px}
    select,input,button{width:100%;min-width:0;min-height:32px;margin:0;accent-color:#64e8cd;font:inherit}
    button,select,input[type=color],input[type=search],input[type=number]{border:1px solid #8acbd647;background:#153648;color:#f6ffff;border-radius:8px;padding:6px 8px;cursor:pointer}
    input[type=number]{justify-self:end;width:95px;font-variant-numeric:tabular-nums;cursor:text;text-align:right}
    input[type=number],input[type=search]{background:#061a27;cursor:text}
    .numeric input[type=range]{grid-column:1/3;cursor:ew-resize;touch-action:pan-y}
    button{min-height:36px;font-weight:600;font-size:13px}
    button:hover,select:hover{background:#225465}
    button.primary{margin-top:12px;background:#b5ffed;color:#072e30}
    button.primary:hover{background:#e1fff9}
    input[type=checkbox]{width:22px;justify-self:end}
    :disabled{opacity:.62;cursor:default}
    :focus-visible{outline:2px solid #8cffe7;outline-offset:1px}
    [hidden]{display:none!important}
    .keyed{color:#94edd8}
    .keyed::before{content:'◆';font-size:10px;color:#c2b3ff;position:absolute;transform:translate(-11px,0)}
    .tools{grid-template-columns:1fr 1fr}
    .keys{padding-bottom:10px;border-bottom:1px solid #ffffff26}
    .keys input[type=range]{margin-top:4px}
    .keys label{margin-top:6px}
    .keys button{margin-top:6px}
    .bar{position:sticky;top:-16px;z-index:1;background:#0a2333;padding-block:8px}
    small{display:block;margin:10px 0;color:#b5d4dd;line-height:1.5}
    output{display:block;margin-top:10px;color:#8beedb;font-variant-numeric:tabular-nums}
    .failed{color:#ffbeb2}
    @media(pointer:coarse){input,button,select{min-height:40px;font-size:16px}}
  `
  const panel=make('details',layer)
  make('summary',panel,'Undavell · Live controls')
  const button=(parent,label,fn)=>{
    const b=make('button',parent,label)
    b.type='button'
    b.onclick=fn
    return b
  }
  const menu=(parent,label,items)=>{
    const e=make('select',parent)
    e.setAttribute('aria-label',label)
    for(const [value,caption] of Object.entries(items))make('option',e,caption).value=value
    return e
  }
  const input=(parent,label,type)=>{
    const e=make('input',parent)
    e.type=type
    e.setAttribute('aria-label',label)
    return e
  }
  let poll,weatherField,restore,returnClock,disposed=false,selectedZone=0
  const canvas=typeof sea.look==='function'
  const preview=button(panel,'Preview day and weather',togglePreview)
  preview.className='primary'
  const status=make('output',panel)
  status.setAttribute('aria-live','off')
  const animation=make('div',panel)
  animation.className='keys'
  const playRow=make('div',animation)
  playRow.className='tools'
  const run=button(playRow,'Play',()=>{
    const resume=!sea.timelinePlaying||sea.playing===false
    sea.playTimeline(resume)
    if(resume)sea.play?.()
    showConditions()
  })
  const master=button(playRow,'Disable clip',()=>{
    const t=sea.settings.timeline
    sea.set({timeline:{...t,enabled:!t.enabled}})
    refresh()
  })
  const scrub=input(animation,'Timeline time in seconds','range')
  scrub.min=0
  scrub.step=.001
  scrub.oninput=()=>{
    sea.seekTimeline(scrub.valueAsNumber)
    showConditions()
  }
  const trackPanel=make('label',animation,'Animation key')
  const track=menu(trackPanel,'Choose track',{})
  const mute=button(animation,'Mute track',()=>{
    const t=sea.settings.timeline
    sea.set({timeline:{...t,tracks:t.tracks.map(p=>p.key===track.value?{...p,muted:!p.muted}:p)}})
    refresh()
  })
  track.onchange=()=>{
    const t=sea.settings.timeline.tracks.find(t=>t.key===track.value)
    mute.textContent=t?.muted?'Unmute track':'Mute track'
  }
  function drawTimeline(cfg){
    const t=cfg.timeline
    animation.hidden=!t?.tracks.length||!!restore
    if(animation.hidden)return
    const key=track.value
    track.replaceChildren()
    for(const item of t.tracks)make('option',track,(item.muted?'○ ':'')+labelFor(item.key)).value=item.key
    track.value=t.tracks.find(item=>item.key===key)?.key||t.tracks[0].key
    track.onchange()
    master.textContent=t.enabled?'Disable clip':'Enable clip'
    run.disabled=scrub.disabled=!t.enabled
    scrub.max=t.duration
    scrub.value=sea.timelineTime
    run.textContent=sea.timelinePlaying&&sea.playing!==false?'Pause':'Play'
  }
  const motionRow=make('label',panel,'Keep waves and course')
  const keepMotion=input(motionRow,'Keep waves and course','checkbox')
  const bar=make('div',panel)
  bar.className='tools bar'
  const section=menu(bar,'Control group',{Basics:'Essentials',...Object.fromEntries(Object.keys(groups).map(k=>[k,k])),All:'All controls'})
  section.value='Basics'
  // Put search next to the group selector and search every available group.
  const find=input(bar,'Find a water control','search')
  find.placeholder='Find a control'
  const fields=make('section',panel)
  const none=make('small',panel,'No matching water controls.')
  const rows=[],keyed=[]
  function field(label,key,group,numeric=false){
    const row=make(numeric?'div':'label',fields,label)
    if(numeric)row.className='numeric'
    rows.push([row,(label+' '+key+' '+group).toLowerCase(),group,key])
    return row
  }
  function filter(){
    const phrase=find.value.trim().toLowerCase()
    const words=phrase.split(/\s+/)
    let n=0
    for(const [row,text,group,key] of rows){
      row.hidden=phrase?!words.every(w=>text.includes(w)):
        section.value==='Basics'?!essentials.has(key):section.value!=='All'&&section.value!==group
      if(!row.hidden)n++
    }
    none.hidden=!!n
  }
  find.oninput=filter
  section.onchange=()=>{find.value='';filter()}
  const message=make('output',panel)
  message.setAttribute('role','status')
  message.hidden=true
  function report(text,failed=false){
    message.hidden=false
    message.className=failed?'failed':''
    message.value=text
    message.textContent=text
  }
  function showConditions(){
    if(!panel.open||document.hidden||disposed)return
    const active=sea.conditions
    const {hour,weather}=active
    const time=Math.round(hour*60)%1440
    const when=hour<0?'Manual':[Math.floor(time/60),time%60].map(i=>String(i).padStart(2,'0')).join(':')
    let text=sea.settings.area==='tank'?'Glass tank':when+' · '+weather+(sea.settings.mode==='inherit'?' · Host lighting':'')
    if(!animation.hidden&&sea.settings.timeline?.enabled){
      const t=sea.timelineTime
      if(layer.activeElement!==scrub)scrub.value=t
      run.textContent=sea.timelinePlaying&&sea.playing!==false?'Pause':'Play'
      text+=' · '+t.toFixed(2)+' s'
    }
    if(status.value!==text)status.value=text
    for(const [k,e,number] of keyed){
      e.value=active[k]
      if(number)number.value=+active[k].toFixed(4)
    }
    if(weatherField&&sea.settings.weatherCycle&&layer.activeElement!==weatherField)weatherField.value=weather
  }
  panel.ontoggle=()=>{
    clearInterval(poll)
    if(panel.open){showConditions();poll=setInterval(showConditions,240)}
  }
  const lights={complete:'Complete scene',included:'Water + atmosphere',current:'Current scene',inherit:'Your scene'}
  const engines={auto:'Automatic',standard:'Standard',fft:'FFT'}
  function editNumber(row,label,value,limits,apply,disabled=false,exactOnly=false){
    const [min,max,step]=limits
    const slider=exactOnly?null:input(row,label,'range')
    const exact=input(row,label+' value','number')
    exact.inputMode='decimal'
    exact.min=min;exact.max=max;exact.step=step
    exact.disabled=disabled
    exact.value=value
    exact.onfocus=()=>exact.select()
    let previous=value
    function change(v){
      if(disabled)return
      if(!Number.isFinite(v)||v<min||v>max||step===1&&!Number.isInteger(v)){
        report(label+' must be '+(step===1?'a whole number ':'')+'between '+min+' and '+max+'.',true)
        exact.value=previous
        return
      }
      try{
        apply(v)
        previous=v
        if(message.className==='failed')message.hidden=true
      }catch(e){report(e.message,true)}
      exact.value=previous
      if(slider)slider.value=previous
    }
    exact.onchange=()=>change(exact.valueAsNumber)
    exact.onkeydown=e=>{
      if(e.key==='Escape'){exact.value=previous;exact.blur()}
      if(e.key==='Enter')exact.blur()
    }
    if(slider){
      slider.min=min;slider.max=max;slider.step=step;slider.value=value
      slider.disabled=disabled
      slider.oninput=()=>change(slider.valueAsNumber)
      row.append(slider)
    }
    return [slider,exact]
  }
  function zoneFields(cfg){
    if(!cfg.zones.length||cfg.area==='tank')return
    const group='Currents'
    selectedZone=Math.max(0,Math.min(selectedZone,cfg.zones.length-1))
    const pick=menu(field('Zone','zones',group),'Current zone',
      Object.fromEntries(cfg.zones.map((z,i)=>[i,(i+1)+' · '+z.name])))
    pick.value=String(selectedZone)
    pick.onchange=()=>{selectedZone=Number(pick.value);refresh()}
    const zone=cfg.zones[selectedZone]
    for(const [key,label] of Object.entries({enabled:'Visible',speed:'Speed (m/s)',opacity:'Strength',roughness:'Roughness',
      foam:'Foam',tint:'Tint',tintStrength:'Tint strength',radius:'Radius (m)',radius1:'End radius (m)',speed1:'End speed (m/s)',bend0:'Start slope',bend1:'End slope',feather:'Feather',x0:'Start X',z0:'Start Z',x1:'End X',z1:'End Z'})){
      const title='Zone '+label
      const limits=zoneLimits[key]||curveLimits[key]
      const row=field(label,'zone '+key,group,!!limits)
      function patch(value){
        const zones=sea.settings.zones.slice()
        zones[selectedZone]={...zones[selectedZone],[key]:value}
        sea.set({zones})
      }
      if(limits){
        const coordinates=/^[xz][01]$/.test(key)
        editNumber(row,title,zone[key]??(key==='radius1'?zone.radius:key==='speed1'?zone.speed:0),[...limits,.01],patch,false,coordinates||key.startsWith('radius'))
      }else{
        const check=key==='enabled'
        const c=input(row,title,check?'checkbox':'color')
        if(check)c.checked=zone.enabled
        else c.value=zone.tint
        c.oninput=()=>patch(check?c.checked:c.value)
      }
    }
  }
  function rampFields(cfg){
    const group='Material'
    const choice=menu(field('Color ramp','colorRamp',group),'Color ramp',{
      off:'Off',custom:'Custom',lagoon:'Lagoon',estuary:'Estuary',strait:'Swell',ink:'Ink bands',prism:'Prism'
    })
    const ramp=cfg.colorRamp
    const current=()=>ramp?Object.keys(waterRamps).find(k=>JSON.stringify(waterRamps[k])===JSON.stringify(sea.settings.colorRamp))||'custom':'off'
    choice.value=current()
    choice.onchange=()=>{
      if(choice.value==='custom'){choice.value=current();return}
      const next=waterRamps[choice.value]||null
      sea.set({colorRamp:next,...(next&&!ramp&&!sea.settings.rampAmount?{rampAmount:1}:{})})
      refresh()
    }
    if(!ramp)return
    function patch(change){
      sea.set({colorRamp:{...sea.settings.colorRamp,...change}})
      choice.value=current()
    }
    for(const [key,values] of Object.entries({
      axis:{depth:'Depth',height:'Wave height',slope:'Slope',angle:'View angle'},
      mode:{linear:'Linear',smooth:'Smooth',bands:'Bands'}
    })){
      const label=key==='axis'?'Ramp source':'Ramp transitions'
      const pick=menu(field(label,'colorRamp '+key,group),label,values)
      pick.value=ramp[key]
      pick.onchange=()=>{
        if(key!=='axis')return patch({mode:pick.value})
        const [min,max]=rampRange(sea.settings,pick.value)
        patch({axis:pick.value,min,max})
        refresh()
      }
    }
    for(const key of ['min','max']){
      const label=key==='min'?'Ramp start':'Ramp end'
      editNumber(field(label,'colorRamp '+key,group,true),label,ramp[key],[-1000,1000,.001],value=>patch({[key]:value}),false,true)
    }
    ramp.stops.forEach((stop,i)=>{
      const label='Ramp color '+(i+1)
      const c=input(field(label,'colorRamp stop',group),label,'color')
      c.value=stop.color
      const change=update=>patch({stops:sea.settings.colorRamp.stops.map((item,j)=>i===j?{...item,...update}:item)})
      c.oninput=()=>change({color:c.value})
      if(!i||i===ramp.stops.length-1)return
      const name='Ramp stop '+(i+1)
      editNumber(field(name,'colorRamp stop',group,true),name,stop.at,[0,1,.001],at=>change({at}))
    })
  }
  const repaint=['bioEnabled','flume','quality','area','mode','style','weather','weatherCycle','boat','physics','crossing','underwater','simpleBed','shelf','waveModel','tankLife']
  function refresh(){
    if(disposed)return
    fields.replaceChildren()
    rows.length=keyed.length=0
    weatherField=null
    const cfg=sea.settings
    const tank=cfg.area==='tank'
    preview.hidden=tank&&!restore
    motionRow.hidden=tank||cfg.scene!=='ocean'
    drawTimeline(cfg)
    const optical=menu(field('Optical recipe','material','Water'),'Optical recipe',
      {'':'Custom',clear:'Original',blue:'Blue water',jade:'Jade',slate:'Storm slate',amber:'Amber',pearl:'Pearlescent'})
    optical.options[0].disabled=true
    function syncMaterial(){
      optical.value=Object.keys(waterMaterials).find(id=>Object.entries(waterMaterials[id]).every(([k,v])=>v===sea.settings[k]))||''
    }
    syncMaterial()
    optical.onchange=()=>{if(optical.value){sea.set(waterMaterials[optical.value]);refresh()}}
    const activeKeys=new Set(cfg.timeline?.enabled?cfg.timeline.tracks.filter(t=>!t.muted).map(t=>t.key):[])
    for(const [group,list] of Object.entries(groups))for(const key of list.split(' ')){
      if(key==='material'||!inContext(cfg,group,key,canvas))continue
      const label=labelFor(key)
      const limits=ranges[key]
      const row=field(label,key,group,!!limits)
      const animated=activeKeys.has(key)
      const locked=animated||!!restore&&['mode','area','weather','hour','weatherCycle','cycle','land','boat','style'].includes(key)
      if(animated){
        row.className=(limits?'numeric ':'')+'keyed'
        row.title='Timeline controls this value. Mute its track to edit.'
      }else if(waterTools[key])row.title=waterTools[key][2]
      function update(value){
        if(locked)return
        const current=sea.settings
        let patch={[key]:value}
        if(key==='mode')patch.studioLight=true
        if(key==='style')patch=stylePatch(current,value,{keepMotion:keepMotion.checked})
        if(key==='weather')patch.weatherCycle=false
        if(key==='area'&&value==='tank')Object.assign(patch,{shelf:false,depthPaint:null})
        if(key==='weather'||key==='cycle'||key==='weatherCycle')patch=manualChannels(current,patch)
        sea.set(patch)
        if(key in waterMaterials.clear)syncMaterial()
        if(repaint.includes(key)||patch.timeline||key==='hour'&&(value<0)!==(current.hour<0))refresh()
      }
      if(limits){
        const [range,exact]=editNumber(row,label,cfg[key],limits,update,locked)
        if(animated)keyed.push([key,range,exact])
      }else{
        const check=typeof cfg[key]==='boolean'
        const options=key==='mode'?Object.keys(lights):choices[key]
        const c=options?menu(row,label,Object.fromEntries(options.map(v=>[v,
          key==='waveModel'?engines[v]:lights[v]||waterTypes[v]?.[1]||v]))):input(row,label,check?'checkbox':'color')
        if(check)c.checked=cfg[key]
        else c.value=key==='mode'&&!Object.hasOwn(lights,cfg.mode)?'current':cfg[key]
        c.disabled=locked
        if(animated)keyed.push([key,c,null])
        if(key==='weather')weatherField=c
        c.oninput=()=>update(check?c.checked:c.value)
      }
      if(key==='weatherCycle'&&cfg.weatherCycle){
        for(const [n,v] of cfg.weatherTrack.entries()){
          const label=String(n*3).padStart(2,'0')+':00 weather'
          const slot=menu(field(label,'weatherTrack schedule',group),label,
            Object.fromEntries(choices.weather.filter(v=>v!=='manual').map(v=>[v,v])))
          slot.value=v
          slot.disabled=!!restore
          slot.onchange=()=>{
            const weatherTrack=[...sea.settings.weatherTrack]
            weatherTrack[n]=slot.value
            sea.set({weatherTrack})
          }
        }
      }
    }
    rampFields(cfg)
    zoneFields(cfg)
    const available=new Set(rows.map(r=>r[2]))
    for(const opt of Array.from(section.options))opt.hidden=opt.value!=='Basics'&&opt.value!=='All'&&!available.has(opt.value)
    if(section.value!=='All'&&!available.has(section.value))section.value='Basics'
    filter()
    showConditions()
  }
  function stopPreview(){
    if(!restore)return
    const previous=restore
    restore=null
    sea.set(previous)
    returnClock?.()
    returnClock=null
    preview.textContent='Preview day and weather'
    save.disabled=loadFile.disabled=false
  }
  function togglePreview(){
    if(restore)stopPreview()
    else{
      const cfg=sea.settings
      const {mode,studioLight,hour,cycle,weatherCycle,weather,boat,land}=cfg
      const host=mode==='inherit'||mode==='plain'
      const patch=manualChannels(cfg,{mode:mode==='complete'||mode==='included'?mode:'current',studioLight:true,
        ...(host?{boat:false,land:false}:{}),hour:6,cycle:cycle||60,weatherCycle:true})
      returnClock=parkSkyClock(sea)
      restore={mode,studioLight,hour,cycle,weatherCycle,weather,...(host?{boat,land}:{}),
        ...(patch.timeline?{timeline:cfg.timeline}:{})}
      sea.set(patch)
      preview.textContent='End preview · Restore lighting'
      save.disabled=loadFile.disabled=true
    }
    refresh()
  }
  const scope=menu(make('label',panel,'Import'),'Import scope',{
    water:'Look + motion',finish:'Look only',motion:'Motion only',map:'Depth map',zones:'Currents',regions:'Regions',flow:'Bounded water',timeline:'Animation',scene:'Full setup'
  })
  scope.value='water'
  const hint=make('small',panel)
  scope.onchange=()=>{
    hint.textContent=({
      water:'Keep your scene, lighting, depth, animation and physics.',
      finish:'Change the style and optics. Keep the waves and the existing animation.',
      motion:'Copy wave, foam and wake settings. Keep colors, local currents and physics.',
      map:'Replace the current map in world coordinates. Check your terrain bounds.',
      zones:'Replace local currents and drift with those in the file.',
      regions:'Replace all region layers, including habitat and painted barriers. Keep the rest of this setup.',
      flow:'Replace bounds, depth, regions, currents and basin settings. Keep the existing look and sky.',
      timeline:'Replace animation tracks and restart the clip at zero.',
      scene:'Replace all water settings, including the environment, terrain map and boat.'
    })[scope.value]
  }
  scope.onchange()
  function load(source,part='water'){
    if(disposed)throw Error('Live controls disposed')
    const patch=waterPatch(source,part)
    stopPreview()
    sea.set(patch)
    if(part==='timeline'){
      sea.seekTimeline(0)
      sea.playTimeline(true)
    }
    refresh()
    report('Applied '+part+'. Keyed values follow their tracks.')
  }
  const file=input(panel,'Open water or Studio project','file')
  file.accept='.json,application/json'
  file.hidden=true
  file.onchange=async()=>{
    const item=file.files[0],part=scope.value
    file.value=''
    if(!item)return
    try{
      if(item.size>8*1024*1024)throw RangeError('Choose an Undavell file under 8 MB.')
      const contents=await item.text()
      if(!disposed)load(contents,part)
    }catch(e){report(e.message,true)}
  }
  const tools=make('div',panel)
  tools.className='tools'
  const loadFile=button(tools,'Open file',()=>file.click())
  const save=button(tools,'Save water JSON',()=>{
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([JSON.stringify(sea.settings)],{type:'application/json'}))
    link.download='undavell.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1500)
  })
  refresh()
  parent.append(root)
  return {refresh,load,dispose(){
    if(disposed)return
    disposed=true
    panel.ontoggle=null
    clearInterval(poll)
    stopPreview()
    root.remove()
  }}
}

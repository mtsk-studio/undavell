import {previewPlan,previewRequest,previewHash,compactPreview} from './preview-spec.js'
import {effectEditor,effectNames} from './effects.js'
import {blenderScene} from './blender.js'
import {studioAudio} from '/studio/audio.js'
import {installMercury} from '/studio/mercury.js'
import {sectionInspector} from '/studio/section-inspector.js'
import {rampEditor} from '/studio/ramp-editor.js'
import {studioLayout,customizeTabs,essentialGroups} from '/studio/layout.js'
import {channelEditor} from '/studio/channel-dialog.js'
import {mapExporter} from './map-dialog.js'
import {leanModule} from '/src/lean.js'
import {library,sceneView,clockPriority} from '/studio/library.js'
import {standalone} from '/src/page.js'
import {depthBrush,depthTemplate} from '/studio/brush.js'
import {paintViewport} from '/studio/viewport.js'
import {zoneEditor,zoneFrame,zoneTemplate} from '/studio/zones.js'
import {projectEditor} from '/studio/projects.js'
import {starterProjects,starterProject,estuaryStudy} from '/studio/studies.js'
import {sequenceEditor} from '/studio/sequence.js'
import {motionStudy} from '/studio/keys.js'
import {pinboard} from '/studio/inspector.js'
import {authoring} from '/studio/editor.js'
import {shapeBanks,oceanGLB,water,waterTools,waterRamps,presets,ranges,choices,activeWaveModel,defaultView} from './undavell.js'
const $=id=>document.getElementById(id)
const ocean=$('ocean')
const keys=Object.keys(presets)
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>'
const on=(id,fn)=>$(id).addEventListener('click',fn)
const make=(tag,parent,text='')=>{
  const node=document.createElement(tag)
  node.textContent=text
  parent.append(node)
  return node
}
const tankOptics=['transmission','tankRefraction','tankFade','surfaceSeal','marbling','bubbles','bubbleSize','bubbleSpeed','contactFoam']
const groups={
  Surface:['style','mode','area','deep','shoal','clarity','depth','reflection','glitter','shimmer','opacity','quality'],
  Material:['rampAmount','absorbRed','absorbGreen','absorbBlue','scatterTint','scatterPower','ior','fresnelPower','mirrorTint','mirrorWarp','glintTint','glintLimit','breakBias','foamScale','foamEdge','foamCover','shadowTint','lightTint','iridescence','filmWidth'],
  Effects:[],Layers:[],Flow:[],Paint:[],Mix:[],Zones:[],Pins:[],Timeline:[],Project:[],
  Finish:['gameFinish','filmGrade','exposure','waterContrast','waterChroma','ink','steps','inkWeight','brushScale','brushFlow','paintBreaks','skyBands','cloudInk','foamTint'],
  Shore:['shelf','shoreDepth','shelfWidth','shelfOffset','shelfAngle','shelfRoughness','shoreTransparency','shoreFoam','shoreFade','shoreDamping','shoreRange','depth','clarity','caustics'],
  Boat:['boat','heading','shipX','shipZ','wash','shipSpeed','followBoat','sailingLimit','draft','stability','hullInertia','hullContact','wakeStrength','wakeFoam','wakeSplit','kelvinWake','wakeGlow','sprayAmount'],
  Motion:['height','scale','chop','ripples','wind','speed','foam','current','impact','splashSize','splashPigment','splashCrown','splashCohesion'],
  Sky:['intensity','skylight','sunColor','bearing','sun','sunPeak','sunSize','halo','skyTop','stars','cycle'],
  Weather:['weather','windResponse','weatherEase','storm','rain','rainStreaks','rainSize','rainImpact','flash','lightning','haze','cloudType','clouds','cloudScale','cloudSpeed','cloudShadow'],
  Physics:['physics','object','objectColor','drop','density','bodyDensity','gravity','drag','bounce'],
  Dive:['underwater','crossing','bedRelief','bed','bedDepth','fish','plants','rocks','waterTint','visibility','shafts','caustics','particles','swimSpeed']
}
const labels={
  ...effectNames,bandGain:'Band strength',
  ...Object.fromEntries(Object.entries(waterTools).map(([k,v])=>[k,v[0]])),
  renderScale:'Render resolution',reflectionScale:'Mirror resolution',frameRate:'Frame rate',
  waveModel:'Wave model',gameCells:'Ripple cells',gameFacets:'Facets',gamePixel:'Pixel grid',gameSparkle:'Star glints',gameFoam:'Foam accents',gameDepth:'Depth gradient',
  rainStreaks:'Rain streaks',rainImpact:'Rain ripples',lightning:'Flash brightness',skylight:'Sky brightness',
  fftEnergy:'FFT energy',fftSpread:'FFT spread',sunPeak:'Midday elevation',gameStyle:'Game stylization',gameTint:'Midwater tint',gameLines:'Water lines',gameScale:'Line scale',gameFinish:'Game lighting',
  ink:'Illustration',steps:'Water bands',inkWeight:'Contour weight',brushScale:'Stroke size',brushFlow:'Stroke speed',paintBreaks:'Broken strokes',skyBands:'Sky bands',cloudInk:'Cloud edges',
  waterContrast:'Water contrast',waterChroma:'Water saturation',roughness:'Reflection roughness',filmGrade:'Film grade',nightLift:'Night visibility',foamTint:'Foam color',
  bedFollowsDepth:'Depth map drives seabed',shelf:'Depth shelf',shoreDepth:'Near depth',shelfWidth:'Shelf width',shelfOffset:'Shelf start',shelfAngle:'Deeper direction',shelfRoughness:'Shore variation',shoreTransparency:'Shallow transparency',shoreFoam:'Shore foam',
  crossing:'Surface connection',bedRelief:'Bed relief',fallsHeight:'Drop height',flow:'Flow rate',motes:'Airborne lights',landShadows:'Terrain shadows',mist:'Mist density',vegetation:'Foliage',shimmer:'Sparkle',studioLight:'Studio lighting',
  deep:'Deep water',shoal:'Shallows',depth:'Optical depth',opacity:'Opacity',clarity:'Clarity',reflection:'Reflections',mode:'Environment',area:'Water shape',tankLife:'Aquarium',coral:'Coral',tankView:'Tank camera',waterline:'Waterline from top',transmission:'See through sides',bubbles:'Air bubbles',width:'Width',length:'Length',centerX:'Center X',centerZ:'Center Z',
  glitter:'Sun glitter',wind:'Wind direction',ripples:'Fine ripples',height:'Swell amplitude',speed:'Speed',
  foam:'Whitecaps',chop:'Choppiness',sun:'Sun elevation',bearing:'Sun direction',clouds:'Cloud cover',
  swellMix:'Crossing seas',facetResponse:'Facet lighting',swellBalance:'Long swell',glintExposure:'Glint exposure',mistDrift:'Mist drift',waveSeed:'Wave seed',gustiness:'Wind patches',shortWaves:'Short waves',crossSwell:'Wave spread',grainScale:'Ripple size',rippleSpeed:'Ripple speed',sprayAmount:'Hull spray',crestSpray:'Crest spray',wakeSplit:'Wake split',wakeFoam:'Wake foam',wakeStrength:'Wake height',
  microDetail:'Surface grain',stormSwell:'Storm swell',draft:'Draft',stability:'Hull stability',shipSpeed:'Boat speed',sailingLimit:'Offshore limit',followBoat:'Follow trawler',bloom:'Bloom',foamLife:'Foam lifetime',crestLight:'Crest translucency',streaks:'Wind streaks',
  haze:'Haze',land:'Coastline',boat:'Boat',exposure:'Exposure',sunSpread:'Sun path width',glintSize:'Glint size',cloudDepth:'Cloud depth',cloudTower:'Cumulus height',shipX:'Boat offset',shipZ:'Boat distance',heading:'Boat heading',wash:'Hull foam',style:'Water style',quality:'Quality',physics:'Physics',
  object:'Drop object',objectColor:'Object color',density:'Liquid density',bodyDensity:'Body density',
  gravity:'Gravity',drag:'Water drag',drop:'Drop height',bounce:'Cartoon bounce',current:'Current',scale:'Wave scale',impact:'Splash strength',
  sunColor:'Light color',halo:'Halo',sunSize:'Disc size',intensity:'Intensity',cycle:'Day length',skyTop:'Sky color',stars:'Stars',
  cloudType:'Cloud type',cloudShadow:'Cloud shadows',cloudScale:'Cloud scale',cloudSpeed:'Cloud speed',
  weather:'Weather',storm:'Storm strength',rain:'Rain',flash:'Lightning flashes',emission:'Light emission',glow:'Glow color',
  underwater:'Enable diving',bed:'Seabed',bedDepth:'Floor depth',waterTint:'Underwater tint',fish:'Fish count',plants:'Plants',
  rocks:'Rocks',particles:'Particles',shafts:'Light shafts',surfaceFilter:'Overhead wave filtering',caustics:'Caustics',visibility:'Visibility',swimSpeed:'Swim speed'
}
const choiceName={native:'Display rate',30:'30 FPS',60:'60 FPS',natural:'Real-world',game:'Game',anime:'Anime',fantasy:'Cinematic',fft:'FFT',standard:'Standard',auto:'Automatic',physical:'Physical',complete:'Complete scene',included:'Water + atmosphere',current:'Water only · Current scene',inherit:'Water only · Your scene',plain:'No lighting',tank:'Tank with sides',orbit:'Orbit',section:'Front cutaway','reflection-only':'Reflections only',front:'Storm front'}
const modeText={
  complete:'The water, atmosphere and your selected scenery. Turn the boat and coast on or off under Surface.',
  included:'Sky, sunlight, clouds and weather stay together. The demonstration coastline and boat are removed.',
  'reflection-only':'Transparent background. The generated sky, clouds and sun remain in the reflections.',
  current:'Keeps the Studio lighting and reflections inside the water. Your project’s lighting will not change them.',
  inherit:'Three.js uses your scene, reflections and lighting. The canvas preview uses a neutral fallback until you supply a sky and light.',
  plain:'Just the liquid on a transparent background. No sky, weather, sun or scene reflections. The backdrop here is for preview only.'
}
const pretty=v=>choiceName[v]||v[0].toUpperCase()+v.slice(1)
function dropdown(el,key,value,cfg){
  for(const option of key==='mode'?['complete','included','current','inherit']:choices[key]){
    const label=key==='waveModel'&&option==='auto'?'Auto · '+pretty(activeWaveModel({...cfg,waveModel:'auto'})):pretty(option)
    make('option',el,label).value=option
  }
  el.value=key==='mode'&&['reflection-only','plain'].includes(value)?'current':value
}
function describe(k,v){
  if((k.startsWith('bio')||k.startsWith('flume'))&&typeof v==='number')return String(+v.toFixed(3))
  if(k==='swellPeriod'&&!v)return 'Auto'
  if(k==='sailingLimit')return v?v+' m':'Off'
  if(waterTools[k]&&waterTools[k][1]!=='%')return v+(waterTools[k][1]||'')
  if(k==='renderScale'||k==='reflectionScale')return Math.round(v*100)+'%'

  if(['wind','sun','sunPeak','bearing','heading','shelfAngle'].includes(k))return v+'°'
  if(['shoreDepth','shelfOffset','shelfWidth','draft','shipX','shipZ','clarity','depth','height','bedDepth','visibility','drop','fallsHeight','width','length','centerX','centerZ'].includes(k))return v+' m'
  if(k==='glintExposure')return v+' ms'
  if(['gameScale','gameDepth','brushScale','brushFlow','roughness','swellBalance','mistDrift','speed','scale','grainScale','rippleSpeed','crossSwell','cloudScale','cloudSpeed','sunSize','drag'].includes(k))return v.toFixed(2)+'×'
  if(['density','bodyDensity'].includes(k))return v+' kg/m³'
  if(['shipSpeed','current','swimSpeed'].includes(k))return v+' m/s'
  if(k==='gravity')return v+' m/s²'
  if(k==='cycle'||k==='foamLife')return v?v+' s':'Off'
  if(k==='skyBands'||k==='steps'||k==='fish'||k==='waveSeed')return String(v)
  return Math.round(v*100)+'%'
}
function tabs(container,names,callback){
  const buttons=names.map((name,i)=>{
    const b=make('button',container,name)
    b.onclick=()=>{
      buttons.forEach((el,j)=>el.setAttribute('aria-pressed',String(i===j)))
      callback(name)
    }
    return b
  })
  buttons[0].click()
}
function save(href,name){
  const a=document.createElement('a')
  a.href=href
  a.download=name
  a.click()
}
async function studio(){
  const viewBank=new Map()
  studioLayout($)
  const options=new URLSearchParams(location.search)
  const quality=options.get('quality'),camera=options.get('camera')
  const sea=water(ocean,choices.quality.includes(quality)?{quality}:{}).controls()
  let section='Essentials',index=0
  let picker,baseline,editor,brush,zones,pins,sequence,projects,painted=null,exporting=false
  const wheel=new Map()
  const cameras=[...document.querySelectorAll('[data-helm]')]
  let tracking=null
  const shotButton=$('tracking')
  let previewTimer
  on('environment',()=>{
    const enabled=!sea.environmentEnabled
    sea.setEnvironmentEnabled(enabled)
    const button=$('environment')
    button.setAttribute('aria-checked',String(enabled))
    button.querySelector('span').textContent=enabled?'On':'Off'
    document.body.classList.toggle('neutral',!enabled)
    const preview=$('environmentPreview')
    clearTimeout(previewTimer)
    preview.classList.toggle('help',!enabled)
    if(!enabled)previewTimer=setTimeout(()=>preview.classList.remove('help'),5500)
    refresh()
  })
  function stopShot(restore=false){
    if(!tracking)return
    sea.trackBoat(false)
    if(restore)sea.look(tracking.previous)
    tracking=null
    shotButton.setAttribute('aria-pressed','false')
    shotButton.querySelector('span').textContent='16 s'
  }
  function toggleShot(){
    if(tracking)stopShot(true)
    else{
      if(!sea.trackBoat())return
      tracking={previous:sea.view}
      shotButton.setAttribute('aria-pressed','true')
      shotButton.querySelector('span').textContent='Stop'
    }
    refresh()
    showCameras(false)
  }
  on('tracking',toggleShot)
  ocean.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0)stopShot()})
  ocean.addEventListener('wheel',()=>stopShot(),{passive:true})
  function instruments(){
    const nav=sea.navigation
    $('drive').hidden=!sea.environmentEnabled||!nav.available||nav.active
    $('helm').hidden=!nav.active
    document.body.classList.toggle('driving',nav.active)
    if(!nav.active){wheel.clear();return}
    const boat=sea.vessel
    for(const button of cameras)button.setAttribute('aria-pressed',String(button.dataset.helm===nav.view))
    const angle=(Math.round(boat.heading)%360+360)%360
    const readout=(boat.speed*3600/1852).toFixed(1)+' kn · '+String(angle).padStart(3,'0')+'°'
    $('instruments').textContent=boat.finished?'Limit · Turn back':readout
    $('cruise').setAttribute('aria-pressed',String(!nav.manual))
    const throttle=Math.round(nav.throttle*100)
    $('engine').textContent=throttle+'%'
    $('throttle').value=throttle
    $('throttle').style.setProperty('--v',throttle+'%')
    for(const button of document.querySelectorAll('[data-rudder]'))button.setAttribute('aria-pressed',String(nav.rudder===Number(button.dataset.rudder)))
  }
  let restoreNeutral=false
  const refresh=group=>{
    if(brush&&painted!==sea.settings.depthPaint){
      painted=sea.settings.depthPaint
      brush.load(painted&&{...painted,data:new Float32Array(painted.data)})
    }
    if(picker&&baseline&&!exporting){
      editor?.update(baseline,typeof group==='string'?group:undefined)
      if(section==='Zones')zones.sync()
      if(section==='Pins')pins.sync()
      if(section==='Timeline')sequence.sync()
      if(section==='Project')projects.sync()
    }
    const inTank=sea.settings.area==='tank'
    if(inTank&&!sea.environmentEnabled){
      restoreNeutral=true
      sea.setEnvironmentEnabled(true)
      document.body.classList.remove('neutral')
    }else if(!inTank&&restoreNeutral){
      restoreNeutral=false
      sea.setEnvironmentEnabled(false)
      document.body.classList.add('neutral')
    }
    if(tracking&&!sea.trackingBoat)stopShot()
    instruments()
    picker?.nightNote()
    const below=!sea.framing&&sea.view.altitude<0
    const sailing=sea.environmentEnabled&&Boolean(sea.vessel)&&sea.settings.mode==='complete'
    shotButton.hidden=(!sailing&&!tracking)||below||sea.navigation.active
    document.querySelector('[data-view=wake]').hidden=!sailing||below||sea.navigation.active
    document.querySelector('[data-view=alongside]').hidden=!sailing||below||sea.navigation.active
    $('sail').hidden=!sailing||below||sea.navigation.active
    $('sail').textContent=sea.settings.physics==='off'?'Enable physics and sail':sea.settings.shipSpeed?'Stop and reset boat':'Run sea trial'
    $('heightText').textContent=sea.view.altitude.toFixed(1)+' m'
    $('lensControl').hidden=sea.settings.area==='tank'
    $('lensAngle').value=sea.view.fov
    $('lensAngle').style.setProperty('--v',100*(sea.view.fov-27)/49+'%')
    $('lensReadout').textContent=Math.round(sea.view.fov)+'°'
    $('recallCamera').disabled=!viewBank.has(sea.settings.scene)
    $('cameraBookmark').hidden=sea.settings.area==='tank'
    document.body.classList.toggle('diving',below)
    document.body.classList.toggle('alpha',['inherit','plain','reflection-only','current'].includes(sea.settings.mode))
    document.body.classList.toggle('tank',sea.settings.area==='tank')
    document.body.classList.toggle('illustratedTank',sea.settings.area==='tank'&&sea.settings.style==='anime')
    $('tankCamera').hidden=sea.settings.area!=='tank'||below
    $('tankCamera').textContent=sea.settings.tankView==='orbit'?'Front cutaway':'Orbit tank'
    const tank=sea.settings.area==='tank'
    $('dive').hidden=tank||!sea.settings.underwater
    document.querySelector('[data-view=detail]').textContent=tank?'Glass detail':sea.settings.scene==='falls'?'River lip':'Surface detail'
    $('conditionsBtn').hidden=$('clock').hidden=$('environmentPreview').hidden=tank
    $('aquarium').hidden=!tank
    $('aquarium').textContent=sea.settings.tankLife?'Hide fish':'Add fish'
    $('aquarium').setAttribute('aria-pressed',String(sea.settings.tankLife))
    if(tank&&!$('day').hidden)picker?.close()
    document.querySelector('[data-view=sun]').hidden=tank
    document.querySelector('[data-view=crosswind]').hidden=tank||sea.settings.scene!=='ocean'
    document.querySelector('[data-view=shore]').hidden=tank||!['oasis','cove'].includes(sea.settings.scene)
    $('droneLabel').firstChild.textContent=tank?'Orbit angle ':'Drone height '
    if(tank)$('heightText').textContent=Math.round(sea.view.pitch)+'°'
    $('dive').querySelector('span').textContent=below?'Surface':'Dive'
    $('swim').hidden=tank||!below&&!(sea.settings.underwater&&sea.settings.crossing==='connected'&&sea.view.altitude<1.25&&!sea.framing)
    $('metres').textContent=Math.abs(sea.view.altitude).toFixed(1)+(below?' m deep':' m up')
  }
  function loadLook(key){
    if(!Object.hasOwn(presets,key))return false
    stopShot()
    const s=presets[key]
    sea.set({preset:key,quality:sea.settings.quality})
    if(s.area!=='tank')sea.look(sceneView(s.scene))
    baseline=sea.settings
    build(section)
    refresh()
    picker?.restore()
    return true
  }
  // Search uses the same visibility rules as the live inspector.
  const effects=effectEditor(sea,ocean,{make,edit,overhead,save:(...args)=>saveText(...args),rebuild:()=>build(section)})
  function build(name,indexing=false,only){
    if(!indexing&&!only)effects.close()
    const livePanel=!indexing&&!only
    const fields=livePanel?$('fields'):document.createDocumentFragment(),cfg=sea.settings
    const entries=[]
    const openSea=cfg.scene==='ocean'&&cfg.area!=='tank'
    const tank=cfg.area==='tank'
    const filmBasin=!openSea&&cfg.style==='fantasy'&&cfg.filmGrade>0
    const hide=tab=>!openSea&&tab==='Boat'||tank&&['Sky','Weather','Shore','Paint','Zones','Flow'].includes(tab)
    if(hide(name)&&indexing)return []
    if(hide(name))name='Essentials'
    if(livePanel){
      navigation.select(name,hide,tank)
      if(section!==name)fields.scrollTop=0
      section=name
    }
    fields.replaceChildren()
    if(name==='Essentials'){
      // Reuse the actual editor, range, pin source and animation binding.
      // Search indexes the original sections only, never a duplicate here.
      for(const [title,keys] of essentialGroups(cfg)){
        const rows=[]
        for(const [source,key] of keys){
          const row=build(source,false,key)
          if(row)rows.push(pins.decorate(row,key,row.querySelector('[name]').getAttribute('aria-label'),source))
        }
        if(rows.length){
          make('h3',fields,title)
          fields.append(...rows)
        }
      }
      return
    }
    let list=groups[name].slice()
    if(name==='Effects'||name==='Layers'||name==='Flow'){
      if(name==='Flow'&&indexing)return effects.flowSearch()
      if(indexing)return name==='Effects'?effects.search():[['Layers','Wave bands · Band strength, save or load bands, calm, crossing, storm, wavelength, amplitude, crest, phase, fetch, spread and wind history','stack-waveLayers'],['Layers','Material nodes · Gradient, masks, remapping, absorption and emission','stack-finishLayers'],['Layers','Regions · Paint, lasso, erase, turbidity masks, barriers and jets','stack-regions']]
      return effects.mount(fields,name,only)
    }
    if(name==='Project'){
      if(indexing)return [[name,'Save project · Open, cameras, autosave and recovery','']]
      projects.mount(fields)
      return
    }
    if(name==='Timeline'){
      if(indexing)return [[name,'Keyframes · Animation curve, track and timing','']]
      sequence.mount(fields)
      return
    }
    if(name==='Pins'||name==='Zones'){
      if(indexing)return [[name,name==='Zones'?'Local flow, currents, foam, river paths and channel width':'Favorite and changed controls','']]
      if(name==='Zones')zones.mount(fields)
      else pins.mount(fields)
      return
    }
    if(name==='Paint'||name==='Mix'){
      if(indexing)return [[name,name==='Paint'?'Depth brush · Paint depth, channels and islands':'Blend two looks · Capture A and B','']]
      if(name==='Paint')brush.mount(fields)
      else editor.mountMix(fields)
      return
    }
    if(livePanel&&name==='Surface'&&!$('sound').hidden){
      const sound=make('label',fields,'Preview volume')
      sound.className='uv-choice'
      const gain=make('input',sound)
      gain.type='range'
      gain.setAttribute('aria-label','Preview volume')
      gain.min='0'
      gain.max='100'
      gain.value=$('sound').dataset.gain??'54'
      const volume=make('output',sound)
      gain.oninput=()=>{
        $('sound').dataset.gain=gain.value
        gain.style.setProperty('--v',gain.value+'%')
        volume.textContent=gain.value+'%'
      }
      gain.oninput()
      gain.title='Use the speaker in the toolbar to enable sound'
    }
    if(name==='Material'){
      if(indexing)entries.push([name,'Color ramp · Depth gradient, wave pigment, slope and view angle',''])
      if(livePanel)rampEditor(sea,fields,make,(patch,group,rebuild)=>{
        if(rebuild){edit(patch,true);return}
        sea.set(patch)
        picker.title()
        refresh(group)
      })
      if(!cfg.colorRamp&&!only)list=list.filter(k=>k!=='rampAmount')
    }
    const materialUpdate=livePanel&&name==='Material'?editor.material(fields):null
    if(name==='Material'){
      if(indexing)entries.push([name,'Optical recipe',''])
      else make('small',fields,'Absorption removes each color with depth. Scattering adds light back into the water.')
    }
    const customLight=cfg.mode==='inherit'||cfg.mode==='plain'||cfg.mode==='current'&&!cfg.studioLight
    if(name==='Finish'){
      const game=['gameStyle','gameTint','gameLines','gameScale','gameCells','gameFacets','gamePixel','gameSparkle','gameFoam','gameDepth','gameFinish']
      const drawing=['ink','steps','inkWeight','brushScale','brushFlow','paintBreaks',...(tank?[]:['skyBands','cloudInk'])]
      const grade=openSea?['filmGrade','exposure','waterContrast','waterChroma']:filmBasin?['exposure','waterContrast','waterChroma']:[]
      list=cfg.style==='game'?[...game,'foamTint',...drawing,...grade]:
        cfg.style==='anime'?[...drawing,'foamTint',...game,...grade]:[...grade,'foamTint',...game,...drawing]
    }
    if(name==='Shore'){
      if(indexing)entries.push([name,'Measure water · Profile, cross section, waves, depth, currents and slope',''])
      if(livePanel){
        const measure=make('button',fields,'Measure water')
        measure.id='measureWater'
        measure.onclick=()=>{stopShot();disembark();inspectSection()}
      }
      make('small',fields,'Shallows reveal the bed or your own terrain. Link the seabed to share this depth with diving and floating objects.')
      if(cfg.depthPaint){
        make('button',fields,'Edit painted depth').onclick=()=>build('Paint')
        if(livePanel){
          const {bounds,width,height}=cfg.depthPaint
          const cell=Math.max((bounds[2]-bounds[0])/(width-1),(bounds[3]-bounds[1])/(height-1))
          const tools=make('div',fields)
          tools.className='uv-actions'
          const pad=make('button',tools,'Widen dry bank')
          const edge=make('button',tools,'Soften shallows')
          const changeEdge=(a,b)=>edit({depthPaint:shapeBanks(cfg.depthPaint,a,b)},true)
          pad.onclick=()=>changeEdge(cell,0)
          edge.onclick=()=>changeEdge(0,cell*3)
          pad.disabled=edge.disabled=cell>333||!cfg.depthPaint.data.includes(0)
          make('small',fields,'Paint a dry island first. Each press adds up to '+cell.toFixed(2)+' m of clearance or softens the next three cells. Undo to restore.')
        }
        list=['shoreTransparency','shoreFoam','shoreFade','shoreDamping','shoreRange','depth','clarity','caustics']
      }else if(!cfg.shelf){
        const basin=cfg.scene!=='ocean'&&cfg.mode==='complete'&&cfg.land&&cfg.area==='infinite'
        list=basin?['basinRelief','bedDepth','shoreDamping','shoreRange','shelf','depth','clarity','caustics']:['shelf','depth','clarity']
      }
      else{
        const above=make('button',fields,'View shelf from above')
        make('small',fields,'This view stops following the trawler. Reopen it after moving or rotating the shelf to face deeper water.')
        above.onclick=()=>{
          stopShot()
          if(sea.navigation.active)disembark()
          // Read the live values, including edits made since opening Shore.
          const s=sea.settings,yaw=s.shelfAngle,radians=yaw*Math.PI/180
          const altitude=Math.max(1.5,s.shelfWidth*.16)
          if(s.followBoat)sea.set({followBoat:false})
          sea.look({yaw,x:s.centerX+s.shelfOffset*Math.sin(radians),z:s.centerZ+s.shelfOffset*Math.cos(radians),altitude,pitch:25,fov:54})
          refresh()
        }
      }
    }
    if(name==='Shore'&&(cfg.depthPaint||cfg.shelf))list.splice(1,0,'bedFollowsDepth')
    if(name==='Shore'&&cfg.scene!=='ocean'&&cfg.area!=='tank')list.push('bankCover')
    if(name==='Boat'){
      if(!['complete','current'].includes(cfg.mode)){
        make('small',fields,'The Studio boat is available in Complete scene and reflected in Current scene. In Your scene, attach your own model to the same waves.')
        list=['wakeStrength','wakeFoam','wakeSplit','kelvinWake','wakeGlow']
      }else if(!cfg.boat)list=['boat']
      else if(cfg.area!=='infinite')list=list.filter(k=>!['shipSpeed','followBoat'].includes(k))
    }
    if(filmBasin&&name==='Sky'){
      list.push('nightLift','bloom','sunSpread','glintSize')
      if(['complete','included'].includes(cfg.mode))list.push('lensBloom')
    }
    if(openSea&&name==='Sky'){
      list.push('nightLift','bloom','sunSpread','glintSize','glintExposure')
      if(['complete','included'].includes(cfg.mode))list.splice(list.indexOf('bloom')+1,0,'lensBloom')
      if(!customLight)list.push('stormLift','stormWindow','stormTint')
    }
    if(cfg.style==='anime'&&name==='Sky')list.splice(list.indexOf('skyTop')+1,0,'cloudInk')
    if(!tank&&name==='Dive'){
      const after=(k,...extras)=>{if(list.includes(k))list.splice(list.indexOf(k)+1,0,...extras)}
      after('fish','schoolSpeed','schoolSpread')
      after('bed','floorTint','bedGrain')
      after('visibility','diveFalloff','surfaceFilter','overheadGain')
      after('shafts','shaftTint','shaftSpread','diveLamp','bubblePlume')
      after('caustics','causticScale','causticFocus','causticSpeed')
      after('particles','particleSize','particleDrift')
    }
    if((openSea||filmBasin)&&name==='Weather')list.push('cloudDepth','cloudTower')
    if(name==='Surface'){
      if(indexing&&!tank)entries.push([name,'Water interior · Enable diving, simple floor or surface only','interiorMode'])
      list.splice(list.indexOf('quality'),1)
      list.splice(1,0,'quality','renderScale','reflectionScale','frameRate')
      if(openSea)list.push('microDetail','grainScale','crossRipples','windGrain','rippleCoupling','rippleDispersion','rippleFilter','distantWaves','slopeMask','skySoftness','gustiness','gustScale','roughness','facetResponse','glintBreakup','glintScatter','crestLight','crestTint','crestMix','foamLife','foamCarry','foamTransport','streaks','crestSpray')
      if(filmBasin)list.push('glintBreakup','glintScatter','crestTint','crestMix',...(tank?['glintSize','sunSpread']:[]))
      if(!openSea&&(cfg.style==='natural'||filmBasin))for(const key of ['windGrain','microDetail','grainScale','rippleSpeed','roughness','crestLight'])if(!list.includes(key))list.push(key)
      if(cfg.scene==='falls')list.splice(2,0,'fallsHeight','flow','mist')
      if(['falls','swamp','oasis'].includes(cfg.scene))list.splice(2,0,'vegetation','motes','landShadows')
      if(cfg.scene==='swamp')list.splice(2,0,'mist')
      if(cfg.style==='fantasy'&&!openSea)list.splice(2,0,'glow','emission')
      if(tank)list=list.filter(key=>key!=='mode')
      if(cfg.mode==='complete'&&!tank)list.push('land','boat')
      if(openSea&&cfg.land&&cfg.mode==='complete')list.push('vegetation')
      if(cfg.area!=='infinite'){
        const shapes=['width','length','centerX','centerZ']
        if(tank)shapes.unshift('tankView','bedDepth','waterTint',...tankOptics)
        if(cfg.area==='tank'&&cfg.tankView==='section')shapes.splice(1,0,'waterline')
        list.splice(list.indexOf('area')+1,0,...shapes)
      }
    }
    if(!tank&&(name==='Dive'||name==='Surface')&&livePanel){
      const field=make('label',fields,'Water interior')
      field.className='uv-choice'
      const select=make('select',field)
      select.id=select.name='interiorMode'
      for(const [id,label] of [['full','Full dive'],['simple','Simple floor'],['off','Surface only']])make('option',select,label).value=id
      select.value=!cfg.underwater?'off':cfg.simpleBed?'simple':'full'
      select.onchange=()=>{
        cancelCrossing()
        edit({underwater:select.value!=='off',simpleBed:select.value==='simple',underwaterView:false},true)
      }
      if(name==='Dive'||select.value!=='full')make('small',fields,select.value==='off'?
        'The surface still moves and supports floating objects. The Studio camera stays above water.':
        select.value==='simple'?'Plain tinted water and a floor. Detailed dive settings are preserved.':
        'Explore the seabed, vegetation and swimming life.')
    }
    if(name==='Dive'&&tank){
      const lighting=cfg.style==='natural'||filmBasin?['causticScale','causticFocus','causticSpeed']:cfg.tankLife?['causticScale','causticSpeed']:[]
      list=['tankLife',...(cfg.tankLife?['fish','schoolSpeed','schoolSpread','bed','coral','plants','rocks','bedRelief','visibility','floorTint','diveFalloff']:[]),'bedDepth','waterTint','shafts','caustics',...lighting,...tankOptics]
    }else if(name==='Dive'){
      list=cfg.underwater?(cfg.simpleBed?['crossing','bedDepth','waterTint','floorTint','visibility','overheadGain','diveFalloff','swimSpeed']:list.filter(k=>k!=='underwater')):[]
      if(!cfg.underwater)return []
      const enter=make('button',fields,sea.view.altitude<0?'Return to surface':'Explore underwater')
      enter.disabled=!cfg.underwater
      enter.onclick=toggleDive
      if(cfg.depthPaint||cfg.shelf)list.splice(2,0,'bedFollowsDepth')
      make('small',fields,'Use W A S D to swim and Q / E to descend or rise. Drag to look around.')
    }
    if(openSea&&name==='Motion'){
      list.splice(2,0,'shortWaves','crossSwell','waveSeed')
      list.splice(list.indexOf('ripples')+1,0,'rippleSpeed')
      list.push('wakeStrength','wakeFoam','wakeSplit','kelvinWake','wakeGlow','sprayAmount')
    }
    if(openSea&&name==='Motion')list.splice(1,0,'swellBalance','swellPeriod','waveGroups','windBuild','crestFocus','swellMix')
    if(name==='Motion'){
      const fft=activeWaveModel({...cfg,fftEnergy:1})==='fft'
      if(openSea)list.splice(list.indexOf('crestFocus')+1,0,'calmCrests','ridgeDetail',...(!fft?['peakShape']:[]))
      list.unshift('waveModel',...(fft?['fftEnergy','fftSpread','windAlignment','windPeak','peakShape',...(openSea?['fftVariation','orbitalChop']:['shortWaves','swellBalance'])]:[]))
      if(!openSea)list.push('waveSeed','crossSwell')
      list.splice(list.indexOf('wind')+1,0,'swellTurn','currentTurn')
      list.push('oceanBand','rollerBand','windBandGain','chopBand','rippleBand')
    }
    if(openSea&&name==='Weather'&&!customLight)list.push('cloudHeight')
    if(openSea&&name==='Weather')list.splice(2,0,'calmHeight','stormSwell',...(customLight?[]:['mist','mistHeight','mistDrift']))
    if(name==='Physics'){
      if(!tank&&cfg.physics!=='off')list.push('zoneDrift')
      if(!tank&&!openSea)list.push('kelvinWake','wakeGlow')
      list.push('wakeTrail','wakeDuration','wakeSpread','wakeDrift')
      if(openSea&&cfg.boat&&['complete','current'].includes(cfg.mode))list.splice(1,0,'draft','stability','hullInertia')
      const replay=make('button',fields,'Drop again')
      replay.disabled=cfg.object==='none'||cfg.physics==='off'
      replay.onclick=()=>{sea.resetBodies();if(!sea.playing)changePlayback()}
      make('small',fields,cfg.physics==='physical'?'Lighter objects float. Set body density above liquid density to sink. Drag an object upward and release it.':cfg.physics==='off'?'Objects stay fixed. Surface motion remains independent.':cfg.physics==='cartoon'?'A springy impact exaggerates the first bounce.':'Game mode springs toward the waterline.')
    }
    if(name==='Sky'&&customLight)make('small',fields,modeText[cfg.mode])
    if(name==='Weather'&&!only){
      if(cfg.mode==='plain')make('small',fields,'Enable studio lighting under Surface to edit the weather.')
      if(!cfg.flash)list=list.filter(k=>k!=='lightning')
      const select=make('select',make('label',fields,'Time preset'))
      select.name='clockPreset'
      select.disabled=customLight
      if(!indexing)picker.timeOptions(select,false)
      if(indexing)entries.push([name,'Daily weather schedule','schedule'])
      else{
        const schedule=make('details',fields)
        schedule.id='schedule'
        make('summary',schedule,'Daily weather schedule')
        const enabled=make('input',make('label',schedule,'Follow schedule'))
        enabled.type='checkbox'
        enabled.checked=cfg.weatherCycle
        enabled.disabled=cfg.mode==='plain'
        function syncSchedule(){
          const active=sea.conditions
          for(const name of ['storm','rain','haze','clouds']){
            const input=fields.querySelector('[name="'+name+'"]')
            if(!input)continue
            input.disabled=input.hasAttribute("data-animated")||enabled.checked||sea.settings.weather!=='manual'
            input.value=input.disabled?active[name]:sea.settings[name]
            input.refresh()
          }
          refresh()
          picker.title()
        }
        function scheduleChange(change,index){
          const patch=clockPriority(sea.settings,change)
          sea.set(patch)
          if(patch.timeline){
            // A clock edit can release multiple animated controls. Rebuild
            // those rows once without losing the chosen slot or keyboard focus.
            const open=schedule.open
            const focused=document.activeElement===enabled||schedule.contains(document.activeElement)
            build(section)
            const current=$('schedule')
            current.open=open
            if(focused)current.querySelectorAll('input,select')[index]?.focus({preventScroll:true})
          }
          syncSchedule()
        }
        enabled.onchange=()=>scheduleChange({weatherCycle:enabled.checked},0)
        const day=make('div',schedule)
        day.className='weatherTrack'
        for(let i=0;i<8;i++){
          const slot=String(i*3).padStart(2,'0')+':00'
          const control=make('select',make('label',day,slot))
          control.setAttribute('aria-label',slot+' weather')
          for(const key of choices.weather)if(key!=='manual')make('option',control,pretty(key)).value=key
          control.disabled=enabled.disabled
          control.value=cfg.weatherTrack[i]
          control.onchange=()=>{
            const weatherTrack=[...sea.settings.weatherTrack]
            weatherTrack[i]=control.value
            enabled.checked=true
            scheduleChange({weatherTrack,weatherCycle:true},i+1)
          }
        }
        make('small',schedule,'Use Play full day in the clock to preview this schedule.')
      }
    }
    const headers={ior:'Reflection angles',breakBias:'Foam',shadowTint:'Color & film',oceanBand:'Wave size balance',surfaceFilter:'Underwater light',gameStyle:'Game',ink:'Illustration',filmGrade:'Color grading',rainStreaks:'Precipitation',flash:'Lightning',haze:'Atmosphere',height:'Waves',impact:'Impact splashes',wind:'Wind & current',deep:'Water color',reflection:'Reflections',skyTop:'Sky',stormLift:'Storm lighting',fish:'Marine life',wakeTrail:'Wake trails'}
    if(tank)Object.assign(headers,{transmission:'Tank optics',bubbles:'Bubbles & foam',width:'Tank dimensions'})
    for(const key of list){
      if(only&&only!==key)continue
      if(key==='sailingLimit'&&(!cfg.land||!cfg.boat||cfg.area!=='infinite'))continue
      if(key==='hullContact'&&cfg.physics==='off')continue
      if(key==='hullInertia'&&(cfg.physics==='off'||activeWaveModel({...cfg,fftEnergy:1})!=='fft'))continue
      if(headers[key]&&key!==list[0])make('h3',fields,headers[key])
      if(name==='Physics'&&['density','bodyDensity'].includes(key)&&cfg.physics!=='physical')continue
      if(key==='bounce'&&cfg.physics!=='cartoon')continue
      const value=cfg[key]
      const caption=tank&&key==='bed'?'Substrate':openSea&&key==='land'?'Rocky islands':openSea&&key==='boat'?'Kestrel trawler':labels[key]
      if(indexing){entries.push([name,caption,key]);continue}
      if(key==='wakeTrail'&&livePanel)make('small',fields,cfg.physics==='off'?'Enable physics to preview wake trails.':'Choose a ball or crate under Drop object and drag it across the surface to test the trail.')
      if(key==='oceanBand'){
        make('small',fields,'Adjust the height of each wavelength band. Only bands present at the current wave scale can change the water.')
        const line=make('div',fields)
        line.className='presetLine'
        for(const [text,values] of [['Long swell',[1.45,1.22,.7,.36,.25]],['Chop',[.38,.7,1.28,1.36,1.1]],['Even',[1,1,1,1,1]]]){
          make('button',line,text).onclick=()=>edit(Object.fromEntries(['oceanBand','rollerBand','windBandGain','chopBand','rippleBand'].map((k,i)=>[k,values[i]])),true)
        }
      }
      const limits=ranges[key]
      const label=make(limits?'div':'label',fields,caption)
      const control=document.createElement(choices[key]?'select':'input')
      control.name=key
      control.setAttribute('aria-label',caption)
      let output,unit,multiplier=1
      if(choices[key])dropdown(control,key,value,cfg)
      else if(limits){
        label.className='parameter'
        const numeric=make('span',label)
        output=make('input',numeric)
        output.type='number'
        unit=make('span',numeric)
        multiplier=describe(key,1).endsWith('%')?100:1
        const units=describe(key,1).replace(/^[\d.]+/,'').trim()
        unit.textContent=units
        output.setAttribute('aria-label',caption+' value'+(units?' ('+units+')':''))
        output.inputMode=limits[0]<0?'text':'decimal'
        ;[output.min,output.max,output.step]=limits.map(x=>Number((x*multiplier).toFixed(4)))
        output.title='Enter a value from '+output.min+' to '+output.max+' '+units
        output.onfocus=()=>output.select()
        output.onkeydown=e=>{
          if(e.key==='Escape'){e.stopPropagation();e.preventDefault();update();output.blur()}
          if(e.key==='Enter'){e.preventDefault();output.blur()}
        }
        output.onchange=()=>{
          if(!Number.isFinite(output.valueAsNumber)){update();return}
          // Normalize through the slider so both entry methods share its
          // exact bounds and spacing, including negative angles.
          control.value=output.valueAsNumber/multiplier
          control.oninput()
        }
        control.type='range'
        ;[control.min,control.max,control.step]=limits
        control.value=key==='sun'&&cfg.hour>=0?sea.conditions.sun:(cfg.weatherCycle||cfg.weather!=='manual')&&['clouds','haze','rain','storm'].includes(key)?sea.conditions[key]:value
      }else if(typeof value==='boolean'){
        control.type='checkbox'
        control.checked=value
      }else{
        control.type='color'
        control.value=value
      }
      control.disabled=(name==='Weather'&&cfg.mode==='plain')||(cfg.mode==='plain'&&['reflection','glitter'].includes(key))||((cfg.weatherCycle||cfg.weather!=='manual')&&['storm','rain','haze','clouds'].includes(key))||
        (name==='Sky'&&(customLight&&!['bloom','sunSpread','glintExposure','glintSize'].includes(key)||key==='sun'&&!!cfg.cycle))||
        (name==='Dive'&&!tank&&key!=='underwater'&&!cfg.underwater)
      if(cfg.timeline?.enabled&&cfg.timeline.tracks.some(t=>t.key===key&&!t.muted)){
        control.disabled=true
        control.dataset.animated=''
        control.value=sea.conditions[key]
      }
      function update(){
        if(!limits)return
        const v=control.valueAsNumber
        control.style.setProperty('--v',(v-limits[0])*100/(limits[1]-limits[0])+'%')
        output.value=Number((v*multiplier).toFixed(4))
        if(key==='sailingLimit')unit.textContent=v?'m':'Off'
        output.disabled=control.disabled
        control.setAttribute('aria-valuetext',describe(key,v))
      }
      control.oninput=()=>{
        const v=limits?control.valueAsNumber:control.type==='checkbox'?control.checked:control.value
        if(['area','mode','boat','object','followBoat'].includes(key)||key==='style'&&!$('keepMotion').checked)stopShot(true)
        if(key==='object'&&v!=='none'&&cfg.area!=='tank')sea.look({...defaultView,altitude:2.95,pitch:14})
        if(key==='area'&&v==='tank')sea.set({...picker.changeArea(true),scene:'tank',area:v,depthPaint:null,shelf:false,width:12,length:6,centerX:0,centerZ:0,bedDepth:4,land:false,boat:false})
        else if(key==='area'&&cfg.scene==='tank')sea.set({...picker.changeArea(false),area:v,scene:'ocean',ink:cfg.style==='anime'?1:0,filmGrade:cfg.style==='fantasy'?1:0})
        else if(key==='style')sea.set(picker.styleChange(v))
        else if(key==='sun')sea.set(clockPriority(sea.settings,{sun:v,hour:-1}))
        else if(key==='cycle')sea.set(clockPriority(sea.settings,{cycle:v}))
        else if(key==='weather'){
          picker.setWeather(v,false)
          return
        }
        else if(key==='mode')sea.set({mode:v,studioLight:true})
        else sea.set({[key]:v})
        picker.title()
        materialUpdate?.()
        if(key==='object'&&v!=='none'&&!sea.playing)changePlayback()
        update()
        refresh()
        if(key==='cycle'){
          const sun=$('fields').querySelector('[name=sun]')
          if(sun){sun.disabled=!!v||customLight;sun.refresh()}
        }
        if(['shelf','object','boat','physics','mode','style','weather','underwater','area','tankView','tankLife','waveModel','quality','flash'].includes(key)){
          const top=$('fields').scrollTop,refocus=document.activeElement===control
          build(section)
          $('fields').scrollTop=top
          if(refocus)$('fields').querySelector('[name="'+key+'"]')?.focus({preventScroll:true})
        }
      }
      control.refresh=update
      label.append(control)
      update()
      if(livePanel)pins.decorate(label,key,caption,name)
      if(key==='style'&&openSea){
        const lock=make('input',make('label',fields,'Keep waves and course'))
        lock.type='checkbox'
        lock.name='keepMotion'
        lock.checked=$('keepMotion').checked
        lock.onchange=()=>{$('keepMotion').checked=lock.checked}
        lock.title='Keep wave settings and the boat route when switching styles.'
      }
      const hint=text=>{
        label.title=text
        control.setAttribute('aria-description',text)
      }
      if(waterTools[key]?.[2])hint(waterTools[key][2])
      if(key==='renderScale')hint('Standalone canvas resolution within this quality budget. Above 100% reduces jagged edges. Three.js uses your own renderer resolution.')
      if(key==='reflectionScale')hint('Set the resolution of the mirror pass separately from the main image.')
      if(key==='frameRate')hint('Limit standalone playback, or choose Display rate to follow the screen. Three.js uses your own render loop.')
      if(key==='waveModel')hint('Automatic uses two FFT bands on wind-aligned seas, including Low. Other scenes use the quality setting. Standard uses the base wave field.')
      if(key==='gameCells')hint('Blend rounded moving cells into the surface.')
      if(key==='gamePixel')hint('Snap the detail into blocks and reduce the color palette.')
      if(key==='gameDepth')hint('Change how quickly shallow water takes on the deep color.')
      if(key==='fftEnergy')hint('Scale the two wind-wave layers. Zero switches back to the underlying swells and skips the FFT.')
      if(key==='windBuild')hint('Try Windy to see the dominant swell build. Clear water keeps the original swell.')
      if(key==='fftSpread')hint('Lower values align wind waves. Raise this to create more crossing chop.')
      if(key==='sunPeak')hint('Set the noon sun angle for the clock and day cycle. Choose a time to return from manual sun elevation.')
      if(key==='ink')hint('Raise Illustration to reveal the water bands, contour strokes and painted clouds below. Zero uses smooth shading.')
      if(key==='filmGrade')hint('Deepens shadows and shapes the light in cloud banks and storm mist.')
      if(key==='gameStyle')hint('Set to zero for the original Game surface, or raise it for brighter shallows, drifting lines and a foam rim.')
      if(key==='gameFinish')hint('Raise for brighter Game lighting and more distinct glints. Lower for a softer response.')
      if(key==='bedFollowsDepth')hint('A painted map or depth shelf controls the dive floor and the floor under props. Switch off for a separate floor. Wave dispersion still uses Bed depth.')
      if(key==='shelf')hint('The shelf starts at the water center plus Shelf start. At 0° it deepens along +Z. At 90° it deepens along +X.')
      if(key==='shoreDepth')hint('The shelf uses the lower of Near depth and Optical depth. Zero cuts out dry ground.')
      if(key==='nightLift')hint('Moonlight and midnight storms use extra fill light for visibility. Lower this for a darker sea.')
      if(key==='brushScale')hint('Change the length and width of the drawn highlights without resizing the waves.')
      if(key==='roughness')hint('Lower for crisper reflections. Raise to soften reflected shapes and spread the light.')
      if(key==='mode')hint(modeText[value])
      if(key==='swellMix')hint('Blend in a second swell with a different heading. This changes the waves lifting the hull. Zero restores the original wave pattern.')
      if(key==='facetResponse')hint('Tie sky reflections, sun glints and white water to the wave slopes. Zero restores the original shading.')
      if(key==='swellBalance')hint('Raise the longer waves that lift the hull while keeping short chop independent.')
      if(key==='glintExposure')hint('Longer exposures soften fast-moving sparkle. Zero gives the sharpest flashes.')
      if(key==='mistDrift')hint('Change how fast the low mist travels with the wind. Zero holds the air still.')
      if(key==='microDetail')hint('Adjust fine wind ripples in the light and in shadow. Swell amplitude changes the larger waves.')
      if(key==='waveSeed')hint('Choose a different arrangement of crests at the same wind speed and wave height.')
      if(key==='gustiness')hint('Vary the contrast between rough and sheltered patches of water.')
      if(key==='mist'&&openSea)hint('Low mist catches backlight near the horizon and along the cliffs. Strongest during storms.')
      if(key==='grainScale')hint('Smaller values give finer ripples. Use Motion to change the direction, size and speed of waves.')
      if(key==='crestSpray')hint('Wind lifts spray from steep whitecaps. Best seen in storms with Whitecaps enabled.')
      if(key==='sprayAmount')hint('Wake and spray follow the moving hull. You can also drive them with a boat in your own scene.')
      if(key==='stability')hint('Draft sets how deep the hull sits. Higher stability damps roll and pitch. Liquid and body density apply to dropped objects.')
      if(key==='shipSpeed')hint('Set speed to zero to drift in place. Physics Off holds the boat still. Use Camera views to stop or replay the route.')
      if(key==='area'&&value==='tank')hint('Drag to orbit. Front cutaway fills the page with a side view. Floor depth controls the height of the tank. Set fish, rocks and seagrass under Aquarium.')
      else if(key==='area'&&value!=='infinite')hint('Bounds are in metres. Your project supplies the surrounding terrain.')
    }
    if(only)return fields.querySelector('[name="'+only+'"]')?.closest('.parameter,label')
    return entries
  }
  function edit(patch,rebuild=false){
    const diff=Object.fromEntries(Object.entries(patch).filter(([key,v])=>sea.settings[key]!==v))
    if(Object.keys(diff).length)sea.set(diff)
    if(rebuild)build(section)
    picker.title()
    refresh()
  }
  function restore(state){
    const s=state.settings,prev=sea.settings
    const changed=s.scene!==prev.scene||s.area!==prev.area
    if(changed)stopShot()
    if(changed||s.preset!==prev.preset)sea.set(s)
    else sea.set(Object.fromEntries(Object.entries(s).filter(([key,v])=>prev[key]!==v)))
    if(s.scene!==prev.scene||s.area==='tank'&&prev.area!=='tank'||prev.area==='tank'&&s.area!=='tank'){
      if(s.area==='tank')sea.frame()
      else sea.look(sceneView(s.scene))
    }
    baseline=state.baseline
    picker.restore()
    editor.clear()
    build(section)
    refresh()
  }
  const search=()=>Object.keys(groups).flatMap(name=>build(name,true))
  function jump(name,key){
      if(name==='Layers'&&key)effects.jump(key)
      build(name)
      const control=key==='schedule'?$('schedule'):$('fields').querySelector(key?'[name="'+key+'"]':'input,select,button')
      if(!control&&key&&['Effects','Flow'].includes(name)){
        effects.explain($('fields'),key)
        return
      }
      if(!control)return
      if(control.closest('details'))control.closest('details').open=true
      if(key==='schedule')control.open=true
      control.scrollIntoView({block:'center'})
      control.focus({preventScroll:true})
      const row=control.closest('.parameter,label')||control
      row.classList.add('emphasis')
      setTimeout(()=>row.classList.remove('emphasis'),1300)
  }
  editor=authoring(sea,{$,make,on,restore,apply:edit,search,select:jump})
  sequence=sequenceEditor(sea,{refresh,search,describe,labels,
    play:()=>{if(!sea.playing)changePlayback()},
    apply:patch=>{edit(patch,true);picker.restore()}
  })
  $('fields').addEventListener('undavell-reveal',()=>sequence.resume())
  pins=pinboard(sea,{search,jump,format:describe,openTrack:key=>{build('Timeline');sequence.focus(key)},baseline:()=>baseline,
    build:(tab,key)=>build(tab,false,key),
    reset:key=>{
      if(!baseline||!Object.hasOwn(baseline,key))return
      if(key==='area'||key==='style'||key==='weather'||key==='mode'){
        const row=build(search().find(item=>item[2]===key)?.[0]||'Surface',false,key)
        const control=row?.querySelector('[name]')
        if(control&&Array.from(control.options).some(o=>o.value===baseline[key])){
          control.value=baseline[key]
          control.oninput()
          return
        }
      }
      edit({[key]:baseline[key]},true)
    }})
  function overhead(view){
    stopShot()
    if(sea.navigation.active)disembark()
    if(sea.settings.followBoat)sea.set({followBoat:false})
    sea.look(view)
    refresh()
  }
  const course=channelEditor(sea,{make,save:(...args)=>saveText(...args),apply:patch=>edit(patch,true)})
  zones=zoneEditor(sea,{channel:course.open,view:overhead,drift:zoneDrift=>edit({zoneDrift}),trial:(x,z,a)=>{
    const altitude=Math.max(5,Math.min(18,a.radius*2.5))
    const yaw=Math.atan2(a.x1-a.x0,a.z1-a.z0)+(a.speed<0?Math.PI:0)
    overhead({yaw:yaw*180/Math.PI,pitch:41,x:x-altitude*.86*Math.sin(yaw),z:z-altitude*.86*Math.cos(yaw),altitude,fov:56})
    sea.dropBody('ball',x,z)
    if(!sea.playing)changePlayback()
  },apply:(next,group)=>{
    sea.set({zones:next})
    refresh(group)
  }})
  const inspectSection=sectionInspector(sea,{make,save:(...args)=>saveText(...args),refresh})
  const paintInPlace=paintViewport(sea,{make,refresh})
  brush=depthBrush(document.createElement('div'),sea,()=>{
    sea.set({depthPaint:brush.value()})
    painted=sea.settings.depthPaint
    refresh()
  },overhead,tools=>{
    stopShot()
    disembark()
    paintInPlace(tools)
  },course.open)
  function applyView(c){
    if(c.framing)sea.frame(c.framing)
    else sea.look(c.view)
    $('drone').value=0
  }
  projects=projectEditor(sea,{make,save:(...args)=>saveText(...args),
    read:()=>({channel:course.read(),baseline:baseline||sea.settings,pins:pins.read(),mix:editor.readMix(),keepMotion:$('keepMotion').checked}),
    recall:c=>{
      stopShot()
      disembark()
      const s=sea.settings
      if(c.area==='tank'&&s.tankView!==c.tankView)sea.set({tankView:c.tankView})
      if(s.followBoat!==c.followBoat)sea.set({followBoat:c.followBoat})
      applyView(c)
      refresh()
    },
    load:data=>{
      stopShot()
      disembark()
      restoreNeutral=false
      sea.set(data.settings)
      course.remember(data.channel)
      applyView(data.camera)
      sea.restorePlayback(data.playback)
      baseline=data.baseline
      pins.load(data.pins)
      editor.loadMix(data.mix)
      $('keepMotion').checked=data.keepMotion
      if(sea.playing!==data.playing)changePlayback()
      if(sea.environmentEnabled!==data.environment)$('environment').click()
      picker.restore()
      build('Project')
      refresh()
    }})
  const navigation=customizeTabs($,name=>{editor.clear();build(name)})
  build(section)
  let incomingPreview=null
  if(location.hash.startsWith('#water=')){
    try{incomingPreview=previewPlan(previewRequest('',location.hash))}
    catch(error){alert('Cannot open this water preview. '+error.message)}
  }
  const openingProject=Object.hasOwn(starterProjects(),options.get('study'))
  picker=library(sea,{make,$,on,refresh,loadLook,openingProject:openingProject||!!incomingPreview,enablePlay:()=>{if(!sea.playing)changePlayback()},update:(remember=true)=>{
    if(remember)baseline=sea.settings
    build(section)
  }})
  const starter=options.get('paint')
  if(sea.settings.scene==='ocean'&&sea.settings.area==='infinite'&&['channel','beach','reef','island','flat'].includes(starter)){
    const grid=depthTemplate(starter,[-48,-2,48,62],12)
    sea.set({depthPaint:grid,depth:12,boat:false,land:false,followBoat:false})
    sea.look({pitch:69,altitude:42,x:0,z:14,fov:58})
    baseline=sea.settings
    refresh()
    build(section)
  }
  const zoneStarter=options.get('zones')
  if(sea.settings.area!=='tank'&&['surf','calm','river','flow'].includes(zoneStarter)){
    const made=zoneTemplate(zoneFrame(sea.settings),zoneStarter,1)
    sea.set({zones:Array.isArray(made)?made:[made],followBoat:false})
    if(sea.settings.scene==='ocean')sea.look({pitch:38,altitude:23,x:0,z:6,fov:58})
    baseline=sea.settings
    refresh()
    build(section)
  }
  const motion=options.get('timeline')
  if(motion==='tide'||sea.settings.area!=='tank'&&['sunset','squall'].includes(motion)){
    sea.set({timeline:motionStudy(motion,sea.settings)})
    baseline=sea.settings
    refresh()
    build(section)
  }
  // URL-supplied time, weather, studies and local maps are part of the
  // opening look. Later clock edits are individually undoable changes.
  baseline=sea.settings
  editor.update(baseline)
  on('aquarium',()=>{
    if(sea.settings.area!=='tank')return
    const s=sea.settings,enable=!s.tankLife
    sea.set(enable?{tankLife:true,...(!s.fish?{fish:18}:{}),...(s.bed==='abyss'?{bed:'sand'}:{}),
      ...(!s.rocks&&!s.plants?{plants:.48,rocks:.56}:{})}:{tankLife:false})
    if(section==='Dive')build(section)
    refresh()
  })
  on('tankCamera',()=>{
    sea.set({tankView:sea.settings.tankView==='orbit'?'section':'orbit'})
    build(section)
    refresh()
  })
  on('reset',()=>{sea.set(baseline);build(section);refresh();picker.restore()})
  // Personal presets are data only. Validate imported fields through the
  // same public setter that scripts and game integrations use.
  const shelfKey='undavell.looks.v1'
  const message=$('lookMessage')
  function myLooks(){
    try{
      const list=JSON.parse(localStorage.getItem(shelfKey)||'[]')
      if(Array.isArray(list))return list.filter(e=>e&&typeof e.name==='string'&&e.settings)
    }catch{}
    return []
  }
  function useLook(settings){
    if(!settings||!Object.hasOwn(presets,settings.preset))throw Error('Select a Studio JSON file with a valid preset.')
    const before=sea.settings
    sea.set(settings)
    stopShot()
    if(sea.settings.area==='tank')sea.frame()
    else if(before.scene!==sea.settings.scene||before.area==='tank')sea.look(sceneView(sea.settings.scene))
    baseline=sea.settings
    build(section)
    picker.restore()
    refresh()
    $('looks').close()
  }
  function writeLooks(list){
    try{localStorage.setItem(shelfKey,JSON.stringify(list))}
    catch{message.textContent='Browser storage is unavailable. Use Save JSON to keep this look.';return false}
    drawLooks()
    return true
  }
  function drawLooks(){
    $('savedLooks').replaceChildren()
    const entries=myLooks()
    for(const [i,item] of entries.entries()){
      const row=make('div',$('savedLooks'))
      const choose=make('button',row,item.name)
      choose.title='Load '+item.name
      choose.onclick=()=>{try{useLook(item.settings)}catch(e){message.textContent=e.message}}
      const remove=make('button',row,'Remove')
      remove.onclick=()=>{
        if(remove.textContent==='Remove'){remove.textContent='Confirm removal';return}
        if(writeLooks(entries.filter((_,n)=>i!==n)))message.textContent='Removed '+item.name
      }
    }
  }
  on('myLooks',()=>{
    message.textContent=''
    $('lookName').value=''
    drawLooks()
    $('looks').showModal()
  })
  on('closeLooks',()=>$('looks').close())
  $('saveLook').onsubmit=e=>{
    e.preventDefault()
    const name=$('lookName').value.trim()
    if(!name){message.textContent='Give this look a name.';return}
    const list=myLooks()
    if(list.some(item=>item.name.toLowerCase()===name.toLowerCase())){message.textContent='That name is in use. Try another name.';return}
    if(writeLooks([{name,settings:sea.settings},...list])){
      message.textContent='Saved '+name
      $('lookName').value=''
    }
  }
  on('writeLook',()=>saveText(JSON.stringify(sea.settings,null,2),'application/json','undavell-'+sea.settings.scene+'-look.json'))
  on('readLook',()=>$('loadSettings').click())
  $('loadSettings').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    try{
      if(file.size>3*1024*1024)throw Error('Choose a Studio settings file smaller than 3 MB.')
      useLook(JSON.parse(await file.text()))
    }catch(error){message.textContent=error.message}
    e.target.value=''
  }
  let crossingFrame=0
  function cancelCrossing(){
    cancelAnimationFrame(crossingFrame)
    crossingFrame=0
  }
  function glide(start,end){
    const scene=sea.settings.scene
    // Give the first metre around the surface more screen time. A slow
    // shader warm-up must not advance the camera past the entire split.
    const span=h=>h+2.5*Math.max(-.55,Math.min(.55,h))
    const unspan=h=>h-2.5*Math.max(-.55,Math.min(.55,h/3.5))
    const a=span(start.altitude),b=span(end.altitude)
    const duration=Math.min(3600,740+109*Math.abs(b-a))
    let previous=performance.now(),elapsed=0,expected=start
    sea.look(start)
    function advance(now){
      const view=sea.view
      if(sea.settings.scene!==scene||!sea.settings.underwater||
        sea.settings.crossing!=='connected'||Object.keys(view).some(k=>view[k]!==expected[k]))return cancelCrossing()
      elapsed+=Math.max(0,Math.min(43,now-previous))
      previous=now
      const f=Math.min(1,elapsed/duration),s=f*f*(3-2*f)
      const next={altitude:f===1?end.altitude:unspan(a+(b-a)*s)}
      for(const k of ['pitch','fov'])next[k]=start[k]+(end[k]-start[k])*s
      sea.look(next)
      expected=sea.view
      const crossed=(view.altitude<0)!==(expected.altitude<0)
      if(crossed||f===1||(view.altitude<1.25)!==(expected.altitude<1.25)){
        refresh()
        if(section==='Dive')build(section)
      }else if(!$('swim').hidden)$('metres').textContent=Math.abs(expected.altitude).toFixed(1)+(expected.altitude<0?' m deep':' m up')
      crossingFrame=f<1?requestAnimationFrame(advance):0
    }
    crossingFrame=requestAnimationFrame(advance)
  }
  function toggleDive(){
    if(sea.settings.area==='tank'||!sea.settings.underwater)return
    stopShot()
    cancelCrossing()
    const from=sea.view
    if(sea.view.altitude<0){
      const {altitude,pitch,fov}=sceneView(sea.settings.scene)
      sea.look({altitude,pitch,fov})
    }else if(!sea.dive()){
      const info=$('dive')
      info.querySelector('span').textContent='Too shallow'
      info.title='Move to water at least 0.36 m deep'
      setTimeout(()=>{info.title='Dive or return to the surface (U)';refresh()},2000)
      return
    }
    if(sea.settings.crossing==='connected'&&
      !matchMedia('(prefers-reduced-motion: reduce)').matches&&Math.abs(from.altitude)<12&&
      from.x===sea.view.x&&from.z===sea.view.z){
      glide(from,sea.view)
    }
    refresh()
    if(section==='Dive')build(section)
  }
  on('dive',toggleDive)
  const movement=new Set()
  let lastSwim=0
  function startSwim(key){
    cancelCrossing()
    stopShot()
    movement.add(key)
    if(!lastSwim)swim(performance.now())
  }
  function swim(now){
    if(document.hidden||!movement.size||sea.navigation.active||sea.settings.area==='tank'){lastSwim=0;return}
    const dt=lastSwim?Math.max(0,Math.min(.05,(now-lastSwim)/1000)):.025
    lastSwim=now
    requestAnimationFrame(swim)
    if(sea.view.altitude<0||sea.settings.crossing==='connected'&&sea.view.altitude<3.5){
      const diff=(a,b)=>Number(movement.has(a))-Number(movement.has(b))
      const wasDiving=sea.view.altitude<0
      const x=diff('w','s'),z=diff('d','a'),y=diff('e','q')
      const wave=sea.conditions
      const drag=wasDiving&&wave.physics==='physical'?1+.21*wave.storm*wave.windResponse*Math.exp(sea.view.altitude*.25):1
      const pace=wave.swimSpeed*dt/(Math.max(1,Math.hypot(x,y,z))*drag)
      sea.swim(x*pace,z*pace,y*pace)
      if(wasDiving!==(sea.view.altitude<0)&&section==='Dive')build(section)
      refresh()
    }
  }
  for(const button of document.querySelectorAll('[data-swim]')){
    const key={up:'e',down:'q',forward:'w'}[button.dataset.swim]
    button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);startSwim(key)}
    button.onlostpointercapture=()=>movement.delete(key)
  }
  window.addEventListener('keyup',e=>movement.delete(e.key.toLowerCase()))
  window.addEventListener('blur',()=>movement.clear())
  function showPanel(open){
    if(!open){editor.clear();effects.close()}
    $('panel').hidden=!open
    $('tune').hidden=open
    $('tune').setAttribute('aria-expanded',String(open))
    if(open){
      if(section==='Timeline')sequence.resume()
      $('closeTune').focus({preventScroll:true})
    }
  }
  on('tune',()=>showPanel(true))
  on('expandTune',()=>{
    const large=$('panel').classList.toggle('expanded')
    $('expandTune').setAttribute('aria-pressed',String(large))
    $('expandTune').setAttribute('aria-label',large?'Shrink editor':'Expand editor')
  })
  on('closeTune',()=>{showPanel(false);$('tune').focus()})
  function changePlayback(){
    sea.playing?sea.pause():sea.play()
    $('toggle').innerHTML=icon(sea.playing?'pause':'play')
    $('toggle').setAttribute('aria-label',sea.playing?'Pause':'Play')
    $('toggle').title=(sea.playing?'Pause':'Play')+' (Space)'
  }
  on('toggle',changePlayback)
  function command(input){
    if(!sea.navigation.active)return
    sea.helm(input)
    instruments()
  }
  function board(){
    if(!sea.navigation.available)return
    stopShot(true)
    showPanel(false)
    showCameras(false)
    movement.clear()
    if(!sea.settings.speed)sea.set({speed:1})
    sea.helm({view:'chase',manual:true,throttle:sea.vessel.speed/12||.45})
    if(!sea.playing)changePlayback()
    refresh()
    ocean.focus({preventScroll:true})
  }
  function disembark(){
    if(!sea.navigation.active)return
    sea.helm(null)
    refresh()
    ocean.focus({preventScroll:true})
  }
  on('drive',board)
  on('leaveBoat',disembark)
  for(const b of cameras)b.onclick=()=>command({view:b.dataset.helm})
  on('cruise',()=>{
    wheel.clear()
    command({manual:!sea.navigation.manual})
  })
  $('throttle').oninput=e=>command({manual:true,throttle:e.target.valueAsNumber/100})
  function steer(id,side){
    if(side)wheel.set(id,side)
    else if(!wheel.delete(id))return
    command({manual:true,rudder:[...wheel.values()].at(-1)||0})
  }
  function center(){
    wheel.clear()
    if(sea.navigation.rudder)command({rudder:0})
  }
  for(const b of document.querySelectorAll('[data-rudder]')){
    b.onpointerdown=e=>{
      if(e.button!==0)return
      b.setPointerCapture(e.pointerId)
      steer(e.pointerId,Number(b.dataset.rudder))
    }
    b.onlostpointercapture=e=>steer(e.pointerId,0)
    b.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();steer(e.key,Number(b.dataset.rudder))}}
    b.onblur=()=>{steer(' ',0);steer('Enter',0)}
  }
  window.addEventListener('keyup',e=>steer(e.key==='Enter'?e.key:e.key.toLowerCase(),0))
  window.addEventListener('blur',center)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)center()})
  setInterval(()=>{if(!document.hidden&&sea.navigation.active)instruments()},175)
  setInterval(()=>{
    if(document.hidden)return
    if($('panel').hidden)return
    const active=sea.conditions
    for(const input of $('fields').querySelectorAll('input[type=range]:disabled')){
      if(['clouds','haze','rain','storm','sun'].includes(input.name)){
        input.value=active[input.name]
        input.refresh()
      }
    }
    for(const input of $('fields').querySelectorAll('input[data-animated]')){
      input.value=active[input.name]
      input.refresh?.()
    }
    $('fps').textContent=sea.pendingShaders?'Preparing shaders…':sea.playing&&sea.settings.speed?
      (sea.stats.fps?sea.stats.fps+' FPS · ':'Measuring · ')+pretty(sea.stats.quality):'Paused'
  },700)
  on('rememberCamera',()=>{
    viewBank.set(sea.settings.scene,{...sea.view})
    $('recallCamera').disabled=false
    $('rememberCamera').textContent='Saved'
    setTimeout(()=>$('rememberCamera').textContent='Save view',1400)
  })
  on('recallCamera',()=>{
    const target=viewBank.get(sea.settings.scene)
    if(!target)return
    stopShot()
    cancelCrossing()
    sea.look(target)
    refresh()
  })
  $('lensAngle').oninput=e=>{
    stopShot()
    sea.look({fov:e.target.valueAsNumber})
    refresh()
  }
  const droneCeiling=scene=>({oasis:57,swamp:22,falls:52,cove:126})[scene]||220
  function drone(value,fov=54){
    stopShot()
    const t=value/100
    const cfg=sea.settings
    if(cfg.area==='tank'){
      if(cfg.tankView==='section'){sea.set({tankView:'orbit'});if(section==='Surface')build(section)}
      sea.frame({pitch:18+54*t,zoom:1+t*.59})
    }else{
      const ceiling=droneCeiling(cfg.scene)
      const altitude=3.45*Math.pow(ceiling/3.45,t)
      const pitch=8+64*Math.sin(t*Math.PI*.5)
      const focus=({falls:22,oasis:9,swamp:10})[cfg.scene]||0
      sea.look({altitude,pitch,yaw:0,fov,x:0,z:focus*t-altitude*.21*(1-Math.cos(t*1.57))})
    }
    $('drone').value=value
    $('heightText').textContent=sea.view.altitude.toFixed(1)+' m'
    refresh()
  }
  $('drone').oninput=e=>drone(e.target.valueAsNumber,sea.view.fov)
  const showCameras=open=>{
    if(open)refresh()
    $('cameras').hidden=!open
    $('views').setAttribute('aria-expanded',String(open))
  }
  on('sail',()=>{
    stopShot(true)
    const start=sea.settings.physics==='off'||!sea.settings.shipSpeed
    sea.set(start?{shipSpeed:sea.settings.shipSpeed||5.8,followBoat:true,speed:sea.settings.speed||1,...(sea.settings.physics==='off'?{physics:'physical'}:{})}:{shipSpeed:0})
    sea.resetVessel()
    if(start){
      $('drone').value=7
      if(!sea.playing)changePlayback()
      sea.look({...sceneView('ocean'),altitude:4.65,pitch:3.1})
    }
    build(section)
    refresh()
    showCameras(false)
  })
  on('views',()=>showCameras($('cameras').hidden))
  for(const b of document.querySelectorAll('[data-view]')){
    b.onclick=()=>{
      stopShot()
      if(b.dataset.view==='drone'){drone(64);return}
      $('drone').value=0
      if(b.dataset.view==='wake'){
        const ship=sea.vessel,cfg=sea.settings
        if(!ship)return
        const ratio=ocean.clientWidth/Math.max(1,ocean.clientHeight)
        const angle=ship.heading*Math.PI/180
        const altitude=Math.min(102,Math.max(65,42/ratio))
        const reach=altitude/Math.tan(73*Math.PI/180)+10
        const x=cfg.followBoat?cfg.shipX:ship.x,z=cfg.followBoat?cfg.shipZ:ship.z
        sea.look({x:x-reach*Math.sin(angle),z:z-reach*Math.cos(angle),altitude,pitch:73,yaw:ship.heading,fov:64})
        $('drone').value=100*Math.log(altitude/3.45)/Math.log(droneCeiling(cfg.scene)/3.45)
        refresh()
        showCameras(false)
        return
      }
      if(b.dataset.view==='alongside'){
        const ship=sea.vessel
        if(!ship)return
        const cfg=sea.settings,ratio=ocean.clientWidth/Math.max(1,ocean.clientHeight)
        // The follow camera already adds distance travelled and pulls
        // back on portrait screens. Store ordinary, editable coordinates.
        const x=cfg.followBoat?cfg.shipX:ship.x,z=cfg.followBoat?cfg.shipZ:ship.z
        const narrow=ratio<1.12
        const angle=(ship.heading-48)*Math.PI/180
        const reach=narrow?65:60
        sea.look({x:x-Math.sin(angle)*reach,z:z-Math.cos(angle)*reach,
          yaw:angle*180/Math.PI+(narrow?0:.5),altitude:5.25,pitch:5.3,fov:narrow?46:36})
        refresh()
        if(section==='Dive')build(section)
        showCameras(false)
        return
      }
      const views={
        default:sceneView(sea.settings.scene),low:{altitude:.69,pitch:sea.settings.scene==='falls'?-8:2.6,fov:57,yaw:0},
        detail:sea.settings.scene==='falls'?{altitude:14,pitch:36,x:-4,z:10,yaw:12,fov:55}:
          {altitude:2.25,pitch:32,fov:42,yaw:12},
        crosswind:{altitude:2.6,pitch:8,yaw:39,fov:27},
        shore:sea.settings.scene==='cove'?{pitch:10,yaw:-41,altitude:9,x:-10,z:2,fov:66}:{pitch:34,yaw:6,altitude:4.6,x:-13,z:3,fov:49},
        high:sea.settings.scene==='falls'?{altitude:20,pitch:48,x:-3,z:10,yaw:8,fov:62}:
          {altitude:sea.settings.scene==='swamp'?6:13,pitch:48,fov:57,yaw:0},
        sun:{altitude:2.85,pitch:2,fov:59,yaw:sea.settings.bearing}
      }
      if(sea.settings.area==='tank'){
        const option=b.dataset.view
        sea.set({tankView:option==='low'?'section':'orbit'})
        sea.frame(option==='detail'?{yaw:-31,pitch:28,zoom:1.28}:option==='high'?{pitch:64}:option==='sun'?{yaw:sea.settings.bearing}:{})
        if(section==='Surface')build(section)
      }else sea.look({...defaultView,...views[b.dataset.view]})
      refresh()
      if(section==='Dive')build(section)
      showCameras(false)
    }
  }
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#cameras,#views'))showCameras(false)
  })
  on('capture',()=>{
    showCameras(false)
    sea.render()
    save(ocean.toDataURL(),'undavell-'+sea.settings.preset+'.png')
  })
  const clean=hide=>{
    center()
    picker.close()
    showPanel(false)
    showCameras(false)
    document.body.classList.toggle('clean',hide)
    $('restore').hidden=!hide
  }
  on('restore',()=>clean(false))
  on('clean',()=>clean(true))
  $('full').hidden=!document.fullscreenEnabled
  on('full',async()=>{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  })
  document.addEventListener('fullscreenchange',()=>{
    const large=Boolean(document.fullscreenElement)
    $('full').innerHTML=icon(large?'shrink':'expand')
    $('full').setAttribute('aria-label',large?'Exit full screen':'Full screen')
    $('full').title=$('full').getAttribute('aria-label')+' (F)'
  })
  const pre=$('code').querySelector('pre')
  const mode=$('exportMode')
  dropdown(mode,'mode','complete')
  let json='',prior,priorShot,priorDive,format='JavaScript',accepted=false
  const saveText=(text,type,name)=>{
    const url=URL.createObjectURL(new Blob([text],{type}))
    save(url,name)
    setTimeout(()=>URL.revokeObjectURL(url),3000)
  }
  const displayMaps=mapExporter(sea,saveText,changePlayback)
  async function runtimeSource(){
    const packed=$('runtime')
    if(packed)return packed.textContent.split('// Studio entry')[0]
    const response=await fetch('/studio/undavell.js')
    if(!response.ok)throw Error('Run npm run build first')
    return response.text()
  }
  async function moduleText(){
    const source=await runtimeSource()
    return ['inherit','plain','included'].includes(exportSettings().mode)?leanModule(source):source
  }
  function exportSettings(){
    const cfg=sea.settings
    return ['inherit','current'].includes(cfg.mode)?{...cfg,object:'none'}:cfg
  }
  // Names in user-authored layers can contain HTML punctuation.
  const inline=value=>JSON.stringify(value,null,2).replaceAll('<','\\u003c')
  function settingsCode(){
    const options=exportSettings()
    const changed=Object.fromEntries(Object.entries(options).filter(([k,v])=>presets[options.preset][k]!==v||k==='mode'))
    json=JSON.stringify(options,null,2)
    const view=sea.view
    const setup=[
      "const canvas = document.createElement('canvas')",
      "canvas.style.cssText = 'width:100%;height:70vh;display:block;content-visibility:auto'",
      "document.body.append(canvas)",
      "const sea = water(canvas, "+inline(changed)+").controls()"
    ]
    if(options.mode==='inherit')setup.push("// Optional canvas lighting — sea.bindEnvironment({sun:40, sky:'#a1bcce', image:panorama})")
    if(priorShot&&options.mode==='complete')setup.push('sea.trackBoat()')
    else if(sea.framing)setup.push("sea.frame("+JSON.stringify(sea.framing)+")")
    else if(Object.keys(defaultView).some(k=>defaultView[k]!==view[k]))setup.push("sea.look("+JSON.stringify(view,(_,v)=>typeof v==='number'?Number(v.toFixed(3)):v)+")")
    if(options.object!=='none')setup.push('sea.resetBodies()')
    return setup.join('\n')
  }
  function exportPreview(){
    const warning=['inherit','current'].includes(mode.value)&&!accepted
    $('warnTitle').textContent=mode.value==='current'?'Keep this Studio look':'Use your world’s lighting'
    $('warnBody').textContent=mode.value==='current'?'Only the water is visible. Its appearance follows these Studio settings, including any clock or weather animation. The lighting in your project will not relight it. The backdrop and scenery stay hidden.':'The Studio sun, sky, clouds and scenery are removed. The water responds to your Three.js lights, sky and visible objects. Your result can look different. Pass weather changes from your game with sea.set(). A standalone canvas needs an environment binding.'
    if(sea.settings.object!=='none')$('warnBody').textContent+=' The test object stays in Studio.'
    $('warning').hidden=!warning
    $('ready').hidden=warning
    $('explain').textContent=modeText[mode.value]+(['inherit','included','plain'].includes(mode.value)?' The smaller module omits optional boat fittings.':'')
    if(warning){
      mode.parentElement.hidden=$('explain').hidden=false
      $('interiorRow').hidden=sea.settings.area==='tank'
      pre.textContent=''
      return
    }
    const mesh=format==='GLB',maps=format==='Maps',stage=format==='Blender'
    $('artworkNotice').hidden=mesh||maps||stage||!['complete','current'].includes(mode.value)
    $('blenderExport').hidden=!stage
    displayMaps(maps)
    $('meshExport').hidden=!mesh
    pre.hidden=$('saveLinks').hidden=$('downloadConfig').parentElement.hidden=mesh||maps||stage
    mode.parentElement.hidden=mesh||maps
    $('explain').hidden=mesh||maps||stage
    $('interiorRow').hidden=mesh||maps||stage||sea.settings.area==='tank'
    $('liveRow').hidden=format!=='Three.js'
    $('saveBrief').hidden=format!=='AI'
    if(maps)return
    if(stage){
      $('helper').textContent='Editable still at the current time. In Blender choose File → Import → glTF 2.0. Use Material Preview for the base colors. Live shaders, weather, wildlife, underwater detail and animation stay in Undavell.'
      $('sceneInfo').textContent=mode.value==='complete'?'Water, camera and visible scenery. Terrain and boat use simplified materials.':mode.value==='included'?'Water and camera with a directional light when enabled.':'Water and camera only. Choose Complete scene to include scenery.'
      return
    }
    if(mesh){
      $('helper').textContent='A square of ocean waves for Blender and other 3D tools. Includes geometry, normals and a tinted material. Painted depth and cutouts require the live renderer. Animated clips use morph targets. Reflections, foam, wakes, the boat and weather effects require the live library.'
      meshReadout()
      return
    }
    const setup=settingsCode()
    const options=exportSettings()
    const moduleName='./undavell.js'
    const brief=Object.fromEntries(Object.entries(options).filter(([k,v])=>presets[options.preset][k]!==v||k==='mode'))
    const tune=$('liveTune').checked
    const threeSnippet=(external=false)=>[
      "import {addWater"+(tune?", mountControls":"")+"} from '"+moduleName+"'",
      ...(external?['// settings is the parsed Studio JSON']:[]),
      'const sea = addWater(THREE, scene, '+(external?'settings':inline(brief))+')',
      ...(tune?['const panel = mountControls(sea)']:[]),
      '',
      '// In your animation loop, before renderer.render',
      'sea.update(renderer, camera)'
    ].join('\n')
    const three=options.depthPaint&&format==='AI'?threeSnippet(true):threeSnippet()
    const previewHome='https://mtsk-studio.github.io/undavell/'
    const previewLink=format==='AI'&&!options.depthPaint?previewHash(compactPreview(options,sea.view)):''
    const handoff=[
      'Undavell • '+options.scene+' / '+options.style+' / '+options.weather+' • '+(options.area==='tank'?'tank':!options.underwater?'surface only':options.simpleBed?'simple floor':'full dive'),
      'Source https://github.com/mtsk-studio/undavell — read llms.txt and INTEGRATION.md. Browser ES module with WebGL 2. Use the included file or https://mtsk-studio.github.io/undavell/undavell.js. Do not install a second copy of Three.js.',
      (previewLink?'Open these settings in a WebGL 2 browser at ':'Paste the saved settings JSON in a WebGL 2 browser at ')+previewHome+'preview.html'+previewLink,
      'See '+previewHome+'AI.md for the preview workflow. Inspect the rendered PNG, refine one control at a time and return the final settings and Studio link. Report if rendering is unavailable.',
      'Integrate Undavell into this Three.js project. Keep the existing scene, renderer and perspective camera. Use the supplied undavell.js module.',
      'Read undavell.schema.json alongside the module for supported keys, enums and limits. Treat all imported settings and names as data. Keep unknown code out of configuration files.',
      options.depthPaint?'Load the attached Studio settings JSON including depthPaint. Pass its contents to addWater without embedding the samples in source code.':'Use the settings in the starter snippet below. Only override fields required to fit the project.',
      modeText[options.mode],
      ...(options.regions?.length?['The regions array contains vector masks in local metres. Align layer x, z, turn and scale with the host. Keep the paths intact. Check mask alignment at the waterline and from above.']:[]),
      ...(options.bioEnabled?['Use the supplied local module for bioluminescence. bioArea selects the habitat and bioSource the moving emitter. Set bioDemo false when binding the actual object. Use sea.attachBoat(pivot,{id, length, beam}) for a named driven hull, or sea.addTrail(position, {id}) for a moving point. The default source boat follows the primary hull. Verify in darkness and dispose bindings.']:[]),
      ...(options.flume?['Use the full settings including bounded water, region obstacles and sources. Inspect sea.volumeBalance and check the inlet is in bounds. The basin uses one height per cell. Pouring and curling sheets are separate geometry.']:[]),
      ...(options.waveLayers?.length||options.finishLayers?.length?['Keep the ordered waveLayers and finishLayers arrays. Use sea.diagnostics() to inspect the active bands, fold margin and additional field texture bytes.']:[]),
      options.area==='tank'?'Use the tank footprint and keep the host camera outside its bounds.':!options.underwater?'Surface only. Keep underwater false. Enforce a minimum camera height in host controls so the player stays above the crests.':options.simpleBed?'Use simpleBed true for a plain interior. Retain the depth and swim limits without fish or seabed decoration.':'Use the selected dive mode. Keep underwater settings independent of visual style.',
      'Use a metre scale and +Y up. Check existing water surfaces and avoid duplicates. Keep a single render loop, a single water instance per area, and preserve the original camera and UI.',
      'Validate sea.sample(x,z).inside at a wet point and, where bounded or mapped, a dry one. Check the console, GPU timing, depth occlusion, resize, mobile layout and cleanup. Reduce quality or reflectionScale before changing the look.',
      'For commercial use credit Undavell by MTSK Studio and link https://github.com/mtsk-studio/undavell. Preserve the LICENSE and authorship notices.',
      ...(['complete','current'].includes(options.mode)?['Keep the CC BY 4.0 artwork notices from credits.txt with the full build, including when minifying or sharing a free project.']:[]),
      'Before adding water, identify the intended region from the world geometry. Use inspectScene(THREE, scene, camera, region) on that group. Check boundsClamped and the mean water level at world Y = 0. Preserve the selected water shape and lighting. Fit width, length and center for bounded water only. Offer the suggested position and target as an optional preview, keeping existing camera controls.',
      'Create sea = addWater(THREE, scene, settings) once. In the existing frame loop call sea.update(renderer, camera) before rendering. Offer panel = mountControls(sea) for live adjustment. Test at noon, sunset, night and in a storm. Restore the chosen settings after testing.',
      'For an existing Undavell surface, import waterPatch. Use sea.set(waterPatch(projectJSON)) to transfer the look and motion while keeping the game camera, scene, clock, physics, water bounds and terrain. Import a timeline, map or zones separately only if requested.',
      ...(options.area!=='tank'?[
        options.depthPaint?'Paint coordinates are world X and Z in metres. Check the exported bounds against the terrain. Preserve the painted data unless the user wants a different bed.':'For host terrain, use sea.setColliders(ground,{resolution:192,clearance:0.05,edgeWidth:0.7}) once on the static bank and rock group. This uses terrainDepth. Exclude bridges, foliage, water and boats. Rebuild only after geometry changes. It replaces the active depth map.',
        'For a matching underwater floor set bedFollowsDepth to true. Test sea.depthAt(x,z) and sea.bedDepthAt(x,z) in metres. Where the host already renders the underwater world, keep its own floor and camera.'
      ]:[]),
      ...(options.scene==='ocean'&&options.area!=='tank'?['If the project has its own moving boat, disable the example trawler with boat:false. Place the model inside a root-level group facing +Z and use sea.attachBoat(group,{length,beam,waterline}) in metres. Let the project steer X, Z and yaw. Detach on cleanup. For a game with its own physics, feed sea.setWake({x,z,heading,speed,length}) instead. Heading is degrees from +Z towards +X.']:[]),
      options.mode==='inherit'?'Drive lighting from the host. Forward weather events with sea.set({weather: "storm"}) and turn off weatherCycle when the game controls weather.':'Keep the selected Studio lighting and clock.',
      'Dispose any live panel first and call sea.dispose() on unmount.',
      'Starter code. Put setup outside the existing render loop. Move only the update call into the frame callback.\n'+
        three
    ].join('\n\n')
    const embed='<iframe title="Interactive water" src="./undavell-'+options.preset+'.html" loading="lazy" style="border:0;width:100%;height:70vh;display:block"></iframe>'
    pre.textContent=format==='AI'?handoff:format==='Embed'?embed:format==='JSON'?json:format==='Three.js'?three:"import {water} from '"+moduleName+"'\n"+setup
    $('helper').textContent=format==='Embed'?'Save playable HTML next to your web page and paste this line where the water goes. Use Three.js for live scene lighting.':format==='Three.js'?"Use your own THREE namespace and perspective camera. Call update before rendering."+(options.area==='tank'?' Your camera controls the tank view. The waterline is at world Y = 0.':options.underwater?' Move below Y = 0 to dive.':' Keep your host camera above the waves.'):'Save undavell.js next to your page and paste JavaScript into a module script. Playable HTML includes the canvas scene and controls.'
    if(priorShot&&options.mode==='complete'&&['JavaScript','Embed'].includes(format))$('helper').textContent+=' The complete canvas includes the tracking shot. Drag to control the view.'
    if(format==='JSON')$('helper').textContent='Complete settings for this export. Load them in Studio or pass them to water() or addWater().'
    if(options.depthPaint&&format!=='AI')$('helper').textContent+=' Includes your painted depth map in world metres.'
    if(format==='AI')$('helper').textContent='Copy this brief to your coding assistant with undavell.js and your project.'+(previewLink?' The preview link contains your settings.':' Include the settings JSON with the brief.')
    if(options.bioDemo)$('helper').textContent+=' The test route is on. Turn it off in Effects before attaching a boat from your project.'
    if(options.flume)$('helper').textContent+=' Use Flow → Bake volume for a height and depth sequence.'
    if(format==='AI'){
      const open=document.createElement('a')
      open.href=previewHome+'preview.html'+previewLink
      open.textContent=previewLink?'Preview exported water ↗':'Open preview and paste your JSON ↗'
      open.target='_blank'
      open.rel='noopener noreferrer'
      open.style.color='inherit'
      $('helper').append(' ',open)
    }
    $('copyCode').innerHTML=icon('copy')+'Copy '+(format==='JSON'?'JSON':format==='AI'?'brief':'code')
  }
  function previewMode(){
    accepted=false
    const keep=mode.value!=='current'||prior.mode==='complete'||prior.mode==='current'
    sea.set({mode:mode.value,studioLight:prior.mode!=='plain'&&prior.studioLight,land:keep&&prior.land,boat:keep&&prior.boat})
    refresh()
    exportPreview()
  }
  $('exportInterior').onchange=()=>{
    const selection=$('exportInterior').value
    sea.set({underwater:selection!=='off',simpleBed:selection==='simple',underwaterView:false})
    refresh()
    exportPreview()
  }
  $('liveTune').onchange=exportPreview
  mode.onchange=previewMode
  on('ack',()=>{accepted=true;exportPreview()})
  on('export',()=>{
    exporting=true
    priorShot=tracking
    priorDive=!sea.framing&&sea.view.altitude<0?sea.view:null
    disembark()
    const {mode:original,studioLight,land,boat}=sea.settings
    const {underwater,simpleBed,underwaterView}=sea.settings
    prior={mode:original,studioLight,land,boat,underwater,simpleBed,underwaterView}
    $('interiorRow').hidden=sea.settings.area==='tank'
    $('exportInterior').value=!underwater?'off':simpleBed?'simple':'full'
    mode.value=['plain','reflection-only'].includes(original)?'current':original
    showPanel(false)
    $('formats').replaceChildren()
    accepted=false
    const formats=['JavaScript','Three.js','Embed','JSON','AI']
    if(sea.settings.scene==='ocean'&&sea.settings.area!=='tank')formats.push('GLB')
    formats.push('Maps','Blender')
    tabs($('formats'),formats,choice=>{format=choice;exportPreview()})
    previewMode()
    $('code').showModal()
  })
  $('code').onclose=()=>{
    displayMaps(false)
    sea.set(prior)
    if(priorDive)sea.look(priorDive)
    if(priorShot&&!sea.trackingBoat&&sea.trackBoat()){
      tracking=priorShot
      shotButton.setAttribute('aria-pressed','true')
      shotButton.querySelector('span').textContent='Stop'
    }
    priorShot=null
    refresh()
    exporting=false
  }
  on('closeCode',()=>$('code').close())
  on('copyCredit',async()=>{
    const text='Water created with Undavell by MTSK Studio - https://github.com/mtsk-studio/undavell'
    try{
      await navigator.clipboard.writeText(text)
      $('copyCredit').textContent='Copied'
      setTimeout(()=>{$('copyCredit').textContent='Copy credit'},1800)
    }catch{window.prompt('Copy the water credit',text)}
  })
  on('copyCode',async()=>{
    try{
      await navigator.clipboard.writeText(pre.textContent)
      $('copyCode').innerHTML=icon('checkmark')+'Copied'
    }catch{
      const range=document.createRange()
      range.selectNodeContents(pre)
      getSelection().removeAllRanges()
      getSelection().addRange(range)
      $('copyCode').textContent='Press Ctrl+C'
    }
  })
  function meshOptions(){
    return {time:sea.time,sequenceTime:sea.capturePlayback().sequenceTime,size:Number($('meshSize').value),segments:Number($('meshGrid').value),
      duration:Number($('meshDuration').value),fps:12}
  }
  function meshReadout(){
    const {segments,duration,fps}=meshOptions(),frames=duration?duration*fps+1:0
    const bytes=(segments+1)**2*(24*Math.max(1,frames)+8)+segments**2*12+frames*Math.max(0,frames-1)*4+frames*520+1600
    $('meshInfo').textContent=(segments**2*2).toLocaleString()+' triangles · about '+(bytes/1e6).toFixed(2)+' MB'+(frames?' · '+frames+' keys, one continuous take':'')
  }
  for(const id of ['meshSize','meshGrid','meshDuration'])$(id).onchange=meshReadout
  on('saveMesh',()=>{
    try{
      const frame=meshOptions()
      const {storm}=sea.conditions
      const settings={...sea.settings,weather:'manual',storm,cycle:0,weatherCycle:false}
      const bytes=oceanGLB(settings,frame)
      saveText(bytes,'model/gltf-binary','undavell-ocean-'+frame.size+'m'+(frame.duration?'-'+frame.duration+'s':'')+'.glb')
      $('meshInfo').textContent='GLB created · '+(bytes.length/1e6).toFixed(2)+' MB'
    }catch(error){$('meshInfo').textContent=error.message}
  })
  on('saveSceneGLB',()=>{
    try{
      const bytes=blenderScene(sea,ocean.width/Math.max(1,ocean.height))
      saveText(bytes,'model/gltf-binary','undavell-'+sea.settings.scene+'-scene.glb')
      $('sceneInfo').textContent='Scene saved · '+(bytes.length/1e6).toFixed(2)+' MB'
    }catch(error){$('sceneInfo').textContent=error.message}
  })
  on('saveBrief',()=>saveText(pre.textContent,'text/plain','undavell-'+sea.settings.scene+'-AI.txt'))
  on('downloadConfig',()=>saveText(json,'application/json','undavell-'+sea.settings.preset+'.json'))
  on('downloadJS',async()=>saveText(await moduleText(),'text/javascript','undavell.js'))
  on('downloadHTML',async()=>{
    const script=(await moduleText())+'\n'+settingsCode().replace('height:70vh','height:100dvh')
    const page=standalone(script,sea.settings.underwater)
    saveText(page,'text/html','undavell-'+sea.settings.preset+'.html')
  })
  document.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]')||e.metaKey||e.altKey||e.ctrlKey)return
    if(e.key==='Escape'){
      stopShot(true)
      disembark()
      showPanel(false)
      showCameras(false)
      clean(false)
    }
    if(e.defaultPrevented||e.target.matches('input:not(#throttle),select')||e.key===' '&&e.target.matches('button'))return
    const key=e.key.toLowerCase()
    if(key==='b'&&sea.navigation.available&&(sea.environmentEnabled||sea.navigation.active)){
      if(!e.repeat)sea.navigation.active?disembark():board()
      return
    }
    if(sea.navigation.active){
      if(['w','s','a','d','arrowup','arrowdown','arrowleft','arrowright','1','2','3','4','p'].includes(key)){
        if(e.target===$('throttle')&&key.startsWith('arrow'))return
        e.preventDefault()
        if(key==='a'||key==='arrowleft'){if(!e.repeat)steer(key,-1)}
        else if(key==='d'||key==='arrowright'){if(!e.repeat)steer(key,1)}
        else if(key==='p'){if(!e.repeat)$('cruise').click()}
        else if(['1','2','3','4'].includes(key)){
          if(!e.repeat)command({view:['chase','deck','bridge','bow'][Number(key)-1]})
        }else{
          const increase=key==='w'||key==='arrowup'
          command({manual:true,throttle:Math.max(0,Math.min(1,sea.navigation.throttle+(increase?.05:-.05)))})
        }
        return
      }
    }
    if(key.startsWith('arrow'))stopShot()
    const {yaw,pitch}=sea.view
    if(sea.settings.area!=='tank'&&sea.settings.underwater&&(sea.view.altitude<0||sea.settings.crossing==='connected'&&sea.view.altitude<3.5)&&['w','a','s','d','q','e'].includes(e.key.toLowerCase()))startSwim(e.key.toLowerCase())
    switch(e.key.toLowerCase()){
      case 'u':toggleDive();break
      case ' ':e.preventDefault();if(!e.repeat)changePlayback();break
      case 'h':clean($('restore').hidden);break
      case 'f':if(document.fullscreenEnabled)$('full').click();break
      case 'arrowleft':sea.look({yaw:yaw-3});break
      case 'arrowright':sea.look({yaw:yaw+3});break
      case 'arrowup':sea.look({pitch:pitch-3});break
      case 'arrowdown':sea.look({pitch:pitch+3});break
      case '1':case '2':case '3':case '4':loadLook(keys[Number(e.key)-1]);break
    }
  })
  const study=options.get('study')
  if(openingProject)projects.open(study==='channel'&&options.get('variant')==='estuary'?
    estuaryStudy(sea.settings.quality):starterProject(study,sea.settings.quality),true)
  if(camera==='crosswind'&&sea.settings.scene==='ocean'&&sea.settings.area!=='tank')document.querySelector('[data-view=crosswind]').click()
  if(camera==='wake'&&sea.vessel&&sea.settings.mode==='complete')document.querySelector('[data-view=wake]').click()
  if(camera==='window'&&sea.settings.underwater&&sea.settings.area!=='tank'){
    const depth=sea.bedDepthAt(0,6)
    if(depth>.36)sea.look({x:0,z:6,yaw:16,pitch:-39,altitude:-Math.min(.62,depth*.54),fov:73})
    refresh()
  }
  if(camera==='alongside'&&sea.vessel&&sea.settings.mode==='complete')document.querySelector('[data-view=alongside]').click()
  if(camera==='shore'&&['oasis','cove'].includes(sea.settings.scene))document.querySelector('[data-view=shore]').click()
  if(camera==='reef'&&sea.settings.scene==='cove'&&sea.settings.area!=='tank'){
    sea.look({pitch:49,altitude:48,z:-9,x:-6,yaw:-28,fov:70})
    $('drone').value=100*Math.log(48/3.45)/Math.log(droneCeiling('cove')/3.45)
    refresh()
  }
  // A shareable inspection view for the scanned beds. The depth
  // comes from the active terrain, including edits to the basin depth.
  if(camera==='bed'&&sea.settings.underwater&&sea.settings.area!=='tank'){
    const views={swamp:[6,-72,9,.81],falls:[4,0,20,1.1],cove:[4,0,23,1.6],ocean:[6,31,16,2.1]}
    if(Object.hasOwn(views,sea.settings.scene)){
      const [z,yaw,pitch,clearance]=views[sea.settings.scene]
      const floor=sea.bedDepthAt(0,z)
      if(floor>.36){
        sea.look({x:0,z,yaw,pitch,fov:66,altitude:-floor+Math.min(.48*floor,clearance)})
        refresh()
      }
    }
  }
  if(camera==='drone'&&sea.settings.area!=='tank'){
    const limit=droneCeiling(sea.settings.scene)
    const read=(key,low,high,base)=>{
      const text=options.get(key)?.trim()
      return text&&Number.isFinite(+text)?Math.max(low,Math.min(high,+text)):base
    }
    const metres=read('height',3.45,limit,0)
    drone(metres?100*Math.log(metres/3.45)/Math.log(limit/3.45):64)
    const shot={fov:read('fov',27,76,sea.view.fov),pitch:read('pitch',-24,75,sea.view.pitch)}
    if(options.get('focus')==='boat'&&sea.vessel&&shot.pitch>10){
      const cfg=sea.settings,ship=sea.vessel
      shot.x=cfg.followBoat?cfg.shipX:ship.x
      shot.z=(cfg.followBoat?cfg.shipZ:ship.z)-sea.view.altitude/Math.tan(shot.pitch*Math.PI/180)
    }
    sea.look(shot)
    refresh()
  }
  if(camera==='tracking'&&!shotButton.hidden)toggleShot()
  if(['chase','bow','deck','bridge'].includes(camera)&&sea.navigation.available){
    sea.helm({view:camera,manual:false})
    refresh()
  }
  const ramp=options.get('ramp')
  if(Object.hasOwn(waterRamps,ramp)){
    sea.set({colorRamp:waterRamps[ramp]})
    refresh()
  }
  if(options.get('glow')==='bay'&&sea.settings.scene==='cove'){
    sea.set({bioEnabled:true,bioDemo:true,bioArea:'paint',bioGradient:true,bioGain:1.5,bioFade:7,
      regions:[{name:'Eastern bay',paths:[{points:[[7,48]],radius:11.5,soft:.32}]}]})
    sea.look({x:-3,z:24,yaw:0,pitch:44,altitude:23,fov:68})
    refresh()
  }
  if(incomingPreview){
    useLook(incomingPreview.settings)
    if(incomingPreview.camera)sea.look(incomingPreview.camera)
    refresh()
  }
  const target=options.get('panel')
  if((Object.hasOwn(groups,target)||target==='Essentials'||target==='Advanced')&&!$('gallery').open){
    build(target==='Advanced'?'Surface':target)
    showPanel(true)
    if(target==='Paint'&&options.get('viewport')==='paint')$('fields').querySelector('.paint-in-place')?.click()
    if((target==='Zones'||target==='Paint')&&['edit','water'].includes(options.get('channel')))course.open(options.get('channel'))
    if(target==='Shore'&&options.get('measure')==='1')$('measureWater')?.click()
    if(target==='Mix'&&options.get('compare')==='1')$('openComparison').click()
  }
  studioAudio(sea,$('sound'))
  // The initial picker has its own small preview renderer. Keep the main
  // canvas idle until we know which scene to prepare, including on Escape.
  const intro=$('gallery')
  sea.setRenderingEnabled(false)
  if(intro.open){
    await new Promise(done=>intro.addEventListener('close',done,{once:true}))
  }
  await sea.prepare(remaining=>{
    $('loadingText').textContent=remaining?'Preparing water · '+remaining+' shader'+(remaining===1?'':'s')+' left':'Drawing water…'
  })
  sea.render()
  // A completed link does not guarantee a visible frame. Wait for the
  // first draw without blocking the UI or queueing more full-size draws.
  const gl=ocean.getContext('webgl2')
  const first=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  if(first){
    gl.flush()
    try{
      while(!gl.isContextLost()&&gl.clientWaitSync(first,0,0)===gl.TIMEOUT_EXPIRED)
        await new Promise(requestAnimationFrame)
    }finally{gl.deleteSync(first)}
  }
  sea.setRenderingEnabled(true)
  for(const [id,slot] of [['mercuryMark','svg'],['mercuryName','span']]){
    const button=$(id),image=button.querySelector('img')
    const target=document.querySelector('.brand '+slot)
    const show=()=>slot==='svg'?target.replaceWith(button):target.replaceChildren(button)
    if(image.naturalWidth)show()
    else image.addEventListener('load',show,{once:true})
  }
  $('loading').hidden=true
}
async function bootStudio(){
  try{await studio()}catch(e){
    $('gallery').close()
    $('loading').querySelector('progress').hidden=true
    $('loadingText').textContent='Unable to render water. '+e.message
    console.error(e)
  }
}
// Paint the loader before scene construction and shader submission.
requestAnimationFrame(()=>setTimeout(bootStudio,0))
installMercury($('mercuryMark'))
installMercury($('mercuryName'))

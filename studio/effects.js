import {flumeDefaults,flumeRanges} from '../src/flume.js'
import {bakeFlume} from '../src/volume-bake.js'
import {bioDefaults,bioChoices,bioRanges,readRegions,fieldKinds,layerPoint,paintAtlas} from '../src/fields.js'
import {readLayers,layerInputs,layerOutputs,nodeLimits,bandLimits} from '../src/layers.js'
import {planeCoordinates,mapProjection} from './projection.js'

const flowTitles={
  flume:'Simulate bounded water',flumeX:'Centre X · m',flumeZ:'Centre Z · m',flumeSize:'Basin span · m',flumeDepth:'Starting depth · m',
  flumeHead:'Reservoir head · m',flumeLink:'Gate opening',flumeFill:'Inlet · m³/s',flumeDrain:'Drain · m³/s',flumeDrag:'Viscous drag',
  flumeTension:'Surface tension',flumeVortex:'Vortex strength',flumeBreak:'Breaking foam',flumeSourceX:'Inlet X · m',flumeSourceZ:'Inlet Z · m',
  flumeDrop:'Pour height · m',flumeCurl:'Curling lip',flumeLoop:'Restart after · s',flumeSlope:'Bank slope',flumePulse:'Incoming surge'
}
export const effectNames={
  bioEnabled:'Enable bioluminescence',bioArea:'Area',bioStyle:'Light style',bioLight:'Visibility',bioSource:'Source ID',
  bioBoat:'Selected boat or ID',bioObject:'Any moving object',bioSwimmer:'Swimmer',bioTouch:'Touch and impacts',
  bioRain:'Rain impacts',bioCrest:'Breaking waves',bioSwell:'Wave contact at hull',bioContinuous:'Background glow',
  bioDemo:'Moving test route',bioContain:'Contain drifting light',bioGradient:'Trail gradient',
  bioColor:'Fresh color',bioTail:'Fading color',bioGain:'Intensity',bioFade:'Fade time · s',bioFloor:'Background strength',
  bioAttack:'Rise time · s',bioSensitivity:'Sensitivity',bioMinSpeed:'Min speed · m/s',bioDrift:'Drift',
  bioNoise:'Turbulence',bioDensity:'Colony density',bioScale:'Colony scale',bioSeed:'Pattern seed',
  bioProp:'Propeller trail',bioHull:'Hull edges',bioArms:'Kelvin arms',bioEdge:'Crest light',bioBubbles:'Underwater flecks',
  bioDepth:'Depth absorption',bioHalo:'Halo size',bioLimit:'Highlight limit',bioWidth:'Stroke width',
  bioCurve:'Decay curve',bioSteps:'Bands',bioPixel:'Pixel size · m',bioSoft:'Edge softness',
  bioTempo:'Pulse speed',bioRadius:'Follow radius · m',bioOn:'Start hour',bioOff:'End hour',bioSpill:'Host light spill'
}
const terms={whole:'Entire water',paint:'Painted regions',follow:'Follow boat / ID',natural:'Real-world',fantasy:'Cinematic',
  auto:'Match water',schedule:'Time window',max:'Strongest',paintMode:'Paint',closed:'Lasso',cut:'Erase',habitat:'Bioluminescence',
  material:'Material input',intersect:'Intersect',Fresnel:'Fresnel',steps:'Steps',rate:'Speed',turn:'Rotation · °',fetch:'Fetch · km',history:'Wind history',
  tilt:'Short ↔ long energy',bandwidth:'Wavelength spread',wavelength:'Wavelength · m',height:'Amplitude · m',direction:'Direction · °',spread:'Spread · °',phase:'Phase · °',crest:'Crest shape'}
const title=k=>effectNames[k]||terms[k]||k.slice(0,1).toUpperCase()+k.slice(1)
// Replace only the authored train. Preserve the user's ordinary wind field,
// current, gravity, lighting, navigation and any active animation tracks.
export function waveStudy(id,s){
  const span=s.area==='tank'?Math.min(s.width,s.length):null
  const scale=span!=null?Math.min(.25,span/60):s.scene==='ocean'?1:s.scene==='cove'?.72:.26
  const wind=Math.round(s.wind)
  const bands={
    calm:[['Long ripple',7,.015,0,13,0,.12],['Catspaw',1.8,.01,41,24,65,.22]],
    crossing:[['Main swell',18,.36,0,11,-20,.65],['Cross swell',9,.19,57,17,47,.55],['Chop',3,.07,-18,28,118,.57]],
    storm:[['Groundswell',32,.82,6,9,12,.8],['Wind sea',15,.52,-6,15,88,.85],
      ['Cross sea',8,.24,52,21,-78,.72],['Short chop',3.8,.115,-29,31,116,.73]]
  }
  if(!Object.hasOwn(bands,id))throw RangeError('Unknown wave study')
  return {bandGain:1,waveLayers:readLayers(bands[id].map(([name,w,h,angle,spread,phase,crest])=>({
    name,wavelength:Math.max(.25,Math.round(w*scale*20)/20),height:Math.max(.005,Math.round(h*scale*200)/200),
    direction:(wind+angle+540)%360-180,spread,phase,crest,history:id==='storm'?.95:.74
  })),true)}
}

export function readWaveBank(text){
  const bank=JSON.parse(text)
  if(bank?.format!=='Undavell waves 1'||!Array.isArray(bank.waveLayers)||!bank.waveLayers.length||
    !Number.isFinite(bank.bandGain)||bank.bandGain<0||bank.bandGain>2)throw Error('Choose an Undavell wave file.')
  return {waveLayers:readLayers(bank.waveLayers,true),bandGain:bank.bandGain}
}
export function writeWaveBank({waveLayers,bandGain}){
  return JSON.stringify({format:'Undavell waves 1',waveLayers,bandGain},null,2)
}
export function effectEditor(sea,canvas,{make,edit,overhead,rebuild,save}){
  const state={regions:0,waveLayers:0,finishLayers:0,mode:'paintMode',radius:4,soft:.46,weight:1}
  let guide=null,raf=0,advanced=false,expanded=false,viewMask=true
  function element(tag,parent,txt='',cls=''){
    const e=make(tag,parent,txt)
    if(cls)e.className=cls
    return e
  }
  const row=parent=>element('div',parent,'','fx-row')
  function button(parent,caption,click,on){
    const b=element('button',parent,caption)
    b.type='button'
    if(on!==undefined)b.setAttribute('aria-pressed',String(on))
    b.onclick=click
    return b
  }
  function control(parent,k,value,limits,apply,label=title(k)){
    const wrap=element('div',parent,'','fx-item')
    const name=element('label',wrap,label)
    const typed=Array.isArray(limits)&&typeof limits[0]==='number'
    const picker=Array.isArray(limits)&&!typed
    const c=element(picker?'select':'input',wrap)
    c.name=k
    c.id='uv-fx-'+k
    name.htmlFor=c.id
    c.setAttribute('aria-label',label)
    if(picker){
      for(const option of limits)c.add(new Option(title(option),option))
      c.value=value
      c.onchange=()=>apply(c.value)
    }else if(typed){
      const [lo,hi,step]=limits
      const n=element('input',wrap)
      Object.assign(c,{type:'range',min:lo,max:hi,step,value})
      Object.assign(n,{type:'number',min:lo,max:hi,step,value})
      n.setAttribute('aria-label',label+' exact')
      n.inputMode='decimal'
      const paint=()=>c.style.setProperty('--v',100*(c.value-lo)/(hi-lo)+'%')
      paint()
      wrap.classList.add('fx-numeric')
      c.oninput=()=>{n.value=c.value;paint();apply(+c.value)}
      n.onchange=()=>{if(Number.isFinite(n.valueAsNumber)){c.value=n.value;c.oninput()}n.value=c.value}
      n.onkeydown=e=>{if(e.key==='Enter')n.blur()}
    }else if(typeof value==='boolean'){
      c.type='checkbox';c.checked=value;c.onchange=()=>apply(c.checked)
    }else if(/^#[a-f\d]{6}$/i.test(value)&&['low','high','bioColor','bioTail'].includes(k)){
      c.type='color';c.value=value
      const hex=element('input',wrap)
      hex.value=value;hex.maxLength=7;hex.setAttribute('aria-label',label+' hex')
      c.oninput=()=>{hex.value=c.value;apply(c.value)}
      hex.onchange=()=>{if(/^#[a-f\d]{6}$/i.test(hex.value)){c.value=hex.value;c.oninput()}hex.value=c.value}
      hex.onkeydown=e=>{if(e.key==='Enter')hex.blur()}
    }else{
      c.value=value;c.maxLength=48
      c.onchange=()=>{
        if(!c.value.trim()||k==='bioSource'&&!/^[\w.:-]+$/.test(c.value)){c.value=value;return}
        apply(c.value.trim())
      }
    }
    return c
  }
  const note=(parent,msg)=>element('small',parent,msg)
  function overlayOff(){
    cancelAnimationFrame(raf)
    guide?.detach?.();guide?.remove();guide=null
  }
  function overlay(parent,index){
    overlayOff()
    const sheet=guide=document.createElement('canvas')
    sheet.className='uv-mask'
    sheet.setAttribute('aria-label','Paint on water. Press Escape to finish.')
    const g=sheet.getContext('2d')
    const tmp=document.createElement('canvas')
    const plane=document.createElement('div')
    plane.className='uv-mask-projection'
    Object.assign(plane.style,{overflow:'hidden',pointerEvents:'none'})
    Object.assign(tmp.style,{position:'absolute',left:0,top:0,transformOrigin:'0 0',pointerEvents:'none'})
    plane.append(tmp)
    let atlas,displayBox
    let drag=null,hover=null,previous
    let key,frameKey
    function off(){if(guide===sheet)overlayOff();window.removeEventListener('keydown',key)}
    key=e=>{if(e.key==='Escape'&&guide===sheet){e.preventDefault();e.stopPropagation();off();rebuild()}}
    window.addEventListener('keydown',key,true)
    sheet.detach=()=>{plane.remove();window.removeEventListener('keydown',key,true)}
    document.body.append(plane,sheet)
    function draw(){
      if(!parent.isConnected||!parent.getClientRects().length||sheet!==guide){off();return}
      const rect=canvas.getBoundingClientRect()
      const id=JSON.stringify([sea.cameraBasis,rect.width,rect.height,hover,state.radius,viewMask])
      if(!drag&&frameKey===id&&previous===sea.settings.regions){raf=requestAnimationFrame(draw);return}
      frameKey=id
      const w=Math.round(rect.width),h=Math.round(rect.height)
      Object.assign(sheet.style,{left:rect.left+'px',top:rect.top+'px',width:w+'px',height:h+'px'})
      if(sheet.width!==w||sheet.height!==h){sheet.width=w;sheet.height=h}
      g.clearRect(0,0,w,h)
      const camera=sea.cameraBasis,{point,matrix}=mapProjection(camera,w,h)
      const layers=sea.settings.regions
      const current=layers?.[index]
      if(!current||current.locked||current.hidden){off();return}
      const hydraulic=['barrier','reservoir','jet','current','vortex'].includes(current.kind)
      if(previous!==layers){
        const visualLayers=hydraulic?readRegions(layers.filter(l=>l.kind===current.kind).map(l=>({...l,kind:'habitat'}))):layers
        previous=layers
        atlas=paintAtlas(visualLayers)
        displayBox=atlas.box
        const k=hydraulic?0:fieldKinds.indexOf(current.kind)
        const exterior=atlas.data[k%4+(k>3?atlas.size*atlas.size*4:0)]
        if(exterior>0){
          const cfg=sea.settings,[x,z,scale]=atlas.box
          const span=cfg.flume?cfg.flumeSize:cfg.area==='infinite'?Math.max(1/scale,12*camera.eye[1],100):Math.max(cfg.width,cfg.length)*1.1
          const cx=cfg.flume?cfg.flumeX:cfg.area==='infinite'?camera.eye[0]:cfg.centerX
          const cz=cfg.flume?cfg.flumeZ:cfg.area==='infinite'?camera.eye[2]:cfg.centerZ
          displayBox=[cx-span*.5,cz-span*.5,1/span]
        }
        tmp.width=tmp.height=atlas.size
        const im=tmp.getContext('2d').createImageData(tmp.width,tmp.height)
        const ch=hydraulic?0:fieldKinds.indexOf(current.kind)
        const cfg=sea.settings
        for(let i=0;i<im.data.length;i+=4){
          im.data[i]=47;im.data[i+1]=250;im.data[i+2]=218
          const u=(i/4)%atlas.size,v=Math.floor(i/(atlas.size*4))
          const step=1/(atlas.size*displayBox[2])
          const a=displayBox[0]+(u+.5)*step,b=displayBox[1]+(v+.5)*step
          const insideShape=cfg.area==='infinite'||(cfg.area==='ellipse'?Math.hypot(2*(a-cfg.centerX)/cfg.width,2*(b-cfg.centerZ)/cfg.length)<=1:Math.abs(a-cfg.centerX)*2<=cfg.width&&Math.abs(b-cfg.centerZ)*2<=cfg.length)
          const within=hydraulic||insideShape&&sea.depthAt(a,b)>0
          const U=Math.min(atlas.size-1,Math.max(0,Math.floor((a-atlas.box[0])*atlas.box[2]*atlas.size)))
          const V=Math.min(atlas.size-1,Math.max(0,Math.floor((b-atlas.box[1])*atlas.box[2]*atlas.size)))
          const idx=4*(U+atlas.size*V)+ch%4+(ch>3?im.data.length:0)
          im.data[i+3]=within?atlas.data[idx]*.58:0
        }
        tmp.getContext('2d').putImageData(im,0,0)
      }
      plane.hidden=!viewMask
      if(viewMask){
        Object.assign(plane.style,{left:rect.left+'px',top:rect.top+'px',width:w+'px',height:h+'px'})
        const [x,z,scale]=displayBox
        tmp.style.transform='matrix3d('+matrix([x,z+1/scale,x+1/scale,z],tmp.width).join(',')+')'
      }
      if(hover){
        g.strokeStyle=state.mode==='cut'?'#ffba91':'white';g.lineWidth=1.4;g.beginPath()
        for(let i=0;i<=48;i++){
          const p=point(hover[0]+state.radius*Math.cos(i*Math.PI/24),hover[1]+state.radius*Math.sin(i*Math.PI/24))
          if(p)g.lineTo(...p)
        }
        g.stroke()
      }
      if(drag){
        g.strokeStyle='#39fbe6';g.lineWidth=3;g.beginPath()
        for(const pt of drag.points){const p=point(...pt);if(p)g.lineTo(...p)}
        if(state.mode==='closed')g.closePath()
        g.stroke()
      }
      raf=requestAnimationFrame(draw)
    }
    const position=e=>{
      const b=sheet.getBoundingClientRect()
      return planeCoordinates(sea.cameraBasis,(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height)
    }
    sheet.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return
      const p=position(e)
      if(!p)return
      sheet.setPointerCapture(e.pointerId)
      drag={points:[p],id:e.pointerId}
      hover=p
    }
    sheet.onpointermove=e=>{
      hover=position(e)
      if(!hover||e.pointerId!==drag?.id)return
      const [x,z]=drag.points.at(-1)
      if(Math.hypot(hover[0]-x,hover[1]-z)>state.radius*.075)drag.points.push(hover)
    }
    sheet.onpointerup=e=>{
      if(e.pointerId!==drag?.id)return
      sheet.onpointermove(e)
      const {points}=drag;drag=null
      if(state.mode==='closed'&&points.length<3)return
      const layers=sea.settings.regions?.slice(),l=layers?.[index]
      if(!l||l.hidden||l.locked)return
      layers[index]={...l,paths:[...l.paths,{closed:state.mode==='closed',erase:state.mode==='cut',soft:state.soft,
        radius:state.radius/l.scale,weight:state.weight,points:points.map(([x,z])=>layerPoint(l,x,z,true))}]}
      try{edit({regions:layers})}catch(e){note(parent,e.message)}
    }
    sheet.onpointercancel=()=>{drag=null}
    draw()
  }
  function waveShelf(root){
    const s=sea.settings
    const tools=element('details',root)
    element('summary',tools,'Wave studies & files')
    const select=control(tools,'waveStudy','calm',['calm','crossing','storm'],()=>{},'Study')
    ;['Lake ripples','Crossing sea','Storm swell'].forEach((name,i)=>select.options[i].text=name)
    note(tools,'Apply or load to replace the bands and their strength. The background waves stay active. Use Undo to go back.')
    const bar=row(tools)
    const replace=patch=>{state.waveLayers=0;edit(patch,true)}
    button(bar,'Apply study',()=>replace(waveStudy(select.value,sea.settings)))
    button(bar,'Save bands',()=>save(writeWaveBank(sea.settings),'application/json','Undavell-waves.json')).disabled=!s.waveLayers?.length
    const file=element('input',tools)
    file.type='file';file.hidden=true;file.accept='.json';file.name='waveBank'
    button(bar,'Load bands',()=>file.click())
    const message=note(tools,'')
    message.setAttribute('role','status')
    file.onchange=async()=>{
      const f=file.files[0]
      if(!f)return
      file.value=''
      try{
        if(f.size>64000)throw Error('Choose a wave file below 64 KB.')
        const patch=readWaveBank(await f.text())
        if(root.isConnected)replace(patch)
      }catch(e){message.textContent='Could not load bands. '+e.message}
    }
    if(!s.waveLayers?.length)return
    const slider=control(root,'bandGain',s.bandGain,[0,2,.01],v=>edit({bandGain:v}),'Band strength ×')
    if(s.timeline?.enabled&&s.timeline.tracks.some(t=>t.key==='bandGain'&&!t.muted)){
      for(const input of slider.parentNode.querySelectorAll('input'))input.disabled=true
      note(root,'Mute the Band strength track to edit this value.')
    }
  }
  function stack(root,key){
    const paint=key==='regions',waves=key==='waveLayers',layers=sea.settings[key]||[]
    const slot=state[key]=Math.max(0,Math.min(layers.length-1,state[key])),item=layers[slot]
    // Slider and brush edits deliberately leave focus on the active input.
    // Structural operations must therefore read the latest immutable stack.
    const current=()=>sea.settings[key]||[]
    const commit=(items,show=true)=>edit({[key]:items.length?items:null},show)
    const update=(patch,show=false)=>commit(sea.settings[key].map((l,i)=>i===slot?{...l,...patch}:l),show)
    const change=(k,v,show=false)=>update({[k]:v},show)
    function insert(copy){
      const layers=current(),item=layers[slot]
      const next=copy?{...item,name:(item.name.slice(0,40)+' copy'),...paint&&{locked:false}}:paint?{name:'Region '+(layers.length+1)}:
        waves?{name:'Swell '+(layers.length+1),wavelength:Math.max(.5,Math.round(300/(1+layers.length*2))*.05),height:Math.round(38/(layers.length+1))*.005}:{name:'Finish '+(layers.length+1)}
      state[key]=layers.length
      commit([...layers,next])
    }
    const bar=row(root)
    const full=layers.length>=(paint?32:waves?5:12)
    button(bar,paint?'New region':waves?'New band':'New node',()=>insert(false)).disabled=full
    if(!item){note(root,paint?'Add a region to paint a local effect. The default Bioluminescence region is visible at night when Effects is enabled.':waves?'Add a band to set wavelength, amplitude, phase and direction.':'Add a node to build a finish or import an existing material group.');return}
    button(bar,'Duplicate',()=>insert(true)).disabled=full
    button(bar,'Remove',()=>commit(current().filter((_,i)=>i!==slot))).disabled=!!item.locked
    const list=element('div',root,'','fx-list')
    layers.forEach((l,i)=>button(list,(i+1)+' · '+l.name+(paint?' · '+title(l.kind):waves?' · '+l.wavelength+' m':' · '+title(l.output)),()=>{state[key]=i;rebuild()},slot===i))
    const ops=row(root)
    function move(d){const a=[...current()],[moved]=a.splice(slot,1);a.splice(slot+d,0,moved);state[key]=slot+d;commit(a)}
    button(ops,'Move up',()=>move(-1)).disabled=!slot||!!item.locked||!!layers[slot-1]?.locked
    button(ops,'Move down',()=>move(1)).disabled=slot===layers.length-1||!!item.locked||!!layers[slot+1]?.locked
    if(paint){
      button(ops,item.locked?'Unlock':'Lock',()=>change('locked',!item.locked,true))
      button(ops,item.hidden?'Show':'Hide',()=>change('hidden',!item.hidden,true))
      if(item.locked)return
    }
    const field=(k,opts,redraw=false)=>control(root,k,item[k],opts,v=>change(k,v,redraw))
    field('name',null,true)
    if(paint){
      field('kind',fieldKinds,true)
      if(item.kind==='current'||item.kind==='vortex'){
        if(item.kind==='current')control(root,'heading',item.heading,[-180,180,1],v=>change('heading',v),'Heading · °')
        control(root,'force',item.force,[-4,4,.01],v=>change('force',v),'Acceleration · m/s²')
        note(root,'Enable bounded water in Flow. Negative acceleration reverses the direction. Vortices rotate around the centre of the painted area.')
      }
      field('amount',[0,1,.01])
      field('blend',['max','add','subtract','intersect'])
      const tools=row(root)
      button(tools,'Fill',()=>update({paths:[],fill:1,inverted:false},true))
      button(tools,'Invert',()=>change('inverted',!item.inverted,true),item.inverted)
      button(tools,'Clear',()=>update({paths:[],fill:0,inverted:false},true))
      if(!item.hidden){
        const bar=row(root)
        button(bar,'Paint on water',()=>{overlay(root,slot);done.hidden=false})
        button(bar,'Top view',()=>{
          const q=sea.settings
          if(q.area==='tank'){sea.frame();sea.look({pitch:85});return}
          const ship=sea.vessel
          overhead({x:ship?.x??0,z:ship?.z??(q.scene==='cove'?42:10),pitch:86,yaw:0,altitude:q.scene==='ocean'?80:q.scene==='cove'?48:19,fov:63})
        })
        const done=button(bar,'Done',()=>{overlayOff();done.hidden=true})
        done.hidden=true
        control(root,'mode',state.mode,['paintMode','cut','closed'],v=>state.mode=v,'Brush')
        for(const [key,range,label] of [['radius',[.05,80,.05],'Radius · m'],['weight',[.01,1,.01],'Strength'],['soft',[0,1,.01],'Softness']])
          control(root,key,state[key],range,v=>state[key]=v,label)
        control(root,'preview',viewMask,null,v=>viewMask=v,'Show mask while painting')
        note(root,'Paint on water locks the camera. Drag to mark water, then press Done. Use Undo and Redo above to step through strokes.')
      }
      for(const k of ['x','z','turn','scale'])field(k,k==='turn'?[-360,360,1]:k==='scale'?[.01,100,.01]:[-500,500,.05])
      return
    }
    field('enabled')
    if(waves){
      const readout=note(root,'')
      function report(band){
        const k=2*Math.PI/band.wavelength
        const hz=Math.sqrt(sea.settings.gravity*k*Math.tanh(k*sea.settings.bedDepth))*band.rate/(2*Math.PI)
        readout.textContent='Centre '+hz.toFixed(2)+' Hz · '+(1/hz).toFixed(2)+' s per wave. Steepness smoothly limits short, tall waves.'
      }
      report(item)
      for(const [k,limits] of Object.entries(bandLimits))control(root,k,item[k],limits,v=>{
        change(k,v);report(sea.settings[key][slot])
        if(k==='wavelength')list.children[slot].textContent=(slot+1)+' · '+item.name+' · '+v+' m'
      })
      note(root,'Phase offsets the crest. Spread separates headings. Wavelength spread and energy tilt shape the two neighboring waves. Fetch and wind history set their strength.')
    }else{
      field('group',null,true);field('input',layerInputs,true);field('output',layerOutputs,true)
      const style=row(root)
      style.classList.add('fx-gradient')
      style.style.background='linear-gradient(90deg,'+item.low+','+item.high+')'
      const distort=['refraction','roughness'].includes(item.output)
      const textured=distort||['caustics','foam'].includes(item.output)||item.input==='noise'
      if(!distort){
        for(const k of ['low','high'])control(root,k,item[k],null,v=>{
          change(k,v)
          const next=sea.settings[key][slot]
          style.style.background='linear-gradient(90deg,'+next.low+','+next.high+')'
        })
      }else style.remove()
      field('invert')
      for(const [k,limits] of Object.entries(nodeLimits))if(textured||!['rate','scale'].includes(k))field(k,limits)
      const group=row(root)
      const someOn=layers.some(l=>l.group===item.group&&l.enabled)
      button(group,someOn?'Mute group':'Enable group',()=>commit(current().map(l=>l.group===item.group?{...l,enabled:!someOn}:l)))
      button(group,'Save group',()=>save(JSON.stringify({finishLayers:current().filter(l=>l.group===item.group)},null,2),'application/json','Undavell-finish.json'))
      const file=element('input',group);file.type='file';file.hidden=true;file.accept='.json'
      button(group,'Load group',()=>file.click())
      file.onchange=async()=>{
        try{
          const f=file.files[0]
          file.value=''
          if(!f)return
          if(f.size>64000)throw Error('Choose a group file below 64 KB.')
          const nodes=readLayers(JSON.parse(await f.text()).finishLayers,false)
          if(!root.isConnected)return
          const layers=current()
          if(!nodes?.length||nodes.length+layers.length>12)throw Error('Choose a group that fits the twelve node limit.')
          state[key]=layers.length
          commit([...layers,...nodes])
        }catch(e){note(root,'Could not load group. '+e.message)}
      }
      note(root,'Nodes apply in order. Use a Material input region for a localized finish. Noise and caustics add texture samples.')
    }
  }
  function flowPanel(root,only){
    const s=sea.settings
    const add=k=>{
      const c=control(root,k,s[k],flumeRanges[k],v=>edit({[k]:v},k==='flume'||k==='flumeHead'&&!!v!==!!sea.settings.flumeHead),flowTitles[k])
      if(s.timeline?.enabled&&s.timeline.tracks.some(t=>t.key===k&&!t.muted)){
        for(const input of c.parentNode.querySelectorAll('input'))input.disabled=true
        note(root,'Mute the animation track to edit this setting.')
      }
      return c
    }
    if(only)return add(only).parentNode
    element('h3',root,'Bounded water')
    note(root,'Choose a study to replace the water bounds and scene with a 64 × 64 simulation. Undo restores the previous setup. Use a host environment for solid banks.')
    const examples=element('div',root,'','fx-grid')
    function start(name,patch){
      button(examples,name,()=>{
        edit({...flumeDefaults,mode:'included',flume:true,area:'infinite',boat:false,land:false,followBoat:false,
          height:.02,ripples:.34,underwater:false,flumeLoop:12,zoneDrift:1,depthPaint:null,regions:null,shelf:false,
          flumeHead:0,flumeLink:1,...patch},true)
        overhead({x:0,z:-9,pitch:36,altitude:16,yaw:0,fov:62})
      })
    }
    start('Two lakes',{flumeHead:1.1,flumeLink:0})
    start('Open the gates',{flumeHead:1.2,flumeLink:.24})
    start('Pour and drain',{flumeDepth:.19,flumeFill:3.5,flumeDrain:.6,flumeDrop:4.1,flumeVortex:.9})
    start('Curling breaker',{flumeSlope:.46,flumePulse:1.07,flumeCurl:.92,flumeBreak:.84})
    start('Spill channel',{flumeDepth:0,flumeFill:5,flumeDrop:3.5,flumeLoop:24,regions:[
      {name:'Channel walls',kind:'barrier',inverted:true,paths:[{points:[[-7,12]],radius:3.5,soft:.1},{points:[[-7,12],[1,12],[5,8],[10,9]],radius:1.6,soft:.15}]}]})
    start('Island current',{flumeVortex:2.25,flumePulse:.86,regions:[{name:'Island',kind:'barrier',paths:[{points:[[1,13]],radius:3}]}]})
    add('flume')
    if(!s.flume)return
    if(s.flumeFill&&(!s.regions?.some(l=>l.kind==='jet'&&!l.hidden))&&(Math.abs(s.flumeSourceX-s.flumeX)>=s.flumeSize*.5||Math.abs(s.flumeSourceZ-s.flumeZ)>=s.flumeSize*.5))note(root,'Move the inlet inside the basin for water to enter.')
    const actions=row(root)
    button(actions,'Reset volume',()=>sea.resetVolume())
    button(actions,'View basin',()=>overhead({x:s.flumeX,z:s.flumeZ-s.flumeSize*.89,altitude:s.flumeSize*.69,pitch:38,fov:64,yaw:0}))
    const live=note(root,'')
    function info(){
      if(!root.isConnected)return
      const stats=sea.volumeBalance
      if(stats)live.textContent=stats.volume.toFixed(2)+' m³  ·  in '+stats.added.toFixed(2)+'  ·  out '+stats.removed.toFixed(2)+'  ·  balance error '+stats.error.toExponential(1)+' m³'
      setTimeout(info,450)
    }
    setTimeout(info,0)
    const tips=note(root,'Move the gate while the water runs. Size, starting depth, head, slope and painted boundaries restart the basin. Use Layers → Regions for reservoirs, barriers and inlet jets.')
    tips.style.color='var(--aqua)'
    const reservoir=s.regions?.some(l=>l.kind==='reservoir'&&!l.hidden)
    const jets=s.regions?.some(l=>l.kind==='jet'&&!l.hidden)
    for(const k of Object.keys(flumeRanges)){
      if(k==='flumeLink'&&(!s.flumeHead||reservoir))continue
      if(k==='flumeDepth'&&(s.depthPaint||s.shelf))continue
      if(jets&&['flumeSourceX','flumeSourceZ','flumeDrop'].includes(k))continue
      add(k)
    }
    note(root,'The falling jet and curling lip are animated sheets. The mass solver tracks water beneath them. The simulation restarts at the loop boundary. A bake stores the depth and height sequence, without spray or lighting.')
    const status=note(root,'')
    const bake=button(root,'Bake volume · 12 fps',async()=>{
      bake.disabled=true
      try{
        const src=sea.settings
        const out=await bakeFlume(src,(a,b)=>{status.textContent='Baking '+a+' / '+b})
        save(out,'application/octet-stream','undavell-volume.uvf')
        status.textContent='Saved '+(out.byteLength/1048576).toFixed(2)+' MiB. Read with readVolume().'
      }catch(e){status.textContent=e.message}finally{bake.disabled=false}
    })
  }
  function readings(root){
    const pane=element('details',root)
    element('summary',pane,'Wave measurements & cost')
    const text=note(pane,'')
    const budget=note(pane,'')
    const passes=note(pane,'')
    const breakdown=note(pane,'')
    const bands=element('small',pane)
    const saved=note(pane,'')
    let timer=0,gpu=false,tracking
    const output=note(pane,'')
    output.setAttribute('aria-live','polite')
    const sample=button(pane,'Measure 10 seconds',async()=>{
      if(tracking){tracking.abort();return}
      const controller=tracking=new AbortController()
      sample.textContent='Cancel measurement'
      output.textContent='Measuring playback at the current resolution…'
      // Measure ordinary playback, without timing each pass on the GPU.
      sea.profile(false)
      try{
        const r=await sea.measurePlayback(10,controller.signal)
        output.textContent=r.width+' × '+r.height+' · '+r.quality+' · '+r.fps.toFixed(1)+' FPS · '+
          r.medianMs.toFixed(1)+' ms median · '+r.p95Ms.toFixed(1)+' ms p95 · '+r.worstMs.toFixed(1)+' ms slowest'
      }catch(error){output.textContent=error.message}
      finally{
        tracking=null
        sample.textContent='Measure 10 seconds'
        if(pane.open&&pane.isConnected){gpu=sea.profile(true);update()}
      }
    })
    button(pane,'Store baseline',()=>{
      const {gpuMs,textureBytes}=sea.diagnostics()
      state.cost={gpuMs,bytes:Object.values(textureBytes).reduce((a,b)=>a+b,0),...sea.stats}
      update()
    })
    note(pane,'Store a baseline, then change one effect at the same view and quality. Each pass groups effects drawn together. Memory estimates cover the listed textures only.')
    function update(){
      clearTimeout(timer)
      if(!pane.isConnected||!pane.open){
        tracking?.abort()
        if(state.profilePane===pane){sea.profile(false);state.profilePane=null}
        return
      }
      const d=sea.diagnostics(),s=sea.stats
      const mem=Object.values(d.textureBytes).reduce((a,b)=>a+b,0)
      text.textContent='Gerstner height ≈ '+d.significantHeight.toFixed(2)+' m · RMS slope '+d.rmsSlope.toFixed(3)+' · fold margin '+(100*d.foldMargin).toFixed(1)+'%'+(d.fft?' + FFT':'')
      budget.textContent=s.width+' × '+s.height+' · '+s.fps+' FPS · '+(tracking?'Measuring playback':d.gpuMs!=null?d.gpuMs.toFixed(2)+' ms GPU':gpu?'Waiting for GPU timer':'GPU timer unavailable')+
        ' · '+(mem/1024).toFixed(0)+' KiB · '+d.lightParcels+' light parcels'
      const names={paint:'Paint',light:'Glow',hydraulic:'Flow',aerial:'Aerial',setup:'Setup',shadows:'Shadows',
        window:'View up',dive:'Dive',reflection:'Reflection',scenery:'Scenery',surface:'Surface',sky:'Sky',
        sheets:'Sheets',glass:'Glass',particles:'Particles',waterline:'Waterline',bloom:'Bloom',depth:'Depth',trails:'Wake',spectrum:'FFT'}
      const timing=Object.entries(d.gpuPassMs||d.submissionMs||{}).sort((a,b)=>b[1]-a[1])
      passes.textContent=tracking?'Pass timers paused for measurement.':timing.length?(d.gpuPassMs?'GPU passes':'CPU submission')+' · '+timing.map(([k,v])=>
        (names[k]||k)+' '+v.toFixed(2)+' ms').join(' · '):'Play to measure each pass.'
      breakdown.textContent=Object.entries(d.textureBytes).map(([key,n])=>
        (names[key]||key)+' '+(n>=1048576?(n/1048576).toFixed(2)+' MiB':Math.round(n/1024)+' KiB')
      ).join(' · ')||'No extra effect textures allocated.'
      if(d.geometry)breakdown.textContent+=' · '+d.geometry.calls+' draws · '+d.geometry.triangles.toLocaleString()+' triangles · '+d.geometry.points.toLocaleString()+' points'
      const ref=state.cost
      if(ref)saved.textContent=ref.width!==s.width||ref.height!==s.height||ref.quality!==s.quality?'Resolution or tier changed. Store a new baseline.':
        'Change since baseline · '+((mem-ref.bytes)/1024).toFixed(0)+' KiB'+(s.fps&&ref.fps?' · '+(s.fps-ref.fps).toFixed(0)+' FPS':'')+(d.gpuMs!=null&&ref.gpuMs!=null?' · '+(d.gpuMs-ref.gpuMs).toFixed(2)+' ms GPU':'')
      bands.textContent='Strongest carriers · '+d.bands.sort((a,b)=>b.variance-a.variance).slice(0,5).map(b=>b.wavelength.toFixed(1)+' m / '+b.frequency.toFixed(2)+' Hz / '+Math.round(b.direction)+'°').join(' · ')
      timer=setTimeout(update,500)
    }
    pane.ontoggle=()=>{
      if(pane.open&&pane.isConnected){state.profilePane=pane;gpu=sea.profile(true)}
      update()
    }
  }
  function mount(fields,name,only){
    const root=element('div',fields,'','fx-editor')
    const s=sea.settings
    if(name==='Flow')return flowPanel(root,only)
    // Only request a variant once the user has settled on this editor.
    // Search indexing, closed panels and quickly passing tabs do no work.
    if(!only){
      const effect=name==='Effects'?'glow':state.stack==='finishLayers'?'material':null
      if(effect)setTimeout(()=>{
        if(root.isConnected&&root.getClientRects().length)sea.preloadEffect(effect)
      },300)
    }
    if(name==='Layers'){
      readings(root)
      const key=state.stack||'waveLayers'
      const menu=row(root)
      for(const [id,caption] of [['waveLayers','Wave bands'],['finishLayers','Material nodes'],['regions','Regions']])
        button(menu,caption,()=>{state.stack=id;rebuild()},key===id).name='stack-'+id
      if(key==='waveLayers')note(root,'Bands replace three wave components each. Longest first works best. The boat and underwater surface sample the same waves.')
      if(key==='waveLayers')waveShelf(root)
      stack(root,key)
      return
    }
    const add=(k,p=root)=>{
      const c=control(p,k,s[k],bioChoices[k]||bioRanges[k],v=>edit({[k]:v,...k==='bioContinuous'&&v&&!s.bioFloor?{bioFloor:.18}:{}},!!bioChoices[k]||typeof v==='boolean'))
      const locked=s.timeline?.enabled&&s.timeline.tracks.some(t=>t.key===k&&!t.muted)
      if(locked){for(const input of c.parentNode.querySelectorAll('input,select'))input.disabled=true;note(p,'Mute the animation track to edit this setting.')}
      return c
    }
    if(only)return add(only).parentNode
    element('h3',root,'Bioluminescence')
    add('bioEnabled')
    const quick=element('div',root,'','fx-grid')
    function start(caption,area,all=false,background=false){
      button(quick,caption,()=>{
        const patch={bioEnabled:true,bioSource:'boat',bioArea:area,bioBoat:true,bioTouch:all,bioObject:all,bioSwimmer:all,bioCrest:all,
          bioRain:false,bioSwell:false,bioContinuous:background,bioFloor:background?.24:0,bioContain:true,wakeGlow:0}
        if(area==='paint'){expanded=true;state.regions=s.regions?.findIndex(l=>l.kind==='habitat')??-1;if(state.regions<0&&s.regions?.length===32){note(root,'Change a region to Habitat or remove a layer before painting.');return}if(state.regions<0){state.regions=s.regions?.length||0;patch.regions=[...(s.regions||[]),{name:'Bay'}]}}
        edit(patch,true)
      })
    }
    start('Paint a glowing bay','paint',true);start('Glowing boat wake','follow')
    start('Whole-water bloom','whole',true);start('Boat inside region','paint')
    if(!s.bioEnabled){note(root,'Pick a starting point or enable to resume your settings. The classic wake remains in Boat.');return}
    if(s.hour>=6&&s.hour<18&&s.bioLight!=='always')note(root,'Daylight suppresses natural glow. Try 22:00 or choose Always.')
    add('bioArea')
    if(s.bioArea==='paint'){
      button(root,expanded?'Close region tools':'Edit regions',()=>{expanded=!expanded;rebuild()})
      if(expanded)stack(root,'regions')
      add('bioContain')
    }
    add('bioDemo')
    if(s.bioDemo)note(root,s.scene==='cove'?'The sailboat follows a loop around the bay. Turn off to restore its mooring.':'A moving emitter traces a loop in the water. Turn off to use your own boat.')
    if(s.bioArea==='follow')add('bioRadius')
    add('bioSource')
    note(root,'Use boat for the Studio vessel or a registered host ID. Use swimmer to follow the camera.')
    const triggers=element('div',root,'','fx-grid')
    for(const k of ['bioBoat','bioObject','bioSwimmer','bioTouch','bioRain','bioCrest','bioContinuous','bioSwell'])add(k,triggers)
    if(s.bioContinuous)add('bioFloor')
    for(const k of ['bioStyle','bioLight'])add(k)
    if(s.bioLight==='schedule'){add('bioOn');add('bioOff');note(root,'Times wrap past midnight. Equal start and end hours keep light on throughout the day.')}
    add('bioColor')
    button(root,'Restore blue-cyan',()=>edit({bioColor:bioDefaults.bioColor,bioTail:bioDefaults.bioTail},true))
    add('bioGradient')
    if(s.bioGradient)add('bioTail')
    add('bioGain');add('bioFade')
    const details=element('details',root)
    element('summary',details,'Advanced')
    details.open=advanced;details.ontoggle=()=>{if(details.isConnected)advanced=details.open}
    const style=s.bioStyle==='auto'?s.style:s.bioStyle
    for(const k of ['bioSensitivity','bioMinSpeed','bioAttack','bioDrift','bioNoise','bioDensity','bioScale','bioSeed','bioProp','bioHull','bioArms','bioEdge','bioBubbles','bioDepth','bioHalo','bioLimit','bioWidth','bioCurve','bioTempo',
      ...(['anime','game'].includes(style)?['bioSteps']:[]),...(style==='game'&&s.gamePixel?['bioPixel']:[]),...(style==='anime'?['bioSoft']:[]),'bioSpill'])add(k,details)
    note(details,'Three.js export only. Adds a local point light for nearby light-sensitive materials. Studio previews water emission.')
  }
  function jump(key){
    if(!key.startsWith('stack-'))return
    state.stack=key.slice(6)
  }
  function explain(fields,key){
    const hint=!key?'':key.startsWith('flume')?(!sea.settings.flume?'Enable bounded water to edit this setting.':
      key==='flumeLink'?'Use a nonzero reservoir head and remove painted reservoirs to use a straight gate.':
      key==='flumeDepth'?'The active shelf or painted depth sets the basin floor.':'Painted jets replace the point inlet.'):
      !sea.settings.bioEnabled?'Enable bioluminescence or pick a starting point to edit this setting.':
      key==='bioRadius'?'Choose Follow boat / ID for a moving area.':
      key==='bioContain'?'Choose Painted regions to contain the light.':
      key==='bioTail'?'Enable Trail gradient to set the fading color.':
      key==='bioFloor'?'Enable Background glow to set its strength.':
      ['bioOn','bioOff'].includes(key)?'Choose Time window under Visibility.':
      key==='bioPixel'?'Choose Game and the Pixel Tide finish for pixel size.':
      key==='bioSteps'?'Choose Game or Anime for stepped lighting.':'Choose Anime for edge softness.'
    const p=note(fields,hint)
    fields.prepend(p)
    p.tabIndex=-1;p.focus()
  }
  return {mount,jump,explain,close:overlayOff,flowSearch:()=>Object.entries(flowTitles).map(([k,v])=>['Flow',v,k]),search:()=>Object.entries(effectNames).map(([k,v])=>['Effects',v,k])}
}

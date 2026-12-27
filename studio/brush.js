import {depthFiles} from './depth-files.js'

// A stroke is a swept disc in world metres. Keep the strongest influence
// at each sample so a slow pointer and a fast pointer get the same result.
// All changes, including smoothing, read from the start of the stroke.
export function depthStroke(map,{tool,radius,feather,strength,depth,base}){
  const {width:w,height:h,bounds:[x,z,right,far],data}=map
  const dx=(right-x)/(w-1),dz=(far-z)/(h-1)
  const original=data.slice(),coverage=new Float32Array(data.length)
  let previous
  function blur(i,j){
    let total=0,weight=0
    for(let a=Math.max(0,j-1);a<=Math.min(h-1,j+1);a++){
      for(let b=Math.max(0,i-1);b<=Math.min(w-1,i+1);b++){
        const k=(a===j?2:1)*(b===i?2:1)
        total+=original[a*w+b]*k
        weight+=k
      }
    }
    return total/weight
  }
  return (u,v)=>{
    const [a,b]=previous||[u,v]
    previous=[u,v]
    const vx=u-a,vz=v-b,squared=vx*vx+vz*vz
    const i0=Math.max(0,Math.ceil((Math.min(a,u)-radius-x)/dx))
    const j0=Math.max(0,Math.ceil((Math.min(b,v)-radius-z)/dz))
    const i1=Math.min(w-1,Math.floor((Math.max(a,u)+radius-x)/dx))
    const j1=Math.min(h-1,Math.floor((Math.max(b,v)+radius-z)/dz))
    let changed=false
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const px=x+i*dx-a,pz=z+j*dz-b
      const t=squared?Math.min(1,Math.max(0,(px*vx+pz*vz)/squared)):0
      const d=Math.hypot(px-vx*t,pz-vz*t)/radius
      if(d>1)continue
      const f=feather?Math.min(1,(1-d)/feather):1
      const k=j*w+i,alpha=Math.fround(f*f*(3-2*f)*(tool==='dry'?1:strength))
      if(alpha<=coverage[k])continue
      coverage[k]=alpha
      const old=original[k]
      const target=tool==='dry'?0:tool==='smooth'?blur(i,j):tool==='restore'?base:
        tool==='raise'?Math.min(old,Math.max(.01,old-depth)):tool==='lower'?Math.max(old,Math.min(240,old+depth)):depth
      const next=Math.fround(old+(target-old)*alpha)
      if(next!==data[k]){data[k]=next;changed=true}
    }
    return changed
  }
}

// Starters provide editable samples rather than a separate rendering path.
export function depthTemplate(kind,bounds,base,read){
  const width=96,height=64,data=new Float32Array(width*height)
  const [x,z,right,far]=bounds
  function ramp(a,b,t){
    const f=Math.min(1,Math.max(0,(t-a)/(b-a)))
    return f*f*(3-2*f)
  }
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const u=i/(width-1),v=j/(height-1)
    const rim=ramp(0,.115,Math.min(u,v,1-u,1-v))
    let d=base
    if(kind==='channel'){
      const axis=.5+.19*Math.sin(6.28*v+.35)+.04*Math.sin(15*v)
      d=.24+(Math.max(base,8)-.24)*(1-ramp(.054,.215,Math.abs(u-axis)))
    }else if(kind==='reef'){
      // An eroded outer bar, a cut through the lagoon and satellite shoals.
      // Each is a soft elevation field. Painting the result has no live cost.
      const a=(u-.5)*(right-x)/(far-z),b=v-.5
      const px=a+.024*Math.cos(16*b+9*a)+.009*Math.sin(42*b-19*a)
      const pz=b+.037*Math.sin(9*a+12*b)+.008*Math.cos(36*a+27*b)
      const r=Math.hypot(px*.80,pz*1.13)
      const gap=ramp(-.255,-.046,pz+.36*px)+.64*ramp(.145,.278,Math.abs(px))
      const arc=ramp(.055,.154,r)*(1-ramp(.20,.35,r))*Math.min(1,gap)
      const knoll=(cx,cz,size)=>1-ramp(.04*size,size,Math.hypot(px-cx,(pz-cz)*1.18))
      const rise=Math.max(arc,knoll(.05,.073,.172),knoll(-.19,-.16,.148),
        knoll(.365,-.124,.112)*.89,knoll(-.374,.036,.108)*.82,knoll(.127,-.172,.063)*.94)
      const relief=.17+.29*Math.pow(Math.sin(24*px-19*pz+.66*Math.sin(pz*46)),2)+.21*Math.cos(11*px+16*pz)**2
      // A broad submerged apron keeps the shelf distinct from deep ocean.
      const apron=.56*(1-ramp(.14,.42,r))
      const column=relief+(Math.max(3,base)-relief)*(1-rise)**1.48*(1-apron)
      // Keep a shoal at the map origin for checking the dive boundary.
      d=.14+(column-.14)*ramp(.019,.088,Math.hypot(a+.38*b,.91*b))
    }else if(kind==='island'){
      const r=Math.hypot((u-.5)*1.48,v-.5)+.019*Math.sin(23*u+11*v)+.027*Math.cos(15*v-7*u)
      const low=0
      d=low+(.65-low)*ramp(.132,.22,r)+(Math.max(3,base)-.65)*ramp(.22,.41,r)
    }else if(kind==='beach'){
      d=.1+(Math.max(4,base)-.1)*ramp(.16,.85,v+.046*Math.sin(u*16)+.092*Math.sin(u*6))
    }
    data[j*width+i]=kind==='existing'?read(x+u*(right-x),z+v*(far-z)):base+(d-base)*rim
  }
  return {width,height,bounds:[...bounds],data}
}

export function depthBrush(root,sea,onCommit=()=>{},onFrame=view=>sea.look(view),openViewport,channel){
  root.classList.add('depth-brush')
  const add=(tag,parent,text,cls)=>{
    const el=document.createElement(tag)
    if(cls)el.className=cls
    if(text)el.textContent=text
    parent.append(el)
    return el
  }
  const button=(parent,label,action,hint)=>{
    const b=add('button',parent,label)
    b.type='button'
    b.onclick=action
    if(hint)b.title=hint
    return b
  }
  const clone=m=>m&&{width:m.width,height:m.height,bounds:[...m.bounds],data:m.data.slice()}
  const limit=(a,b,n)=>Math.min(b,Math.max(a,n))
  const history=[],future=[],modes={}
  let map=null,background,tool='set',stroke,pointer,dirty=false,raf=0,customBounds=false
  const top=add('div',root,'','brush-row')
  const status=add('strong',top)
  if(channel)button(root,'Shape a channel',channel,'Draw a path with depth, width and current').className='open-channel'
  if(openViewport)button(root,'Paint on water',()=>openViewport(viewport),'Sculpt this depth map in the full preview').className='paint-in-place'
  button(top,'View from above',()=>{
    const [left,near,right,far]=current().bounds
    const lens=sea.cameraBasis?.lens
    const aspect=lens?lens[0]/lens[1]:window.innerWidth/window.innerHeight
    const altitude=Math.min(320,Math.max(2,(far-near)*1.18,(right-left)*.94/Math.max(.65,aspect)))
    onFrame({yaw:0,pitch:75,x:(left+right)/2,z:(near+far)/2-altitude*.268,altitude,fov:59})
  },'Center the camera on this map, looking toward +Z')
  const presets=add('div',root,'','brush-row')
  const select=add('select',presets)
  select.setAttribute('aria-label','Start a depth map')
  for(const [key,label] of Object.entries({'':'Start from…',reef:'Reef',channel:'Channel',beach:'Beach',island:'Dry island',flat:'Flat'})){
    const option=add('option',select,label)
    option.value=key
    option.disabled=!key
  }
  select.value=''
  select.onchange=()=>{
    if(!select.value)return
    const next=depthTemplate(select.value,current().bounds,sea.settings.depth)
    select.value=''
    commit(next)
  }
  const undo=button(presets,'Undo',()=>restore(history,future),'Undo a map edit')
  const redo=button(presets,'Redo',()=>restore(future,history),'Redo a map edit')
  const clear=button(presets,'Clear',()=>commit(null),'Remove the map and return to the water settings')
  const board=add('canvas',root)
  board.width=720
  board.height=480
  board.tabIndex=0
  board.setAttribute('aria-label','Paint optical water depth. Right increases X, up increases Z. Use arrows to move and Space to paint.')
  const ctx=board.getContext('2d')
  const raster=document.createElement('canvas'),pixels=raster.getContext('2d')
  const foot=add('div',root,'','brush-row')
  const legend=add('div',foot,'','brush-legend')
  add('span',legend,'Dry')
  add('span',legend,'Shallow')
  add('span',legend,'Deep')
  const readout=add('span',foot,'','brush-readout')
  const tools=add('div',root,'','brush-tools')
  for(const [key,label,tip] of [
    ['set','Set depth','Paint toward a depth in metres'],
    ['raise','Shallower','Reduce water depth by a fixed amount'],
    ['lower','Deeper','Increase water depth by a fixed amount'],
    ['smooth','Smooth','Blend neighboring depths'],
    ['dry','Dry cutout','Remove water. Provide the dry terrain in your scene.'],
    ['restore','Restore','Return to the base optical depth']
  ])modes[key]=button(tools,label,()=>{tool=key;update()},tip)
  const adjustable=(label,min,max,step,start,unit)=>{
    const line=add('div',root,'','brush-slider')
    const caption=add('span',line,label),amount=add('span',line,'','brush-amount')
    const value=add('input',amount)
    value.type='number'
    value.inputMode='decimal'
    add('span',amount,unit.trim())
    const range=add('input',line)
    Object.assign(range,{type:'range',min,max,step,value:start})
    const show=()=>{
      const n=range.valueAsNumber
      value.value=n
      value.min=range.min
      value.max=range.max
      value.step=range.step
      range.style.setProperty('--v',100*(n-range.min)/(range.max-range.min)+'%')
      range.setAttribute('aria-label',caption.textContent)
      range.setAttribute('aria-valuetext',n+unit)
      value.setAttribute('aria-label',caption.textContent+' value ('+unit.trim()+')')
    }
    range.oninput=()=>{show();draw()}
    value.onfocus=()=>value.select()
    value.onkeydown=e=>{
      if(e.key==='Escape'){e.stopPropagation();show();value.blur()}
      if(e.key==='Enter')value.blur()
    }
    value.onchange=()=>{
      if(Number.isFinite(value.valueAsNumber))range.value=value.valueAsNumber
      show()
      draw()
    }
    show()
    return {line,range,caption,show,get value(){return range.valueAsNumber}}
  }
  const depth=adjustable('Target depth',.05,24,.05,.5,' m')
  const radius=adjustable('Radius',.1,40,.1,3,' m')
  const strength=adjustable('Strength',1,100,1,100,'%')
  const feather=adjustable('Soft edge',0,100,1,60,'%')
  const updateFiles=depthFiles(root,{current,commit,add,button})
  const info=add('details',root)
  const summary=add('summary',info)
  const inputs=add('div',info,'','brush-bounds')
  const coords=['Center X','Center Z','Width','Length'].map((name,i)=>{
    const label=add('label',inputs,name+' (m)')
    const n=add('input',label)
    Object.assign(n,{type:'number',min:i<2?-100000:1,max:i<2?100000:2000,step:'any'})
    n.onchange=()=>{
      if(!n.value||!n.validity.valid){update();return}
      const [x,z,w,l]=coords.map(el=>el.valueAsNumber)
      const bounds=[x-w/2,z-l/2,x+w/2,z+l/2]
      if(map)commit({...map,bounds})
      else{customBounds=true;seed(bounds);update()}
    }
    n.onkeydown=e=>{if(e.key==='Enter')n.blur()}
    return n
  })
  button(info,'Fit to scene',()=>{
    if(map)commit({...map,bounds:defaultBounds()})
    else{customBounds=false;seed();update()}
  })
  add('small',root,'Drag to paint water depth in metres. Dry cutout removes water where your project supplies land. Painting replaces the depth shelf or basin. For diving and object contact, enable Depth map drives seabed in Shore.')

  function defaultBounds(){
    const s=sea.settings
    if(s.area!=='infinite')return [s.centerX-s.width/2,s.centerZ-s.length/2,s.centerX+s.width/2,s.centerZ+s.length/2]
    if(s.scene==='ocean')return [-48,-2,48,62]
    return s.scene==='oasis'?[-21,-6,21,22]:[-24,-3,24,29]
  }
  function current(){return stroke?.next||map||background}
  function seed(bounds=defaultBounds()){
    background=depthTemplate('existing',bounds,sea.settings.depth,(x,z)=>sea.depthAt(x,z))
  }
  function setMap(next){
    sea.setDepthMap(next)
    map=next
    pointer=null
    if(!map){customBounds=false;seed()}
    update()
  }
  function commit(next){
    history.push(map)
    if(history.length>16)history.shift()
    future.length=0
    setMap(next)
    onCommit()
  }
  function restore(from,to){
    if(!from.length)return
    to.push(map)
    setMap(from.pop())
    onCommit()
  }
  function update(){
    updateFiles()
    const {bounds:[x,z,right,far],width,height}=current()
    const w=right-x,l=far-z
    const round=n=>+n.toFixed(3)
    status.textContent=map?'Painted depth':'Paint depth'
    clear.disabled=!map
    undo.disabled=!history.length
    redo.disabled=!future.length
    for(const [key,b] of Object.entries(modes))b.setAttribute('aria-pressed',String(tool===key))
    depth.line.hidden=!['set','raise','lower'].includes(tool)
    depth.caption.textContent=tool==='set'?'Target depth':'Change per stroke'
    depth.show()
    strength.line.hidden=tool==='dry'
    const unit=Math.max(w/(width-1),l/(height-1))
    radius.range.min=Math.max(.1,Math.ceil(unit*10)/10)
    radius.range.max=Math.max(1,Math.ceil(Math.max(w,l)*10)/10,Number(radius.range.min))
    radius.show()
    summary.textContent='Map bounds · '+round(w)+' × '+round(l)+' m'
    const values=[x+w/2,z+l/2,w,l]
    for(let i=0;i<4;i++)coords[i].value=round(values[i])
    paintMap()
  }
  function paintMap(){
    const {width,height,data}=current()
    if(raster.width!==width)raster.width=width
    if(raster.height!==height)raster.height=height
    const image=pixels.createImageData(width,height)
    for(let j=0;j<height;j++)for(let i=0;i<width;i++){
      const d=data[j*width+i]
      const a=1/(1+d*.54),b=1/(1+d*.21)
      const k=4*((height-1-j)*width+i)
      image.data[k]=d?8+114*a*a:250
      image.data[k+1]=d?35+208*a:194
      image.data[k+2]=d?75+151*b:128
      image.data[k+3]=255
    }
    pixels.putImageData(image,0,0)
    draw()
  }
  function draw(){
    const {width,height,bounds:[x,z,right,far],data}=current()
    const w=board.width,h=board.height
    ctx.drawImage(raster,0,0,w,h)
    ctx.lineWidth=1
    ctx.strokeStyle='#e9feff28'
    ctx.beginPath()
    for(let i=1;i<8;i++){ctx.moveTo(w*i/8,0);ctx.lineTo(w*i/8,h)}
    for(let j=1;j<6;j++){ctx.moveTo(0,h*j/6);ctx.lineTo(w,h*j/6)}
    ctx.stroke()
    readout.textContent='↑ +Z    → +X'
    if(!pointer)return
    const [u,v]=pointer,px=u*w,py=(1-v)*h
    const d=data[Math.round(v*(height-1))*width+Math.round(u*(width-1))]
    readout.textContent=d?+d.toFixed(2)+' m':'Dry'
    const rx=radius.value*w/(right-x),ry=radius.value*h/(far-z)
    ctx.beginPath()
    ctx.ellipse(px,py,rx,ry,0,0,2*Math.PI)
    ctx.fillStyle='#e2ffff22'
    ctx.fill()
    ctx.strokeStyle='#002031aa'
    ctx.lineWidth=6
    ctx.stroke()
    ctx.strokeStyle='white'
    ctx.lineWidth=3
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(px,py,4,0,2*Math.PI)
    ctx.fillStyle='white'
    ctx.fill()
  }
  function begin(id,action=tool){
    const next=clone(current())
    stroke={id,next,changed:false,apply:depthStroke(next,{tool:action,radius:radius.value,feather:feather.value/100,
      strength:strength.value/100,depth:depth.value,base:sea.settings.depth})}
  }
  function dab(){
    const [u,v]=pointer,[x,z,right,far]=stroke.next.bounds
    if(stroke.apply(x+u*(right-x),z+v*(far-z))){
      dirty=true
      stroke.changed=true
    }
  }
  function flush(){
    raf=0
    if(stroke&&dirty){dirty=false;sea.setDepthMap(stroke.next);paintMap()}
    else draw()
  }
  function finish(cancel=false){
    if(!stroke)return
    if(raf)cancelAnimationFrame(raf)
    raf=0
    dirty=false
    const {next,changed}=stroke
    stroke=null
    if(changed&&!cancel)commit(next)
    else if(changed)setMap(map)
  }
  function move(e){
    if(stroke&&stroke.id!==e.pointerId)return
    const rect=board.getBoundingClientRect()
    pointer=[limit(0,1,(e.clientX-rect.left)/rect.width),limit(0,1,1-(e.clientY-rect.top)/rect.height)]
    if(stroke)dab()
    if(!raf)raf=requestAnimationFrame(flush)
  }
  board.onpointerdown=e=>{
    if(stroke||e.button!==0||e.isPrimary===false)return
    board.setPointerCapture(e.pointerId)
    begin(e.pointerId)
    move(e)
  }
  board.onpointermove=move
  board.onpointerup=e=>{if(e.pointerId===stroke?.id){move(e);finish()}}
  board.onpointercancel=board.onlostpointercapture=e=>{if(e.pointerId===stroke?.id)finish(true)}
  board.onpointerleave=()=>{if(!stroke){pointer=null;draw()}}
  board.onkeydown=e=>{
    if(stroke){
      if(e.key==='Escape'){e.stopPropagation();finish(true)}
      return
    }
    const delta={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key]
    if(!delta&&e.key!==' '&&e.key!=='Enter')return
    e.preventDefault()
    e.stopPropagation()
    pointer??=[.5,.5]
    if(delta){
      const grid=current(),step=e.shiftKey?5:1
      pointer=[limit(0,1,pointer[0]+delta[0]*step/(grid.width-1)),limit(0,1,pointer[1]+delta[1]*step/(grid.height-1))]
    }else{
      const keep=pointer
      begin(-1)
      dab()
      finish()
      pointer=keep
    }
    draw()
  }
  // The map and viewport share one source grid, one set of settings and
  // one stroke history. Never start a second stroke on another surface.
  const viewport={
    get bounds(){return current().bounds},
    get grid(){return current()},
    get radius(){return radius.value},
    get tool(){return tool},
    get softness(){return feather.value/100},
    controls:[tools,depth.line,radius.line,strength.line,feather.line],
    raster,undo,redo,
    sample(value){
      if(value<.05)tool='dry'
      else{
        tool='set'
        depth.range.max=Math.max(24,Math.ceil(value))
        depth.range.value=value
      }
      update()
    },
    size(factor){
      const r=radius.range
      r.value=radius.value+(factor<1?-1:1)*Math.max(.1,Math.abs(1-factor)*radius.value)
      radius.show()
      draw()
    },
    start(smooth){if(!stroke)begin(-2,smooth?'smooth':tool)},
    mark(u,v){
      if(stroke?.id!==-2)return
      pointer=[limit(0,1,u),limit(0,1,v)]
      dab()
      if(!raf)raf=requestAnimationFrame(flush)
    },
    end(cancel=false){if(stroke?.id===-2)finish(cancel)}
  }
  return {
    load(source){
      if(source){
        const {width,height,data}=source
        if(!Number.isInteger(width)||!Number.isInteger(height)||Math.min(width,height)<2||Math.max(width,height)>256||
          !(data instanceof Float32Array)||data.length!==width*height)throw RangeError('Use a depth map from 2 × 2 to 256 × 256 samples.')
      }
      const next=clone(source)
      finish(true)
      setMap(next)
      history.length=future.length=0
      undo.disabled=redo.disabled=true
    },
    value(){return clone(map)},
    mount(container){
      container.append(root)
      if(!map)seed(customBounds?background.bounds:defaultBounds())
      update()
    }
  }
}

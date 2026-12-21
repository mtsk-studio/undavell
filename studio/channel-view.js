import {activeWaveModel,water} from './undavell.js'
import {zonePoint} from '../src/zones.js'
import {channelSegments} from '../src/channel.js'
import {mapProjection,planeCoordinates,fitDepthMap} from './projection.js'
import {channelNearest} from './channel-tools.js'

// Map space and perspective space share the same world points. Only
// allocate a WebGL preview when the author asks to see the water.
export function channelDiagram(parent,make,sea,events){
  const image=make('canvas',parent)
  image.className='course-guide'
  image.tabIndex=0
  image.setAttribute('aria-label','Channel path. Drag numbered points or the width handle. Double-click a segment to insert a point. Arrow keys move the selection.')
  const ctx=image.getContext('2d')
  const sheet=document.createElement('canvas')
  const field=sheet.getContext('2d')
  let preview,background,playing=false,origin,waterMode=false,guide=true
  let world,project,rect,drag,path,index,segments,markers,grip,patch
  let cached,w=0,h=0,previousTarget
  const observer=new ResizeObserver(()=>events.resize())
  function start(){
    origin=sea.capturePlayback()
    observer.observe(parent)
  }
  function stop(){
    observer.disconnect()
    preview?.dispose()
    background?.remove()
    background=preview=previousTarget=cached=patch=path=drag=null
    waterMode=playing=false
    guide=true
    image.width=image.height=sheet.width=sheet.height=1
  }
  function mode(live){
    waterMode=live
    if(background)background.hidden=!live
    if(!live)preview?.pause()
    events.resize()
  }
  function motion(play){
    playing=play
    if(preview&&waterMode)play?preview.play():preview.pause()
  }
  function guides(on){
    guide=on
    if(path)draw()
  }
  function map(){
    const [x,z,right,far]=path.bounds
    const step=Math.min((w-40)/(right-x),(h-40)/(far-z))
    const left=(w-step*(right-x))/2,top=(h-step*(far-z))/2
    project=(a,b)=>[left+(a-x)*step,top+(far-b)*step]
    world=(u,v)=>[x+(u-left)/step,far-(v-top)/step]
    rect=[left,top,step*(right-x),step*(far-z)]
    const grid=patch.depthPaint
    if(grid===cached)return
    cached=grid
    sheet.width=grid.width
    sheet.height=grid.height
    const pixels=field.createImageData(grid.width,grid.height)
    let max=1
    for(const d of grid.data)max=Math.max(max,d)
    for(let j=0;j<grid.height;j++)for(let i=0;i<grid.width;i++){
      const depth=grid.data[(grid.height-1-j)*grid.width+i],k=4*(j*grid.width+i)
      const v=Math.sqrt(depth/max),contour=1.-Math.abs((depth*6/max)%1-.5)*2
      const band=contour<.14?16:0
      pixels.data[k]=depth?Math.max(9,130-270*v)+band:44
      pixels.data[k+1]=depth?240-176*v+band:68
      pixels.data[k+2]=depth?203+90*v-177*v*v+band:75
      pixels.data[k+3]=255
    }
    field.putImageData(pixels,0,0)
  }
  function surface(){
    if(!preview){
      background=document.createElement('canvas')
      background.className='course-water'
      background.setAttribute('aria-hidden','true')
      parent.insertBefore(background,image)
      const quality=sea.stats.quality==='low'||innerWidth<660?'low':'balanced'
      preview=water(background,{...sea.settings,...patch,followBoat:false,quality,
        renderScale:Math.min(sea.settings.renderScale,1),waveModel:activeWaveModel(sea.settings)})
      preview.pause()
      preview.setEnvironmentEnabled(sea.environmentEnabled)
      preview.restorePlayback(origin)
      preview.look({yaw:0,altitude:1,pitch:70,fov:54})
      previousTarget=patch
    }else if(previousTarget!==patch){
      preview.set({...patch,zones:patch.zones||sea.settings.zones,
        area:patch.area||sea.settings.area,width:patch.width??sea.settings.width,length:patch.length??sea.settings.length,
        centerX:patch.centerX??sea.settings.centerX,centerZ:patch.centerZ??sea.settings.centerZ})
      previousTarget=patch
    }
    const x=Math.min(.14,23/w),y=Math.min(.14,23/h)
    const [px,altitude,pz]=fitDepthMap(preview.cameraBasis,path.bounds,[x,y,1-x,1-y])
    preview.look({x:px,altitude,z:pz})
    if(!preview.playing&&playing)preview.play()
    if(!playing)preview.render()
    const basis=preview.cameraBasis
    project=mapProjection(basis,w,h).point
    world=(x,z)=>planeCoordinates(basis,x/w,z/h)
  }
  function line(points,color,width,dash=[]){
    if(points.some(p=>!p))return
    ctx.beginPath()
    ctx.moveTo(...points[0])
    for(let i=1;i<points.length;i++)ctx.lineTo(...points[i])
    ctx.strokeStyle=color
    ctx.setLineDash(dash)
    ctx.lineWidth=width
    ctx.stroke()
    ctx.setLineDash([])
  }
  function stamp(x,y,r,fill,border,number){
    ctx.fillStyle=fill
    ctx.strokeStyle=border
    ctx.lineWidth=2
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    ctx.fill()
    ctx.stroke()
    if(!number)return
    ctx.fillStyle=border
    ctx.font='bold 12px system-ui'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillText(number,x,y)
  }
  function draw(){
    ctx.clearRect(0,0,w,h)
    if(!waterMode){
      const [x,z,dx,dz]=rect
      // Grid values belong to the outermost vertices, not to inset
      // texel centres. Clip the half-cell overscan at the map boundary.
      const sx=dx/(sheet.width-1),sz=dz/(sheet.height-1)
      ctx.save()
      ctx.beginPath()
      ctx.rect(x,z,dx,dz)
      ctx.clip()
      ctx.drawImage(sheet,x-sx*.5,z-sz*.5,dx+sx,dz+sz)
      ctx.restore()
      ctx.strokeStyle='#a9deed5c'
      ctx.lineWidth=1
      ctx.strokeRect(...rect)
      for(let i=1;i<8;i++){
        const a=x+dx*i/8,b=z+dz*i/8
        line([[a,z],[a,z+dz]],'#ccf5ff17',1)
        line([[x,b],[x+dx,b]],'#ccf5ff17',1)
      }
    }
    markers=path.points.map(p=>project(p.x,p.z))
    grip=null
    if(!guide)return
    for(const s of segments){
      const points=[]
      for(let i=0;i<=32;i++){
        const p=zonePoint(s,i/32)
        points.push(project(p.x,p.z))
      }
      line(points,'#062738bf',4)
      line(points,'#d2fff5',1.7)
      if(!path.currents)continue
      const a=points[16],b=points[17]
      const speed=zonePoint(s,.5).speed
      if(!a||!b||!speed)continue
      const d=Math.hypot(b[0]-a[0],b[1]-a[1])
      if(d<1.1)continue
      const u=(b[0]-a[0])*Math.sign(speed)/d,v=(b[1]-a[1])*Math.sign(speed)/d
      const arrow=[[a[0]-5*u+6*v,a[1]-5*v-6*u],[a[0]+4*u,a[1]+4*v],[a[0]-5*u-6*v,a[1]-5*v+6*u]]
      line(arrow,'#062738',5)
      line(arrow,'#d2fff5',2)
    }
    const {x,z,width}=path.points[index]
    const last=index===segments.length
    const {dx,dz}=zonePoint(segments[last?index-1:index],last?1:0)
    const scale=width*.5/Math.hypot(dx,dz)
    const left=project(x-dz*scale,z+dx*scale),right=project(x+dz*scale,z-dx*scale)
    if(left&&right&&markers[index]){
      line([left,right],'#132228bb',4)
      line([left,right],'#ffe595',2,[4,4])
      const [px,py]=markers[index]
      // Preserve a separate touch target even for a stream narrower
      // than the marker. Dragging measures a change from this position.
      const reach=([x,y])=>{
        const scale=Math.max(1,36/Math.max(.001,Math.hypot(x-px,y-py)))
        return [px+(x-px)*scale,py+(y-py)*scale]
      }
      const visible=([x,y])=>x>10&&x<w-10&&y>10&&y<h-10&&markers.every(m=>!m||Math.hypot(m[0]-x,m[1]-y)>26)
      grip=[reach(left),reach(right)].find(visible)
      if(grip)line([grip,[px,py]],'#ffe595',1.8,[4,4])
      if(grip)stamp(...grip,7,'#ffe595','#152b33')
    }
    markers.forEach((p,i)=>{
      if(!p)return
      const selected=i===index
      stamp(...p,selected?13:10,selected?'#92ffe8':'#082436',selected?'#07242e':'#eeffff',String(i+1))
    })
  }
  function update(next,focus,result){
    path=next
    segments=channelSegments(path)
    index=focus
    patch=result
    w=parent.clientWidth
    h=parent.clientHeight
    if(w<=40||h<=40)return
    const dpr=Math.min(2,window.devicePixelRatio||1)
    const cw=Math.round(w*dpr),ch=Math.round(h*dpr)
    if(image.width!==cw||image.height!==ch){image.width=cw;image.height=ch}
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.lineJoin=ctx.lineCap='round'
    if(waterMode)surface()
    else map()
    draw()
  }
  function point(e){
    const box=image.getBoundingClientRect()
    return [e.clientX-box.left,e.clientY-box.top]
  }
  image.onpointerdown=e=>{
    if(!path||!guide||!world||drag||e.button!==0)return
    const [x,y]=point(e),p=world(x,y)
    if(!p)return
    const radius=e.pointerType==='touch'?22:16
    let best=-1,distance=radius
    markers.forEach((m,i)=>{
      if(!m)return
      const d=Math.hypot(x-m[0],y-m[1])
      if(d<distance){distance=d;best=i}
    })
    const wide=grip&&Math.hypot(grip[0]-x,grip[1]-y)<distance
    if(!wide&&best<0)return
    const i=wide?index:best
    events.select(i)
    image.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,origin:p,node:path.points[i],wide,token:{}}
  }
  function move(e){
    if(!drag||drag.id!==e.pointerId)return
    const p=world(...point(e))
    if(!p)return
    const {node,origin,token}=drag
    const dx=p[0]-origin[0],dz=p[1]-origin[1]
    const [x,z,right,far]=path.bounds
    const fix=n=>+n.toFixed(3)
    if(drag.wide){
      const shift=Math.hypot(p[0]-node.x,p[1]-node.z)-Math.hypot(origin[0]-node.x,origin[1]-node.z)
      events.move({width:fix(Math.min(500,Math.max(.2,node.width+2*shift)))},token)
    }else events.move({x:fix(Math.min(right,Math.max(x,node.x+dx))),z:fix(Math.min(far,Math.max(z,node.z+dz)))},token)
  }
  image.onpointermove=move
  image.onpointerup=e=>{
    if(!drag||e.pointerId!==drag.id)return
    move(e)
    drag=null
  }
  image.onpointercancel=image.onlostpointercapture=()=>{drag=null}
  image.ondblclick=e=>{
    if(!path||!guide||!world)return
    const p=world(...point(e))
    if(!p)return
    const near=channelNearest(path,...p)
    if(near.t>.06&&near.t<.94)events.insert(near.index,near.t)
  }
  image.onkeydown=e=>{
    if(!guide||!path)return
    const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}
    if(Object.hasOwn(directions,e.key)){
      e.preventDefault()
      const d=e.shiftKey?1:.1,[a,b]=directions[e.key],p=path.points[index]
      events.move({x:+(p.x+d*a).toFixed(3),z:+(p.z+d*b).toFixed(3)})
    }
    if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();events.remove()}
  }
  return {update,start,stop,mode,motion,guides}
}

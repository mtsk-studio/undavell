import {mapProjection,planeCoordinates,fitDepthMap} from './projection.js'

export function paintViewport(sea,{make,refresh}){
  const dialog=make('dialog',document.body)
  dialog.id='paintViewport'
  dialog.setAttribute('aria-label','Paint water depth in the scene')
  const sheet=make('canvas',dialog)
  sheet.className='vp-surface'
  sheet.setAttribute('aria-label','Water depth. Drag to paint, hold Shift to smooth, or right-drag to pan.')
  sheet.tabIndex=0
  const ctx=sheet.getContext('2d')
  const bar=make('div',dialog)
  bar.className='vp-bar'
  const panel=make('section',dialog)
  panel.className='vp-panel'
  const badge=make('div',dialog)
  badge.className='vp-badge'
  const history=make('div',panel)
  history.className='vp-tools'
  make('strong',history,'Optical depth')
  const controls=make('div',panel)
  controls.className='vp-controls'
  make('small',panel,'Drag to paint. Hold Shift to smooth, Alt to sample and right-drag to move. Brackets resize the brush.')
  let brush,prior,timer=0,drag,cursor,mode,keys,guide=true
  const held=[]
  function button(parent,label,action,help){
    const node=make('button',parent,label)
    node.type='button'
    node.onclick=action
    if(help)node.title=help
    return node
  }
  button(bar,'Done',()=>dialog.close(),'Return to the Studio camera')
  const ink=button(bar,'Paint',()=>select('paint'))
  const pan=button(bar,'Move',()=>select('pan'))
  const pick=button(bar,'Sample',()=>select('pick'),'Sample depth at the pointer')
  const show=button(bar,'Depth',()=>{
    guide=!guide
    show.setAttribute('aria-pressed',String(guide))
    drawLater()
  },'Toggle the colored depth overlay')
  button(bar,'Fit map',()=>center())
  const smaller=button(bar,'−',()=>zoom(1.24),'Zoom out')
  const larger=button(bar,'+',()=>zoom(.81),'Zoom in')
  const fold=button(bar,'Tools',()=>{
    panel.hidden=!panel.hidden
    fold.setAttribute('aria-expanded',String(!panel.hidden))
  })
  const live=button(history,'Play',()=>{
    if(sea.playing)sea.pause()
    else sea.play()
    live.textContent=sea.playing?'Pause':'Play'
    drawLater()
  },'Preview wave motion')
  for(const b of [larger,smaller])b.setAttribute('aria-label',b.title)
  function select(target){
    mode=target
    for(const [kind,b] of [['paint',ink],['pan',pan],['pick',pick]])
      b.setAttribute('aria-pressed',String(mode===kind))
    sheet.style.cursor=mode==='pan'?'grab':'crosshair'
    drawLater()
  }
  // Account for a ship-follow offset without editing the water settings.
  function eyeAt(x,z,options={}){
    const [a,,b]=sea.cameraBasis.eye,v=sea.view
    sea.look({...options,x:v.x+x-a,z:v.z+z-b})
    drawLater()
  }
  function center(){
    const w=sheet.clientWidth,h=sheet.clientHeight
    const padding=Math.max(15,Math.min(55,w*.047,h*.065))
    const above=bar.getBoundingClientRect().bottom
    const box=panel.getBoundingClientRect()
    const right=!panel.hidden&&w>560?box.left:w
    const bottom=!panel.hidden&&w<=560?box.top:h
    sea.look({altitude:1,yaw:0,pitch:75,fov:59})
    const rect=[padding/w,(above+padding)/h,(right-padding)/w,(bottom-padding)/h]
    const [x,altitude,z]=fitDepthMap(sea.cameraBasis,brush.bounds,rect)
    eyeAt(x,z,{altitude})
  }
  function zoom(factor,u=.5,v=.5){
    if(drag)return
    const frame=sea.cameraBasis
    const at=planeCoordinates(frame,u,v)
    const y=Math.max(1,Math.min(320,frame.eye[1]*factor))
    const ratio=y/frame.eye[1]
    if(at)eyeAt(at[0]+(frame.eye[0]-at[0])*ratio,at[1]+(frame.eye[2]-at[1])*ratio,{altitude:y})
  }
  function drawLater(){
    if(!timer&&dialog.open)timer=requestAnimationFrame(draw)
  }
  function draw(){
    timer=0
    if(!dialog.open)return
    const w=sheet.clientWidth,h=sheet.clientHeight,dpr=Math.min(2,devicePixelRatio||1)
    if(sheet.width!==Math.round(w*dpr)||sheet.height!==Math.round(h*dpr)){
      sheet.width=Math.round(w*dpr)
      sheet.height=Math.round(h*dpr)
    }
    const frame=sea.cameraBasis
    const projection=mapProjection(frame,w,h)
    const [x,z,right,far]=brush.bounds
    const terrain=brush.raster
    terrain.hidden=!guide
    if(guide)terrain.style.transform='matrix3d('+projection.matrix(brush.bounds,256).join(',')+')'
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.clearRect(0,0,w,h)
    const point=(a,b,i)=>{
      const p=projection.point(a,b)
      if(!p)return
      if(i===0)ctx.moveTo(...p)
      else ctx.lineTo(...p)
    }
    function stroke(ink,outline=true){
      if(outline){
        ctx.strokeStyle='#041e34a0'
        ctx.lineWidth=3
        ctx.stroke()
      }
      ctx.strokeStyle=ink
      ctx.lineWidth=1.4
      ctx.stroke()
    }
    ctx.beginPath()
    point(x,z,0);point(x,far);point(right,far);point(right,z)
    ctx.closePath()
    stroke('#bcfdf6')
    if(guide){
      ctx.beginPath()
      for(let i=1;i<8;i++){
        const u=x+(right-x)*i/8,v=z+(far-z)*i/8
        point(u,z,0);point(u,far)
        point(x,v,0);point(right,v)
      }
      stroke('#ddfffc30',false)
    }
    badge.hidden=true
    if(cursor&&mode!=='pan'&&!drag?.pan){
      const coords=planeCoordinates(frame,cursor[0]/w,cursor[1]/h)
      if(coords){
        const [a,b]=coords,inside=a>=x&&a<=right&&b>=z&&b<=far
        const d=sea.depthAt(a,b)
        badge.hidden=false
        badge.style.left=Math.max(5,Math.min(w-180,cursor[0]+18))+'px'
        badge.style.top=Math.max(6,cursor[1]-53)+'px'
        badge.textContent=inside?(d?d.toFixed(2)+' m':'Dry')+'   ·   '+a.toFixed(1)+', '+b.toFixed(1):'Outside depth map'
        if(inside){
          const radius=brush.radius
          function circle(r){
            ctx.beginPath()
            for(let i=0;i<=48;i++){
              const angle=i*Math.PI/24
              point(a+Math.cos(angle)*r,b+Math.sin(angle)*r,i)
            }
            ctx.closePath()
          }
          circle(radius)
          ctx.fillStyle=brush.tool==='dry'?'#ffbf752a':'#efffff14'
          ctx.fill()
          stroke(brush.tool==='dry'?'#ffd69f':'#f2ffff')
          if(brush.softness>.02&&brush.softness<.98){
            circle((1-brush.softness)*radius)
            ctx.setLineDash([3,5]);stroke('#ffffffaf',false);ctx.setLineDash([])
          }
          ctx.beginPath()
          ctx.arc(cursor[0],cursor[1],3,0,Math.PI*2)
          stroke('#fff')
        }
      }
    }
    if(sea.playing&&(sea.settings.followBoat&&sea.vessel?.speed||cursor&&sea.settings.timeline?.enabled))drawLater()
  }
  function locate(e){
    cursor=[e.clientX,e.clientY]
    drawLater()
    return planeCoordinates(sea.cameraBasis,e.clientX/sheet.clientWidth,e.clientY/sheet.clientHeight)
  }
  function uv([a,b]){
    const [x,z,right,far]=brush.bounds
    if(a<x||a>right||b<z||b>far)return null
    return [(a-x)/(right-x),(b-z)/(far-z)]
  }
  sheet.oncontextmenu=e=>e.preventDefault()
  sheet.onwheel=e=>{
    e.preventDefault()
    zoom(Math.exp(Math.min(1,Math.max(-1,e.deltaY*.0013))),e.clientX/sheet.clientWidth,e.clientY/sheet.clientHeight)
  }
  sheet.onpointerdown=e=>{
    if(!e.isPrimary||drag)return
    const p=locate(e)
    if(!p)return
    const pan=mode==='pan'||e.button===1||e.button===2||keys
    const paint=uv(p)
    if(!pan&&!paint)return
    if(!pan&&(mode==='pick'||e.altKey)){
      brush.sample(sea.depthAt(...p))
      select('paint')
      return
    }
    sheet.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,pan,p}
    if(!pan){
      brush.start(e.shiftKey)
      brush.mark(...paint)
    }
  }
  sheet.onpointermove=e=>{
    if(!e.isPrimary||drag&&drag.id!==e.pointerId)return
    const p=locate(e)
    if(!p||!drag)return
    if(drag.pan){
      const v=sea.view
      sea.look({x:v.x+drag.p[0]-p[0],z:v.z+drag.p[1]-p[1]})
    }else{
      const paint=uv(p)
      if(paint)brush.mark(...paint)
      else end()
    }
  }
  function end(cancel=false){
    if(!drag)return
    drag=null
    brush.end(cancel)
    drawLater()
  }
  sheet.onpointerup=e=>{
    if(e.pointerId!==drag?.id)return
    sheet.onpointermove(e)
    end()
  }
  sheet.onlostpointercapture=sheet.onpointercancel=e=>{if(e.pointerId===drag?.id)end(true)}
  sheet.onpointerleave=()=>{cursor=null;drawLater()}
  dialog.addEventListener('input',drawLater)
  dialog.addEventListener('click',drawLater)
  dialog.addEventListener('cancel',e=>{
    if(drag){e.preventDefault();end(true)}
  })
  dialog.onkeydown=e=>{
    if(e.target.matches('input'))return
    const key=e.key.toLowerCase()
    if((e.metaKey||e.ctrlKey)&&(key==='z'||key==='y')){
      e.preventDefault()
      if(!drag)(e.shiftKey||key==='y'?brush.redo:brush.undo).click()
    }else if(key==='['||key===']'){
      e.preventDefault()
      if(!drag)brush.size(key===']'?1.2:.83)
      drawLater()
    }else if(e.code==='Space'&&e.target===sheet){e.preventDefault();keys=true}
  }
  dialog.onkeyup=e=>{if(e.code==='Space')keys=false}
  let initialFit=false
  // Expanding the canvas from a phone dock also changes the lens. Refit
  // once after the renderer's own ResizeObserver has seen the full canvas.
  // Later rotations should preserve the artist's zoom and pan.
  const layout=new ResizeObserver(()=>{
    if(!dialog.open)return
    if(initialFit&&!drag)center()
    initialFit=false
    drawLater()
  })
  function borrow(node,destination){
    const marker=document.createComment('depth control')
    node.replaceWith(marker)
    held.push(()=>marker.replaceWith(node))
    destination.append(node)
  }
  dialog.onclose=()=>{
    layout.disconnect()
    initialFit=false
    end(true)
    for(const restore of held.splice(0))restore()
    brush.raster.remove()
    brush.raster.hidden=false
    sea.look(prior.view)
    prior.playing?sea.play():sea.pause()
    sheet.width=sheet.height=1
    cursor=keys=null
    refresh()
  }
  return controlsForBrush=>{
    if(dialog.open)return
    brush=controlsForBrush
    prior={view:sea.view,playing:sea.playing}
    sea.pause()
    live.textContent='Play'
    dialog.insertBefore(brush.raster,sheet)
    for(const node of brush.controls)borrow(node,controls)
    borrow(brush.undo,history)
    borrow(brush.redo,history)
    panel.hidden=false
    fold.setAttribute('aria-expanded','true')
    show.setAttribute('aria-pressed',String(guide))
    dialog.showModal()
    initialFit=true
    layout.observe(sheet)
    sheet.focus({preventScroll:true})
    select('paint')
    center()
  }
}

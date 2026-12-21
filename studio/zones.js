import {zonePoint,zoneFraction} from '../src/zones.js'

// World-space surface masks. Zones later in the array paint over earlier
// ones. Only the editor uses screen coordinates or a selection index.
export function zoneFrame(s,zones=[],includeScene=true){
  const box=s.depthPaint?.bounds||(s.area!=='infinite'?
    [s.centerX-s.width/2,s.centerZ-s.length/2,s.centerX+s.width/2,s.centerZ+s.length/2]:
    s.scene==='ocean'?[-48,-2,48,62]:s.scene==='oasis'?[-21,-6,21,22]:[-24,-3,24,29])
  let [left,near,right,far]=includeScene||!zones.length?box:[Infinity,Infinity,-Infinity,-Infinity]
  for(const {x0,x1,z0,z1,radius,radius1=radius,bend0=0,bend1=0} of zones){
    const r=Math.max(radius,radius1)+.25*Math.hypot(x1-x0,z1-z0)*Math.max(Math.abs(bend0),Math.abs(bend1))
    left=Math.min(left,x0-r,x1-r)
    right=Math.max(right,x0+r,x1+r)
    near=Math.min(near,z0-r,z1-r)
    far=Math.max(far,z0+r,z1+r)
  }
  const x=(right+left)/2,z=(far+near)/2
  const width=Math.max(1,right-left,(far-near)*1.8)*1.09,height=width/1.8
  return {x,z,width,height}
}

export function zoneTemplate(frame,kind,number){
  const round=n=>+n.toFixed(3)
  const size=Math.min(1000,frame.height)
  const x=Math.max(-100000+size,Math.min(100000-size,frame.x))
  const z=Math.max(-100000+size,Math.min(100000-size,frame.z))
  const segment=(name,x0,z0,x1,z1,r,settings={})=>({
    name,enabled:true,x0:round(x+x0*size),z0:round(z+z0*size),x1:round(x+x1*size),z1:round(z+z1*size),
    radius:Math.max(.1,round(size*r)),feather:.54,opacity:1,
    speed:1.1,tint:'#39ded8',tintStrength:.22,roughness:1.26,foam:.16,...settings
  })
  if(kind==='river'){
    const current={speed:1.45,roughness:1.38,foam:.24,tint:'#1ba5cb',tintStrength:.27}
    return [segment('Bend · inlet',-.57,-.29,-.16,.08,.124,current),
      segment('Bend · turn',-.16,.08,.23,.12,.124,current),
      segment('Bend · outlet',.23,.12,.56,.32,.124,current)]
  }
  if(kind==='surf')return [segment('Sandbar foam',-.49,-.14,.47,.06,.072,
    {speed:.47,roughness:1.56,tint:'#aaffec',tintStrength:.43,foam:.87,feather:.78})]
  if(kind==='calm')return [segment('Sheltered water',-.25,.02,.21,-.06,.215,
    {speed:0,roughness:.15,tint:'#47ead4',tintStrength:.28,foam:0,feather:.76})]
  return [segment('Flow '+number,-.33,-.12,.33,.12,.14)]
}

export function moveZone(zone,part,dx,dz){
  const {x0,x1,z0,z1}=zone
  const clamp=(a,b,n)=>Math.max(a,Math.min(b,n))
  const round=n=>+n.toFixed(3)
  const next={...zone}
  if(part==='body'){
    dx=clamp(-100000-Math.min(x0,x1),100000-Math.max(x0,x1),dx)
    dz=clamp(-100000-Math.min(z0,z1),100000-Math.max(z0,z1),dz)
  }
  for(const end of [0,1]){
    if(part!=='body'&&part!==end)continue
    for(const key of ['x','z']){
      const coordinate=key+end
      next[coordinate]=round(clamp(-100000,100000,zone[coordinate]+(key==='x'?dx:dz)))
    }
  }
  return Math.hypot(next.x1-next.x0,next.z1-next.z0)<.05?zone:next
}

export function zoneEditor(sea,{apply,view,drift,trial,channel}){
  const el=(tag,parent,text,cls)=>{
    const node=document.createElement(tag)
    if(text)node.textContent=text
    if(cls)node.className=cls
    parent?.append(node)
    return node
  }
  const button=(parent,text,action,title)=>{
    const b=el('button',parent,text)
    b.type='button'
    b.onclick=action
    if(title){b.title=title;b.setAttribute('aria-label',title)}
    return b
  }
  const menu=(parent,label,choices)=>{
    const select=el('select',parent)
    select.setAttribute('aria-label',label)
    for(const [id,text] of Object.entries(choices))el('option',select,text).value=id
    return select
  }
  const root=el('section',null,null,'zone-editor')
  root.setAttribute('aria-label','Flow zones')
  if(channel)button(root,'Shape a channel',channel,'Draw a river path and fit the bed and current together').className='open-channel'
  const head=el('div',root,null,'zone-row')
  const counter=el('strong',head)
  const starter=menu(head,'Zone starter',{'':'Starters…',surf:'Sandbar foam',calm:'Sheltered water',river:'River bend · 3'})
  starter.options[0].disabled=true
  starter.value=''
  starter.onchange=()=>{const kind=starter.value;starter.value='';if(kind)add(kind)}
  const plus=button(head,'+ Add',()=>add('flow'),'Add zone')
  plus.name='zones'
  plus.className='zone-add'
  const canvas=el('canvas',root)
  canvas.width=720
  canvas.height=400
  canvas.tabIndex=0
  canvas.setAttribute('aria-label','Zone map. Drag an endpoint or a zone. Drag empty water to draw. Arrow keys move the selected zone.')
  const ctx=canvas.getContext('2d')
  const underlay=el('canvas')
  underlay.width=144
  underlay.height=80
  const raster=underlay.getContext('2d')
  const bar=el('div',root,null,'zone-row')
  const scope=menu(bar,'Map bounds',{all:'Fit all',scene:'Scene',selected:'Selection'})
  scope.onchange=()=>{fit();draw()}
  const scale=el('span',bar)
  button(bar,'View from above',()=>{
    const lens=sea.cameraBasis?.lens
    const aspect=lens?lens[0]/lens[1]:window.innerWidth/window.innerHeight
    const {x,z,width,height}=frame
    const altitude=Math.min(320,Math.max(2,height*1.1,width*.98/Math.max(.65,aspect)))
    view({yaw:0,pitch:75,x,z:z-altitude*.268,altitude,fov:59})
  })
  const tips=el('small',root)
  tips.setAttribute('role','status')
  const body=el('div',root,null,'zone-inspector')
  const stack=el('div',body,null,'zone-row')
  const list=menu(stack,'Layer order, top first',{})
  list.onchange=()=>select(Number(list.value))
  const up=button(stack,'↑',()=>shift(1),'Move zone up')
  const down=button(stack,'↓',()=>shift(-1),'Move zone down')
  const eye=button(stack,'Hide',()=>edit({enabled:!active().enabled}))
  const title=el('div',body,null,'zone-row')
  const name=el('input',title)
  name.type='text'
  name.maxLength=32
  name.setAttribute('aria-label','Zone name')
  name.onchange=()=>{
    const text=name.value.trim()
    if(text)edit({name:text})
    name.value=active().name
  }
  name.onkeydown=e=>{
    if(e.key==='Enter')name.blur()
    if(e.key==='Escape'){e.stopPropagation();name.value=active().name;name.blur()}
  }
  const copy=button(title,'Duplicate',()=>{
    if(zones.length>=8)return
    const original=active()
    const duplicate=moveZone(original,'body',0,original.radius*.75)
    addMany([{...duplicate,name:original.name.slice(0,25)+' copy'}])
  })
  button(title,'Delete',()=>{
    const updated=zones.filter((_,i)=>i!==index)
    index=Math.max(0,Math.min(index,updated.length-1))
    emit(updated)
    populate(true)
  }).className='zone-remove'
  const controls=[]
  function enter(input,onChange,reset){
    input.onkeydown=e=>{
      if(e.key==='Enter')input.blur()
      if(e.key==='Escape'){e.stopPropagation();reset();input.blur()}
    }
    input.onfocus=()=>input.select()
    input.onchange=()=>{
      const n=input.valueAsNumber
      if(Number.isFinite(n))onChange(Math.min(Number(input.max),Math.max(Number(input.min),n)))
      reset()
    }
  }
  function slider(key,label,min,max,step,unit,parent=body){
    const row=el('div',parent,null,'zone-slider')
    const factor=unit==='%'?100:1
    const radius=key==='radius'||key==='radius1'
    const value=()=>active()[key]??(key==='speed1'?active().speed:key==='radius1'?active().radius:0)
    el('span',row,label)
    const range=el('input',row)
    // Radius spans a factor of 5000. A log scale preserves fine control
    // when adjusting small creeks as well as broad offshore masks.
    Object.assign(range,{type:'range',min:radius?0:min,max:radius?1000:max,step:radius?1:step})
    range.setAttribute('aria-label',label)
    const input=el('input',row)
    Object.assign(input,{type:'number',min,max,step,inputMode:min<0?'text':'decimal'})
    input.setAttribute('aria-label',label+' value ('+unit+')')
    el('span',row,unit)
    const sync=()=>{
      const n=+(value()*factor).toFixed(3)
      if(document.activeElement!==input)input.value=n
      const t=radius?Math.log(n/min)/Math.log(max/min):(n-min)/(max-min)
      range.value=radius?t*1000:n
      range.style.setProperty('--v',100*t+'%')
      range.setAttribute('aria-valuetext',n+' '+unit)
    }
    controls.push(sync)
    enter(input,n=>edit({[key]:n/factor}),()=>{input.value=+(value()*factor).toFixed(3)})
    continuous(range,group=>{
      const n=range.valueAsNumber
      edit({[key]:radius?+(min*Math.pow(max/min,n/1000)).toFixed(2):n/factor},group)
    })
  }
  slider('speed','Flow speed',-3,3,.05,'m/s')
  slider('radius','Radius',.1,500,.1,'m')
  slider('feather','Soft edge',1,100,1,'%')
  slider('opacity','Influence',0,100,1,'%')
  slider('roughness','Fine detail',.1,2,.01,'×')
  slider('foam','Foam',0,100,1,'%')
  const line=el('div',body,null,'zone-row')
  const color=el('input',el('label',line,'Tint'))
  color.type='color'
  continuous(color,group=>edit({tint:color.value},group))
  button(line,'Reverse flow',()=>edit({speed:-active().speed,...(active().speed1==null?{}:{speed1:-active().speed1})}),'Reverse flow direction')
  slider('tintStrength','Tint amount',0,100,1,'%')
  const curve=el('details',body)
  el('summary',curve,'Bend and taper')
  el('small',curve,'Adjust the tangent at each end. A slope of 1 turns the flow 45° left.')
  slider('bend0','Start slope',-1.5,1.5,.01,'',curve)
  slider('bend1','End slope',-1.5,1.5,.01,'',curve)
  slider('radius1','End radius',.1,500,.1,'m',curve)
  slider('speed1','End speed',-3,3,.05,'m/s',curve)
  button(curve,'Straighten and match ends',()=>{
    const {bend0,bend1,radius1,speed1,...line}=active()
    const next=zones.slice()
    next[index]=line
    emit(next)
    populate(true)
  })
  const precise=el('details',body)
  el('summary',precise,'Endpoints in metres')
  const coords=el('div',precise,null,'zone-coordinates')
  for(const [key,label] of Object.entries({x0:'Start X',z0:'Start Z',x1:'End X',z1:'End Z'})){
    const input=el('input',el('label',coords,label))
    Object.assign(input,{type:'number',min:-100000,max:100000,step:'any'})
    const reset=()=>{input.value=active()[key]}
    enter(input,n=>{
      const next={...active(),[key]:n}
      if(Math.hypot(next.x1-next.x0,next.z1-next.z0)<.05){
        tips.textContent='Keep endpoints at least 5 cm apart.'
        return
      }
      edit({[key]:n})
      fit()
      draw()
    },reset)
    controls.push(()=>{if(document.activeElement!==input)reset()})
  }
  const demo=el('div',body,null,'zone-row')
  const carry=el('input',el('label',demo,'Drift props'))
  carry.type='checkbox'
  carry.title='Set drift to full strength or switch it off. Adjust the strength under Physics.'
  carry.onchange=()=>drift(carry.checked?1:0)
  const drop=button(demo,'Test with ball',()=>{
    const a=active(),u=a.speed>0?.15:.85
    const {x,z,dx,dz,speed}=zonePoint(a,u)
    if(!sea.sample(x,z).inside){tips.textContent='Move the start of this flow to a wet area.';return}
    trial(x,z,{...a,x0:x,z0:z,x1:x+dx,z1:z+dz,speed})
  })
  el('small',root,'Higher layers take priority. Drift moves floating props with the current. Boat steering stays independent.')

  let zones=[],index=0,frame,serial=0,drag,emitting=false,changedFrame=0,source
  const active=()=>zones[index]
  const begin=()=>'zones-'+(++serial)
  function continuous(input,action){
    let id
    input.oninput=()=>action(id??=begin())
    input.onchange=input.onblur=()=>{id=undefined}
  }
  function emit(next,group){
    emitting=true
    try{
      apply(next,group)
      zones=sea.settings.zones
      source=sea.settings
    }finally{emitting=false}
  }
  function edit(patch,group){
    if(!active()||Object.keys(patch).every(k=>active()[k]===patch[k]))return
    const next=zones.slice()
    next[index]={...active(),...patch}
    emit(next,group)
    if('name' in patch||'enabled' in patch)populate(false)
    else{values();draw()}
  }
  function addMany(items){
    if(zones.length+items.length>8)return
    index=zones.length+items.length-1
    emit([...zones,...items])
    scope.value='all'
    populate(true)
  }
  function add(kind){
    const origin=scope.value==='selected'?frame:zoneFrame(sea.settings)
    addMany(zoneTemplate(origin,kind,zones.length+1))
  }
  function shift(steps){
    const next=zones.slice()
    const target=index+steps
    if(target<0||target>=zones.length)return
    next.splice(target,0,next.splice(index,1)[0])
    index=target
    emit(next)
    populate(false)
  }
  function select(i){
    index=i
    populate(scope.value==='selected')
  }
  function values(){
    for(const sync of controls)sync()
    color.value=active().tint
    updateTrial()
  }
  function updateTrial(){
    const zone=active()
    carry.checked=sea.settings.zoneDrift>0
    drop.disabled=!zone?.enabled||(!zone.speed&&!zone.speed1)||!zone.opacity||!carry.checked||sea.settings.physics==='off'||sea.environmentEnabled===false||!sea.settings.speed
    drop.title=drop.disabled?'Enable Environment, Physics, Drift props and a moving zone to test.':'Drop a ball at the start of the current'
  }
  function populate(refit){
    index=Math.max(0,Math.min(zones.length-1,index))
    const zone=active(),count=zones.length,full=count===8
    counter.textContent='Zones · '+count+' / 8'
    plus.disabled=starter.disabled=copy.disabled=full
    starter.options[3].disabled=count>5
    scope.options[2].disabled=!zone
    if(!zone)scope.value='all'
    body.hidden=!zone
    tips.textContent=!zone?'Drag across the map to draw a zone, or try a starter.':
      !zone.enabled?'This layer is hidden. Choose Show to enable its effects.':
      full?'Drag the line or its endpoints. All eight layers are in use.':
      'Drag a line to move it, a handle to aim it, or empty water to draw.'
    if(zone){
      list.replaceChildren()
      for(let i=count-1;i>=0;i--){
        const item=zones[i]
        el('option',list,(count-i)+' · '+item.name+(item.enabled?'':' (hidden)')).value=i
      }
      list.value=index
      up.disabled=index===count-1
      down.disabled=index===0
      eye.textContent=zone.enabled?'Hide':'Show'
      name.value=zone.name
      values()
    }
    if(refit)fit()
    draw()
  }
  function fit(){
    const selected=scope.value==='selected'&&active()
    frame=zoneFrame(sea.settings,selected?[active()]:scope.value==='scene'?[]:zones,!selected)
    const image=raster.createImageData(144,80)
    for(let j=0;j<80;j++)for(let i=0;i<144;i++){
      const [x,z]=world((i+.5)/144,(j+.5)/80)
      const depth=sea.depthAt(x,z),k=(144*j+i)*4
      const a=1/(1+.5*depth)
      image.data[k]=depth?6+34*a:154
      image.data[k+1]=depth?37+121*a:130
      image.data[k+2]=depth?68+98*a:87
      image.data[k+3]=255
    }
    raster.putImageData(image,0,0)
    scale.textContent=+frame.width.toFixed(1)+' m wide'
  }
  function world(u,v){return [frame.x+(u-.5)*frame.width,frame.z+(.5-v)*frame.height]}
  function project(item){
    const scale=720/frame.width
    return [(item.x0-frame.x)*scale+360,(frame.z-item.z0)*scale+200,
      (item.x1-frame.x)*scale+360,(frame.z-item.z1)*scale+200,item.radius*scale]
  }
  function draw(){
    ctx.drawImage(underlay,0,0,720,400)
    ctx.lineCap='round'
    ctx.lineJoin='round'
    const line=(ax,ay,bx,by,w,c)=>{
      ctx.beginPath()
      ctx.moveTo(ax,ay)
      ctx.lineTo(bx,by)
      ctx.lineWidth=w
      ctx.strokeStyle=c
      ctx.stroke()
    }
    for(let i=1;i<9;i++)line(i*80,0,i*80,400,1,'#dbffff25')
    for(let i=1;i<5;i++)line(0,i*80,720,i*80,1,'#dbffff25')
    function drawStroke(z,size,color,footprint=false){
      const [a,b]=project(z)
      const steps=z.bend0||z.bend1||z.radius1!=null?24:1
      const points=[]
      for(let i=0;i<=steps;i++){
        const p=zonePoint(z,i/steps)
        points.push([(p.x-frame.x)*720/frame.width+360,(frame.z-p.z)*400/frame.height+200,p.radius*720/frame.width])
      }
      ctx.strokeStyle=ctx.fillStyle=color
      ctx.beginPath()
      if(footprint){
        // A single fill avoids overlapping translucent discs along a bend.
        for(const [x,y,radius] of points){
          const rr=Math.max(.5,radius*size)
          ctx.moveTo(x+rr,y)
          ctx.arc(x,y,rr,0,Math.PI*2)
        }
        for(let i=1;i<points.length;i++){
          const [x,y,r0]=points[i-1],[u,v,r1]=points[i]
          const n=size/Math.max(.00001,Math.hypot(u-x,v-y))
          const dx=(y-v)*n,dy=(u-x)*n
          ctx.moveTo(x-dx*r0,y-dy*r0)
          ctx.lineTo(u-dx*r1,v-dy*r1)
          ctx.lineTo(u+dx*r1,v+dy*r1)
          ctx.lineTo(x+dx*r0,y+dy*r0)
        }
        ctx.fill()
      }else{
        ctx.lineWidth=size
        ctx.moveTo(a,b)
        for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1])
        ctx.stroke()
      }
    }
    for(const z of zones){
      if(!z.enabled)continue
      ctx.globalAlpha=.09+.2*z.opacity
      drawStroke(z,1,z.tint,true)
      drawStroke(z,1-z.feather,z.tint,true)
    }
    ctx.globalAlpha=1
    for(let n=0;n<=zones.length;n++){
      if(n===index)continue
      const selected=n===zones.length
      const z=selected?active():zones[n]
      if(!z||(!selected&&!z.enabled))continue
      const [a,b,c,d]=project(z)
      const color=selected?'#ffffff':'#cffcffe6'
      ctx.setLineDash(!z.enabled||(!z.speed&&!z.speed1)?[9,10]:[])
      drawStroke(z,selected?10:7,'#003344c0')
      drawStroke(z,selected?5:3,color)
      ctx.setLineDash([])
      if(Math.hypot(c-a,d-b)>24)for(const t of z.speed*z.speed1<0?[.2,.8]:[.5]){
        const p=zonePoint(z,t)
        if(!p.speed)continue
        const inv=Math.sign(p.speed)/Math.hypot(p.dx,p.dz)
        const u=p.dx*inv,v=-p.dz*inv
        const x=(p.x-frame.x)*720/frame.width+360+u*10,y=(frame.z-p.z)*400/frame.height+200+v*10
        for(const w of [10,5])for(const s of [-1,1]){
          line(x,y,x-u*19+v*13*s,y-v*19-u*13*s,w,w===10?'#003344':color)
        }
      }
      if(selected)for(const [x,y,fill] of [[a,b,'#8affdf'],[c,d,'#fff']]){
        ctx.beginPath()
        ctx.arc(x,y,13,0,Math.PI*2)
        ctx.fillStyle=fill
        ctx.fill()
        ctx.strokeStyle='#052c42'
        ctx.lineWidth=5
        ctx.stroke()
      }
    }
    ctx.font='600 23px Segoe UI, sans-serif'
    ctx.fillStyle='#022032aa'
    ctx.fillRect(0,0,171,44)
    ctx.fillStyle='#ddffff'
    ctx.fillText('↑ +Z   → +X',15,30)
  }
  function hit(x,y,tolerance){
    if(active()){
      const [a,b,c,d]=project(active())
      const left=Math.hypot(x-a,y-b),right=Math.hypot(x-c,y-d)
      if(Math.min(left,right)<=tolerance)return {part:left<right?0:1,i:index}
    }
    let best
    for(let i=zones.length-1;i>=0;i--){
      if(!zones[i].enabled&&i!==index)continue
      const [px,pz]=world(x/720,y/400)
      const p=zonePoint(zones[i],zoneFraction(zones[i],px,pz))
      const dist=Math.hypot(px-p.x,pz-p.z)*720/frame.width,r=p.radius*720/frame.width
      if(dist<=Math.max(tolerance,r)&&(!best||dist<best.dist))best={part:'body',i,dist}
    }
    return best
  }
  function point(e){
    const b=canvas.getBoundingClientRect()
    return [Math.min(1,Math.max(0,(e.clientX-b.left)/b.width)),Math.min(1,Math.max(0,(e.clientY-b.top)/b.height))]
  }
  canvas.onpointerdown=e=>{
    if(drag||e.button!==0||e.isPrimary===false)return
    const [u,v]=point(e),[x,z]=world(u,v)
    const chosen=hit(u*720,v*400,e.pointerType==='touch'?38:24)
    if(!chosen&&(zones.length>=8||Math.max(Math.abs(x),Math.abs(z))>100000))return
    if(chosen&&chosen.i!==index)select(chosen.i)
    canvas.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,part:chosen?.part??'new',x,z,item:active(),before:zones,index,group:begin()}
  }
  function publish(){
    changedFrame=0
    if(!drag?.next)return
    const next=drag.next
    drag.next=null
    if(drag.part==='new'){
      index=zones.length
      drag.part=1
      emit([...zones,next],drag.group)
      populate(false)
    }else edit(next,drag.group)
  }
  function stage(e){
    if(!drag||e.pointerId!==drag.id)return
    const [x,z]=world(...point(e))
    const dx=x-drag.x,dz=z-drag.z
    if(drag.part==='new'){
      if(Math.hypot(dx,dz)<Math.max(.05,frame.width*.015))return
      const [zone]=zoneTemplate(frame,'flow',zones.length+1)
      drag.item={...zone,x0:+drag.x.toFixed(3),z0:+drag.z.toFixed(3),x1:drag.x,z1:drag.z}
    }
    const next=moveZone(drag.item,drag.part==='new'?1:drag.part,dx,dz)
    if(Math.hypot(next.x0-next.x1,next.z0-next.z1)<.05)return
    drag.next=next
    if(!changedFrame)changedFrame=requestAnimationFrame(publish)
  }
  function stop(cancel){
    if(!drag)return
    if(changedFrame)cancelAnimationFrame(changedFrame)
    changedFrame=0
    if(!cancel)publish()
    else if(drag.before!==zones){
      index=drag.index
      emit(drag.before,drag.group)
      populate(false)
    }
    drag=null
  }
  canvas.onpointermove=stage
  canvas.onpointerup=e=>{if(e.pointerId===drag?.id){stage(e);stop(false)}}
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(e.pointerId===drag?.id)stop(true)}
  canvas.onkeydown=e=>{
    if(e.key==='Escape'&&drag){e.stopPropagation();stop(true);return}
    const dir={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowRight:[1,0],ArrowLeft:[-1,0]}[e.key]
    if(!dir||!active()||drag)return
    e.preventDefault()
    e.stopPropagation()
    const step=frame.width*(e.shiftKey?.05:.005)
    edit(moveZone(active(),'body',dir[0]*step,dir[1]*step))
  }
  function reload(){
    if(changedFrame)cancelAnimationFrame(changedFrame)
    changedFrame=0
    drag=null
    source=sea.settings
    zones=source.zones
    populate(true)
  }
  return {
    mount(container){container.append(root);reload()},
    sync(){
      if(emitting||!root.isConnected)return
      if(source===sea.settings){updateTrial();return}
      reload()
    }
  }
}

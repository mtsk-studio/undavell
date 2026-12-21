import {waterSection,sectionCSV} from '../src/section.js'
import {mapProjection,planeCoordinates,fitDepthMap} from './projection.js'

// Measure on the mean plane, so a wave or a temporary dry patch cannot
// pull a handle away from its position on the bed. Use the same live
// controller as the host, without another WebGL context or texture readback.
export function sectionInspector(sea,{make,save,refresh}){
  const root=make('dialog',document.body)
  root.id='sectionInspector'
  root.setAttribute('aria-label','Measure water')
  const sheet=make('canvas',root)
  sheet.className='survey-map'
  sheet.setAttribute('aria-label','Drag to draw a line across the water or adjust the end points below')
  const bar=make('div',root)
  bar.className='survey-bar'
  const panel=make('div',root)
  panel.className='survey-panel'
  const plots=make('div',panel)
  plots.className='survey-plot'
  const head=make('div',plots)
  head.className='survey-row'
  const distance=make('strong',head)
  const mode=make('select',head)
  mode.setAttribute('aria-label','Profile quantity')
  for(const [id,name] of [['depth','Water depth'],['height','Waves'],['speed','Current'],['slope','Slope']]){
    make('option',mode,name).value=id
  }
  const chart=make('canvas',plots)
  chart.className='survey-graph'
  chart.tabIndex=0
  chart.setAttribute('role','slider')
  chart.setAttribute('aria-label','Position on the profile')
  chart.setAttribute('aria-valuemin','0')
  chart.setAttribute('aria-valuemax','128')
  const legend=make('div',plots)
  legend.className='survey-caption'
  const readout=make('div',panel)
  readout.className='survey-readout'
  const status=make('div',readout)
  status.className='survey-row'
  const where=make('strong',status)
  const worst=make('small',status)
  const stats=make('dl',readout)
  const values={}
  for(const name of ['Column','Optical','Current','Wave','Floor','Slope']){
    const cell=make('div',stats)
    make('dt',cell,name)
    values[name]=make('dd',cell)
  }
  const note=make('div',readout)
  note.className='survey-caption'
  const error=make('div',root)
  error.className='survey-alert'
  error.hidden=true
  error.setAttribute('role','alert')
  const edit=make('div',root)
  edit.className='survey-points'
  edit.hidden=true
  const coords=[]
  for(const label of ['A · X','A · Z','B · X','B · Z']){
    const pair=make('label',edit,label)
    const input=make('input',pair)
    Object.assign(input,{type:'number',min:-1000000,max:1000000,step:'any'})
    input.setAttribute('aria-label',label)
    coords.push(input)
    input.onkeydown=e=>{if(e.key==='Enter')setPoints()}
  }
  function button(target,name,click){
    const b=make('button',target,name)
    b.type='button'
    b.onclick=click
    return b
  }
  function alertUser(message){
    error.textContent=message
    error.hidden=!message
  }
  let from,to,prior,measured,drag,profile,mark=64,timer,frame=0,limit=0,saved
  const fix=n=>Number(n.toFixed(3))
  function numbers(){
    const list=[...from,...to]
    coords.forEach((el,i)=>{el.value=fix(list[i])})
  }
  function setPoints(){
    const [x,z,a,b]=coords.map(n=>n.valueAsNumber)
    if(!coords.every(n=>Number.isFinite(n.valueAsNumber)&&n.checkValidity())||Math.hypot(x-a,z-b)<.01){
      alertUser('Choose two positions at least 1 cm apart.')
      return
    }
    from=[x,z]
    to=[a,b]
    edit.hidden=true
    points.setAttribute('aria-expanded','false')
    alertUser('')
    fitLine()
  }
  button(edit,'Apply',setPoints)
  button(bar,'Done',()=>root.close())
  const play=button(bar,'Play',()=>{
    if(sea.playing)sea.pause()
    else sea.play()
    play.textContent=sea.playing?'Pause':'Play'
    measure()
  })
  button(bar,'Fit',()=>fitLine()).title='Frame the two endpoints'
  button(bar,'Reset',()=>reset()).title='Start with a line through this map'
  const points=button(bar,'X / Z',()=>{
    edit.hidden=!edit.hidden
    alertUser('')
    points.setAttribute('aria-expanded',String(!edit.hidden))
    if(!edit.hidden){numbers();coords[0].focus()}
  })
  points.title='Enter world coordinates in metres'
  const csv=button(bar,'CSV',()=>{
    measure()
    save(sectionCSV(profile),'text/csv;charset=utf-8','undavell-section.csv')
  })
  csv.title='Export the current 129 samples'
  const hint=make('div',root,'Drag across the water to measure. Move A or B to adjust.')
  hint.className='survey-hint'
  const cyan='#7ceede',yellow='#ffce88',white='#f4ffff',blue='#7cbbff'
  function context(el){
    const w=el.clientWidth,h=el.clientHeight
    const dpr=Math.min(2,window.devicePixelRatio||1)
    const width=Math.round(w*dpr),height=Math.round(h*dpr)
    if(el.width!==width||el.height!==height){el.width=width;el.height=height}
    const g=el.getContext('2d')
    g.setTransform(dpr,0,0,dpr,0,0)
    g.clearRect(0,0,w,h)
    g.font='12px system-ui'
    return {g,w,h}
  }
  function sceneKey(){
    const s=sea.settings
    return [s.scene,s.area,s.depthPaint,s.width,s.length,s.centerX,s.centerZ]
  }
  function fit(box){
    if(!root.open||!sheet.clientWidth)return
    const w=sheet.clientWidth,h=sheet.clientHeight
    const top=bar.getBoundingClientRect().bottom,bottom=panel.getBoundingClientRect().top
    const space=Math.min(36,Math.max(10,(bottom-top)*.19))
    const inset=Math.min(60,w*.14)
    const rect=[inset/w,(top+space)/h,1-inset/w,(bottom-space)/h]
    sea.look({altitude:2,yaw:0,pitch:75,fov:58})
    const [x,altitude,z]=fitDepthMap(sea.cameraBasis,box,rect)
    const [a,,b]=sea.cameraBasis.eye,v=sea.view
    sea.look({altitude:Math.max(1,altitude),x:v.x+x-a,z:v.z+z-b})
    measure()
  }
  function fitLine(){
    const [x,z]=from,[a,b]=to
    const pad=Math.max(.25,Math.min(1,Math.hypot(x-a,z-b)*.025))
    fit([Math.min(x,a)-pad,Math.min(z,b)-pad,Math.max(x,a)+pad,Math.max(z,b)+pad])
  }
  function reset(){
    const s=sea.settings
    const [l,b,r,t]=s.depthPaint?.bounds||(s.area==='infinite'?
      (s.scene==='ocean'?[-42,0,42,62]:[-21,-1,21,29]):
      [s.centerX-s.width/2,s.centerZ-s.length/2,s.centerX+s.width/2,s.centerZ+s.length/2])
    from=[l+(r-l)*.06,b+.45*(t-b)]
    to=[r-(r-l)*.06,b+.55*(t-b)]
    mark=64
    limit=0
    alertUser('')
    numbers()
    fitLine()
  }
  function plotMap(){
    const {g,w,h}=context(sheet)
    const p=mapProjection(sea.cameraBasis,w,h).point
    const a=p(...from),b=p(...to)
    const cursor=profile.points[mark],q=p(cursor.x,cursor.z)
    if(!a||!b)return
    g.beginPath()
    g.moveTo(...a);g.lineTo(...b)
    g.strokeStyle='#06253d98';g.lineWidth=5;g.stroke()
    g.setLineDash([8,4]);g.lineWidth=2;g.strokeStyle=white;g.stroke()
    g.setLineDash([])
    function marker(c,r,fill,label){
      g.beginPath();g.arc(...c,r,0,Math.PI*2)
      g.fillStyle=fill;g.fill()
      g.lineWidth=2;g.strokeStyle='#04283a';g.stroke()
      if(label){
        g.fillStyle='#082540';g.textAlign='center'
        g.font='bold 13px system-ui'
        g.fillText(label,c[0],c[1]+4.5)
      }
    }
    if(q)marker(q,7,cursor.wet?white:'#f37c6d')
    marker(a,15,cyan,'A')
    marker(b,15,yellow,'B')
  }
  const fmt=n=>n.toFixed(2)
  function describe(){
    const q=profile.points[mark]
    distance.textContent='A – B   '+fmt(profile.length)+' m'
    where.textContent=fmt(q.distance)+' m from A'
    const data=q.wet?[q.depth,q.optical,q.speed,q.height,q.bed,q.slope]:[]
    const units=[' m',' m',' m/s',' m',' m','°']
    Object.values(values).forEach((n,i)=>{n.textContent=q.wet?fmt(data[i])+units[i]:'—'})
    worst.textContent=profile.shallowest?'Min '+fmt(profile.shallowest.depth)+' m':'Dry line'
    note.textContent=!q.wet?'Dry or outside the water':!q.converged?'Steep wave · approximate surface':
      'X '+fmt(q.x)+'   Z '+fmt(q.z)+'   ·   '+fmt(q.along)+' m/s along A → B'
    chart.setAttribute('aria-valuenow',mark)
    chart.setAttribute('aria-valuetext',where.textContent+' · '+(q.wet?fmt(q[mode.value])+({depth:' m',height:' m',speed:' m/s',slope:'°'})[mode.value]:'dry'))
  }
  function plotGraph(){
    const {g,w,h}=context(chart)
    const lines={
      depth:[['height',cyan,1],['bed',yellow,-1],['optical',blue,-1]],
      height:[['height',cyan,1]],speed:[['speed',cyan,1],['along',yellow,1],['across',blue,1]],slope:[['slope',cyan,1]]
    }[mode.value]
    const title={depth:['Surface','Floor','Optical'],height:['Wave height · m'],speed:['Speed','Along','Across'],slope:['Normal tilt · degrees']}[mode.value]
    if(legend.dataset.mode!==mode.value){
      legend.replaceChildren()
      title.forEach((name,i)=>{make('span',legend,name).style.color=lines[i][1]})
      legend.dataset.mode=mode.value
    }
    const samples=profile.points
    let extent=.01
    for(const q of samples)if(q.wet)for(const [key] of lines)extent=Math.max(extent,Math.abs(q[key]))
    const peak=Number((extent*1.09).toPrecision(2))
    if(peak>limit||peak<limit*.45||!sea.playing)limit=peak
    const depth=mode.value==='depth',slope=mode.value==='slope'
    const top=depth?Math.max(.03,limit*.1,...samples.map(p=>p.wet?p.height*1.4:0)):limit
    const bottom=slope?0:-limit
    const x=i=>2+(w-4)*i/128
    const y=v=>8+(h-16)*(top-v)/(top-bottom)
    g.textAlign='right'
    g.fillStyle='#9cbdcc'
    for(let i=0;i<5;i++){
      const at=8+(h-16)*i/4
      g.fillStyle='#d6fdff17';g.fillRect(1,at,w-2,1)
    }
    const zero=y(0)
    g.fillStyle='#d1e8f84a';g.fillRect(1,zero,w-2,1)
    for(let i=0;i<128;i++){
      const a=samples[i],b=samples[i+1]
      if(!a.wet||!b.wet){
        g.fillStyle='#a7c5d314';g.fillRect(x(i),0,x(i+1)-x(i)+.25,h)
        continue
      }
      if(!depth)continue
      g.beginPath();g.moveTo(x(i),y(a.height));g.lineTo(x(i+1),y(b.height))
      g.lineTo(x(i+1),y(-b.bed));g.lineTo(x(i),y(-a.bed));g.closePath()
      g.fillStyle='#1fbab346';g.fill()
    }
    for(let j=0;j<lines.length;j++){
      const [key,color,sign]=lines[j]
      g.strokeStyle=color;g.lineWidth=2
      g.setLineDash(j===2?[5,4]:[])
      g.beginPath()
      let join=false
      for(const [i,p] of samples.entries()){
        if(!p.wet){join=false;continue}
        if(join)g.lineTo(x(i),y(p[key]*sign))
        else g.moveTo(x(i),y(p[key]*sign))
        join=true
      }
      g.stroke()
    }
    g.setLineDash([])
    g.fillStyle=white
    g.fillRect(x(mark)-.6,2,1.2,h-4)
    const q=samples[mark]
    if(q.wet){
      g.beginPath();g.arc(x(mark),y(q[lines[0][0]]),4,0,Math.PI*2);g.fill()
    }
    g.font='11px system-ui'
    g.lineWidth=3
    g.strokeStyle='#0c283e'
    for(const [v,t] of [[depth?0:top,depth?12:11],[bottom,h-4]]){
      const label=Number(v.toPrecision(2))+(slope?'°':mode.value==='speed'?' m/s':' m')
      g.strokeText(label,w-3,t);g.fillText(label,w-3,t)
    }
  }
  function show(){
    plotMap()
    plotGraph()
    describe()
  }
  function measure(){
    if(!root.open)return
    profile=waterSection(sea,{from,to})
    measured=sea.time
    show()
  }
  function screen(e){
    if(!root.open)return null
    const box=sheet.getBoundingClientRect()
    return planeCoordinates(sea.cameraBasis,(e.clientX-box.left)/box.width,(e.clientY-box.top)/box.height)
  }
  sheet.onpointerdown=e=>{
    const p=screen(e)
    if(!p||drag||e.button!==0)return
    sheet.setPointerCapture(e.pointerId)
    const f=mapProjection(sea.cameraBasis,sheet.clientWidth,sheet.clientHeight).point
    const gap=pt=>{const q=f(...pt);return q?Math.hypot(e.clientX-q[0],e.clientY-q[1]):Infinity}
    const a=gap(from),b=gap(to)
    drag={id:e.pointerId,start:p,from,to,side:Math.min(a,b)>27?'new':a<b?'from':'to'}
    alertUser('')
  }
  sheet.onpointermove=e=>{
    if(!drag||e.pointerId!==drag.id)return
    const p=screen(e)
    if(!p)return
    const a=drag.side==='from'?p:drag.side==='new'?drag.start:drag.from
    const b=drag.side==='from'?drag.to:p
    if(Math.hypot(a[0]-b[0],a[1]-b[1])<.01||[...a,...b].some(n=>Math.abs(n)>1e6))return
    from=a;to=b
    if(!edit.hidden)numbers()
    measure()
  }
  sheet.onlostpointercapture=()=>{drag=null}
  sheet.onpointercancel=()=>{if(drag){from=drag.from;to=drag.to;drag=null;numbers();measure()}}
  const select=i=>{mark=Math.max(0,Math.min(128,i));show()}
  chart.onpointerdown=e=>{chart.setPointerCapture(e.pointerId);chart.onpointermove(e)}
  chart.onpointermove=e=>{
    if(e.pointerType!=='mouse'&&!chart.hasPointerCapture(e.pointerId))return
    const r=chart.getBoundingClientRect()
    select(Math.round((e.clientX-r.left)/r.width*128))
  }
  chart.onkeydown=e=>{
    const value={ArrowLeft:mark-1,ArrowRight:mark+1,Home:0,End:128,PageUp:mark+8,PageDown:mark-8}[e.key]
    if(value!==undefined){e.preventDefault();select(value)}
  }
  mode.onchange=()=>{limit=0;measure()}
  function resize(){
    if(!root.open)return
    cancelAnimationFrame(frame)
    frame=requestAnimationFrame(()=>{if(root.open)fitLine()})
  }
  const layout=new ResizeObserver(resize)
  root.onclose=()=>{
    clearInterval(timer);cancelAnimationFrame(frame);layout.disconnect()
    saved={key:sceneKey(),from,to}
    sea.look(prior.view)
    prior.playing?sea.play():sea.pause()
    sheet.width=sheet.height=chart.width=chart.height=1
    drag=null
    refresh()
  }
  return ()=>{
    if(root.open||sea.settings.area==='tank')return
    prior={view:sea.view,playing:sea.playing}
    sea.pause()
    points.setAttribute('aria-expanded','false')
    edit.hidden=true;error.hidden=true;play.textContent='Play'
    root.showModal()
    if(saved&&sceneKey().every((v,i)=>v===saved.key[i])){from=saved.from;to=saved.to;fitLine()}
    else reset()
    layout.observe(sheet)
    timer=setInterval(()=>{
      if(root.open&&sea.playing&&!document.hidden&&measured!==sea.time)measure()
    },100)
  }
}

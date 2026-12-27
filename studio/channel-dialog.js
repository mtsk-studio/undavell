import {channelPath,waterChannel,joinChannel} from '../src/channel.js'
import {channelTemplate,resizeChannel,insertKnot,pathHistory} from './channel-tools.js'
import {channelDiagram} from './channel-view.js'

export function channelEditor(sea,{make,save,apply}){
  const recipes=new WeakMap()
  const root=make('dialog',document.body)
  root.id='channelEditor'
  root.setAttribute('aria-labelledby','courseTitle')
  const block=(parent,cls)=>{
    const el=make('div',parent)
    el.className=cls
    return el
  }
  function button(parent,text,action,help){
    const el=make('button',parent,text)
    el.type='button'
    el.onclick=action
    if(help)el.title=help
    return el
  }
  function select(parent,name,options,change){
    const el=make('select',parent)
    el.setAttribute('aria-label',name)
    for(const [key,title] of Object.entries(options))el.add(new Option(title,key))
    el.onchange=()=>change(el.value)
    return el
  }
  const head=block(root,'course-head')
  make('h2',head,'Shape a channel').id='courseTitle'
  const back=button(head,'Undo',()=>travel(false),'Undo path edit (Ctrl+Z)')
  const ahead=button(head,'Redo',()=>travel(true),'Redo path edit (Ctrl+Y)')
  const middle=block(root,'course-body')
  const space=block(middle,'course-space')
  const bar=block(space,'course-bar')
  const plan=button(bar,'Depth',()=>showWater(false))
  const show=button(bar,'Water',()=>showWater(true),'Preview the current style and light on the new bed')
  const play=button(bar,'Play',()=>motion(!running))
  const guides=button(bar,'Handles',()=>toggleGuides(!visible))
  const surface=block(space,'course-canvas')
  const diagram=channelDiagram(surface,make,sea,{
    resize:schedule,select:choose,move:movePoint,insert,remove
  })
  const info=block(space,'course-info')
  const stats=make('span',info)
  const samples=make('span',info)
  const side=block(middle,'course-options')
  const switcher=block(side,'course-number')
  const which=select(switcher,'Selected point',{},n=>choose(Number(n)))
  const add=button(switcher,'Insert',()=>insert(Math.min(index,value().points.length-2)),'Insert a point between two neighbours')
  const drop=button(switcher,'Remove',remove)
  const fields=[]
  const coords=block(side,'course-xy')
  const focus=()=>value().points[index]
  const round=n=>+n.toFixed(3)
  function number(parent,name,key,min,max,step,suffix,read,write,slider=true){
    const label=make('div',parent)
    label.className='course-field'
    const title=make('label',label,name)
    const output=make('input',label)
    Object.assign(output,{min,max,type:'number',step:'any',inputMode:min<0?'text':'decimal',id:'course-'+key})
    title.htmlFor=output.id
    make('span',label,suffix)
    const range=slider?make('input',label):null
    const sync=()=>{
      const n=round(read())
      if(document.activeElement!==output)output.value=n
      if(range){
        range.value=String(n)
        range.style.setProperty('--v',100*(range.valueAsNumber-min)/(range.max-min)+'%')
        range.setAttribute('aria-valuetext',n+' '+suffix)
      }
    }
    fields.push(sync)
    output.onfocus=()=>output.select()
    output.onchange=()=>{
      if(Number.isFinite(output.valueAsNumber))write(Math.min(max,Math.max(min,output.valueAsNumber)))
      output.value=round(read())
    }
    output.onkeydown=e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();output.value=round(read());output.blur()}
      else if(e.key==='Enter'){e.preventDefault();output.blur()}
    }
    if(!range)return
    let gesture
    Object.assign(range,{type:'range',min,max,step})
    range.setAttribute('aria-label',name)
    range.oninput=()=>write(range.valueAsNumber,gesture??={})
    range.onchange=range.onblur=()=>{gesture=null}
    return range
  }
  const pointControl=(parent,name,key,min,max,step,unit,slider)=>number(parent,name,key,min,max,step,unit,
    ()=>focus()[key],(n,id)=>movePoint({[key]:n},id),slider)
  pointControl(coords,'X','x',-100000,100000,.01,'m',false)
  pointControl(coords,'Z','z',-100000,100000,.01,'m',false)
  const wide=pointControl(side,'Width','width',.2,500,.1,'m')
  pointControl(side,'Depth','depth',.05,60,.05,'m')
  pointControl(side,'Current','speed',-3,3,.05,'m/s')
  const profile=block(side,'course-profile')
  make('strong',profile,'Banks and bed')
  function global(name,key,min,max,step,unit,factor=1){
    number(profile,name,key,min,max,step,unit,()=>value()[key]*factor,(n,token)=>commit({...value(),[key]:n/factor},token))
  }
  global('Bank width','bank',5,100,1,'%',100)
  global('Bend smoothing','smooth',0,100,1,'%',100)
  global('Outside depth','background',0,60,.05,'m')
  const flags=block(side,'course-flags')
  for(const [key,text] of Object.entries({currents:'Create matching currents',fit:'Fit water to map bounds',link:'Use this bed underwater'})){
    const label=make('label',flags)
    const field=make('input',label)
    field.type='checkbox'
    field.id='course-'+key
    make('span',label,text)
    field.onchange=()=>commit({...value(),[key]:field.checked})
    fields.push(()=>{field.checked=value()[key]})
  }
  const box=make('details',side)
  make('summary',box,'Map bounds and resolution')
  const rect=block(box,'course-xy')
  function extents(){
    const [x,z,r,f]=value().bounds
    return [(x+r)/2,(z+f)/2,r-x,f-z]
  }
  ;['Centre X','Centre Z','Map width','Map length'].forEach((title,i)=>{
    number(rect,title,'map'+i,i<2?-100000:1,i<2?100000:200000,.5,'m',()=>extents()[i],n=>{
      const e=extents()
      e[i]=n
      const [x,z,w,h]=e
      commit(()=>resizeChannel(value(),[x-w/2,z-h/2,x+w/2,z+h/2]))
    },false)
  })
  const quality=select(box,'Channel map resolution',{64:'64 samples · Draft',128:'128 samples',192:'192 samples',256:'256 samples · Fine'},n=>commit({...value(),resolution:Number(n)}))
  fields.push(()=>{
    const n=value().resolution
    if(!Array.from(quality.options).some(o=>o.value===String(n)))quality.add(new Option(n+' samples',n))
    quality.value=n
  })
  make('small',box,'Resizing scales the points with the map. Resolution follows the longer edge. A depth of zero cuts out the water. Your project supplies any dry ground.')
  const join=button(box,'Join existing river',()=>{
    joining=!joining
    join.setAttribute('aria-pressed',String(joining))
    join.textContent=joining?'Joining · cancel join':'Join existing river'
    last=null
    describe();schedule()
  },'Keep deeper water from both channels. Existing currents stay active.')
  let joining=false
  const resolveCourse=path=>joining?joinChannel(path,sea.settings):waterChannel(path)
  const tools=block(side,'course-files')
  const preset=select(tools,'Channel templates',{'':'New path…',bend:'River bend',mouth:'Estuary',stream:'Stream'},kind=>{
    if(kind)commit(()=>channelTemplate(sea.settings,kind,value().bounds),null,0)
    preset.value=''
  })
  preset.options[0].disabled=true
  button(tools,'Save path',()=>save(JSON.stringify({format:'undavell-channel',version:1,path:value()},null,2),'application/json','undavell-channel.json'))
  const input=make('input',tools)
  Object.assign(input,{type:'file',accept:'application/json,.json',hidden:true})
  button(tools,'Load path',()=>input.click())
  input.onchange=async()=>{
    const f=input.files[0],opened=history
    input.value=''
    if(!f)return
    try{
      if(f.size>65536)throw RangeError('Select a path file smaller than 64 KB.')
      const data=JSON.parse(await f.text())
      if(!root.open||opened!==history)return
      if(data.format!=='undavell-channel'||data.version!==1)throw TypeError('Select a saved channel path.')
      commit(data.path,null,0)
    }catch(e){message(e.message)}
  }
  const foot=block(root,'course-actions')
  const notice=make('span',foot)
  notice.setAttribute('role','status')
  const actions=block(foot,'course-buttons')
  button(actions,'Cancel',()=>root.close())
  const accept=button(actions,'Apply channel',()=>{
    try{
      const patch=resolveCourse(value())
      apply(patch)
      if(!joining)remember(value())
      root.close()
    }catch(e){message(e.message)}
  })
  accept.id='applyChannel'
  let history,index=0,frame=0,live=false,running=false,visible=true,resume=false,last,patch
  const value=()=>history.value
  function remember(path){
    if(path&&sea.settings.depthPaint)recipes.set(sea.settings.depthPaint,channelPath(path))
  }
  function message(text){
    notice.textContent=text
    notice.classList.add('course-error')
  }
  function describe(){
    const path=value()
    const changes=[]
    if(path.currents&&sea.settings.zones.length)changes.push('zones')
    if(sea.settings.depthPaint)changes.push('depth map')
    const hint=changes.length?'Replaces the current '+changes.join(' and ')+'. Undo is available.':
      'Drag a point or its gold width handle. Double-click a line to insert a point.'
    notice.textContent=joining?'Join keeps the deeper bed at every point. Save the branch path separately to edit again.':hint
    notice.classList.remove('course-error')
  }
  function schedule(){
    if(!frame&&root.open)frame=requestAnimationFrame(draw)
  }
  function draw(){
    frame=0
    if(!root.open)return
    const path=value()
    try{
      if(path!==last){
        patch=resolveCourse(path)
        last=path
      }
      const {width,height}=patch.depthPaint
      stats.textContent=round(path.bounds[2]-path.bounds[0])+' × '+round(path.bounds[3]-path.bounds[1])+' m'
      samples.textContent=width+' × '+height+'  ·  '+(path.currents?path.points.length-1+' currents':'Keep zones')
      accept.disabled=false
    }catch(e){
      accept.disabled=true
      message(e.message)
      // Keep the handles editable even when a very thin channel misses
      // every sample or when the entire path is outside the map.
      patch={depthPaint:{width:2,height:2,data:[0,0,0,0],bounds:path.bounds}}
      last=null
      if(live)showWater(false)
    }
    try{diagram.update(path,index,patch)}
    catch(e){
      if(live)showWater(false)
      message('Preview unavailable. '+e.message)
    }
  }
  function sync(){
    const {points,bounds}=value()
    index=Math.min(points.length-1,Math.max(0,index))
    if(which.options.length!==points.length){
      which.replaceChildren()
      points.forEach((_,i)=>which.add(new Option('Point '+(i+1)+' / '+points.length,i)))
    }
    which.value=index
    wide.max=Math.min(500,Math.max(10,round(Math.min(bounds[2]-bounds[0],bounds[3]-bounds[1])),...points.map(p=>p.width)))
    back.disabled=!history.back
    ahead.disabled=!history.ahead
    add.disabled=points.length>=9
    drop.disabled=points.length<=2
    for(const sync of fields)sync()
    describe()
    schedule()
  }
  function choose(i){
    index=i
    sync()
  }
  function travel(redo){
    redo?history.redo():history.undo()
    sync()
  }
  function commit(change,id,focus=index){
    try{
      history.change(typeof change==='function'?change():change,id)
      choose(focus)
    }catch(e){sync();message(e.message)}
  }
  function movePoint(patch,group){
    const old=focus()
    if(Object.entries(patch).every(([k,v])=>Math.abs(old[k]-v)<1e-8))return
    const points=value().points.slice()
    points[index]={...old,...patch}
    commit({...value(),points},group)
  }
  function insert(i,t){
    if(value().points.length<9)commit(()=>insertKnot(value(),i,t),null,i+1)
  }
  function remove(){
    if(value().points.length>2)commit({...value(),points:value().points.filter((_,i)=>i!==index)})
  }
  function toggleGuides(on){
    visible=on
    guides.setAttribute('aria-pressed',String(on))
    diagram.guides(visible)
  }
  function motion(start){
    running=start
    play.textContent=start?'Pause':'Play'
    diagram.motion(start)
  }
  function showWater(on){
    live=on
    plan.setAttribute('aria-pressed',String(!live))
    show.setAttribute('aria-pressed',String(live))
    play.hidden=!on
    if(!live)motion(false)
    diagram.mode(on)
  }
  root.onkeydown=e=>{
    if(!e.ctrlKey&&!e.metaKey||e.target.matches('input[type=number]'))return
    const key=e.key.toLowerCase()
    if(key==='z'||key==='y'){
      e.preventDefault()
      travel(e.shiftKey||key==='y')
    }
  }
  root.onclose=()=>{
    if(frame)cancelAnimationFrame(frame)
    frame=0
    diagram.stop()
    last=patch=history=null
    if(resume)sea.play()
  }
  function open(mode){
    if(root.open||history||sea.settings.area==='tank')return
    const s=sea.settings
    joining=false;join.hidden=!s.depthPaint;join.setAttribute("aria-pressed","false");join.textContent="Join existing river"
    try{history=pathHistory(recipes.get(s.depthPaint)||channelTemplate(s))}
    catch{history=pathHistory(channelTemplate({...s,depthPaint:null,area:'infinite'}))}
    resume=sea.playing
    sea.pause()
    root.showModal()
    side.scrollTop=0
    diagram.start()
    showWater(mode==='water')
    toggleGuides(true)
    choose(0)
    ;(live?show:plan).focus({preventScroll:true})
  }
  return {open,remember,read:()=>recipes.get(sea.settings.depthPaint)}
}

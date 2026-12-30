import {blendWater,waterMaterials} from './undavell.js'
import {compareWater} from './compare.js'

// Snapshots share immutable painted maps. A dragged slider contributes one
// record per gesture instead of filling history with intermediate frames.
export function editHistory(limit=40){
  const back=[],next=[]
  let current,gesture
  function record(settings,baseline,group){
    if(current?.settings===settings)return
    const changed=current&&Object.keys(settings).some(k=>current.settings[k]!==settings[k]&&(k!=='weatherTrack'||settings[k].some((v,i)=>current.settings[k][i]!==v)))
    if(changed){
      if(!group||group!==gesture){
        back.push(current)
        if(back.length>limit)back.shift()
      }
      next.length=0
    }
    current={settings,baseline}
    gesture=group
  }
  function travel(source,target){
    if(!source.length)return
    gesture=undefined
    target.push(current)
    current=source.pop()
    return current
  }
  return {record,undo:()=>travel(back,next),redo:()=>travel(next,back),end:()=>{gesture=undefined},
    reset(){back.length=next.length=0;current=gesture=undefined},
    get canUndo(){return !!back.length},get canRedo(){return !!next.length}}
}
export function authoring(sea,{$,on,make,restore,apply,search,select}){
  const history=editHistory()
  const panel=$('panel'),input=$('findTool'),results=$('toolMatches')
  let gesture,restoring=false
  function buttons(){
    $('backEdit').disabled=!history.canUndo
    $('nextEdit').disabled=!history.canRedo
  }
  function move(forward){
    const state=forward?history.redo():history.undo()
    if(!state)return
    restoring=true
    try{restore(state)}finally{restoring=false;buttons()}
  }
  on('backEdit',()=>move(false))
  on('nextEdit',()=>move(true))
  document.addEventListener('input',e=>{
    if(e.target.matches('input[type=range],input[type=color]'))gesture=e.target
  },true)
  const finish=()=>{gesture=undefined;history.end()}
  document.addEventListener('change',finish)
  document.addEventListener('pointerup',finish)
  document.addEventListener('pointercancel',finish)
  function update(baseline,group){
    if(restoring||$('code').open)return
    history.record(sea.settings,baseline,group??gesture)
    buttons()
    if(rack.isConnected)show()
  }
  function clear(){
    input.value=''
    results.hidden=true
    $('fields').hidden=$('customView').hidden=$('tabs').hidden=false
    results.replaceChildren()
    $('fields').dispatchEvent(new Event('undavell-reveal'))
  }
  document.addEventListener('keydown',e=>{
    if(panel.hidden||document.querySelector('dialog[open]'))return
    if(e.key==='Escape'&&!results.hidden){
      e.preventDefault();e.stopImmediatePropagation();clear();input.focus();return
    }
    if(e.target.matches('input[type=text],input[type=number],input[type=search],textarea'))return
    if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){
      e.preventDefault()
      move(e.shiftKey||e.key.toLowerCase()==='y')
    }else if(e.key==='/'){e.preventDefault();input.focus()}
  })
  input.oninput=()=>{
    const words=input.value.trim().toLowerCase().split(/\s+/)
    if(!words[0])return clear()
    results.hidden=false
    $('fields').hidden=$('customView').hidden=$('tabs').hidden=true
    results.replaceChildren()
    for(const [tab,label,key] of search()){
      const section=tab==='Sky'?'Lighting':tab==='Dive'&&sea.settings.area==='tank'?'Aquarium':tab
      const text=(tab+' '+section+' '+label+' '+key).toLowerCase()
      if(!words.every(w=>text.includes(w)))continue
      const b=make('button',results,label)
      make('small',b,section)
      b.onclick=()=>{clear();select(tab,key)}
    }
    if(!results.children.length)make('p',results,'No matching controls in this view.')
  }
  input.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();results.querySelector('button')?.click()}
    if(e.key==='ArrowDown'){e.preventDefault();results.querySelector('button')?.focus()}
  }
  function material(parent){
    const row=make('label',parent,'Optical recipe')
    const menu=make('select',row)
    menu.setAttribute('aria-label','Optical recipe')
    make('option',menu,'Custom').value=''
    menu.options[0].disabled=true
    const names={clear:'Original',blue:'Blue water',jade:'Jade',slate:'Storm slate',amber:'Amber',pearl:'Pearlescent'}
    for(const [id,name] of Object.entries(names))make('option',menu,name).value=id
    const match=()=>menu.value=Object.keys(waterMaterials).find(id=>Object.entries(waterMaterials[id]).every(([k,v])=>sea.settings[k]===v))||''
    match()
    menu.onchange=()=>{if(menu.value)apply(waterMaterials[menu.value],true)}
    return match
  }
  const slots={},rack=document.createElement('div')
  rack.className='mixer'
  make('small',rack,'Capture A, edit your water, then capture B. Blend them here and save the result in My looks.')
  const pair=make('div',rack)
  const scope=make('select',make('label',rack,'Blend'))
  scope.setAttribute('aria-label','Blend controls')
  for(const [id,label] of Object.entries({all:'All three groups',finish:'Appearance',motion:'Motion',lighting:'Lighting'}))make('option',scope,label).value=id
  const line=make('div',rack)
  const range=make('input',line),mixLabel=make('output',rack)
  const compare=make('button',rack,'Compare A and B')
  compare.id='openComparison'
  const openPair=compareWater(sea,{make,choose:key=>{
    range.value=key==='A'?0:100
    mix()
  }})
  compare.onclick=()=>openPair(readMix())
  Object.assign(range,{type:'range',min:0,max:100,step:1,value:0})
  range.setAttribute('aria-label','Mix from A to B')
  function show(){
    compare.disabled=range.disabled=!(slots.A&&slots.B)
    range.style.setProperty('--v',range.value+'%')
    mixLabel.value=range.disabled?(slots.A?'Capture B to blend':slots.B?'Capture A to blend':'Capture two looks'):(100-range.value)+'% A   ·   '+range.value+'% B'
    if(!range.disabled){
      const patch=blendWater(slots.A,slots.B,+range.value/100,scope.value)
      if(Object.keys(patch).some(k=>patch[k]!==sea.settings[k]&&
        (k!=='colorRamp'||JSON.stringify(patch[k])!==JSON.stringify(sea.settings[k]))))mixLabel.value='Custom · move to blend'
    }
  }
  function mix(){
    if(!range.disabled)apply(blendWater(slots.A,slots.B,+range.value/100,scope.value))
    show()
  }
  scope.onchange=range.oninput=mix
  pair.className='pair'
  const renderSlot={}
  for(const key of ['A','B']){
    const slot=make('div',pair)
    const capture=make('button',slot,'Capture '+key)
    const recall=make('button',slot,'Use '+key)
    renderSlot[key]=()=>{
      const s=slots[key]
      capture.textContent=(s?'Replace ':'Capture ')+key
      const stops=s?.rampAmount&&s.colorRamp?.stops
      slot.style.setProperty('--near',stops?.[0]?.color||s?.shoal||'')
      slot.style.setProperty('--far',stops?.at?.(-1)?.color||s?.deep||'')
      slot.classList.toggle('captured',!!s)
      recall.disabled=!s
    }
    renderSlot[key]()
    capture.onclick=()=>{
      // Blend slots never need full-resolution depth maps, timelines or
      // masks. Keep those on the active project only.
      slots[key]=blendWater(sea.settings,sea.settings,0)
      renderSlot[key]()
      range.value=key==='A'?0:100
      show()
    }
    recall.onclick=()=>{
      range.value=key==='A'?0:100
      apply(blendWater(slots[key],slots[key],0,scope.value))
      show()
    }
  }
  function readMix(){
    return {A:slots.A||null,B:slots.B||null,scope:scope.value,percent:range.valueAsNumber}
  }
  function loadMix(data){
    history.reset()
    clear()
    for(const key of ['A','B']){
      slots[key]=data[key]
      renderSlot[key]()
    }
    scope.value=data.scope
    range.value=data.percent
    show()
  }
  show()
  make('small',rack,'The scene, wave model, time, weather, physics and map stay in place. Save a project to keep both slots.')
  return {update,clear,material,readMix,loadMix,mountMix:container=>{container.append(rack);show()}}
}

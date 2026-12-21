import {scenes} from './undavell.js'
import {workspaceJSON,readWorkspace,cameraBookmark} from './project-file.js'
import {renderDialog} from './render-dialog.js'
import {starterProjects,starterProject} from './studies.js'

export function projectEditor(sea,{read,load,recall,save,make}){
  const localKey='undavell.recovery.v1'
  const root=document.createElement('div')
  root.className='project-editor'
  function row(){
    const node=make('div',root)
    node.className='project-row'
    return node
  }
  function button(parent,title,fn,description){
    const node=make('button',parent,title)
    node.type='button'
    node.onclick=fn
    if(description)node.title=description
    return node
  }
  function name(parent,label){
    const n=make('input',parent)
    n.type='text'
    n.maxLength=64
    n.placeholder=label
    n.setAttribute('aria-label',label)
    n.onkeydown=e=>{
      if(e.key==='Enter'){e.preventDefault();n.blur()}
      if(e.key==='Escape'){e.stopPropagation();n.blur()}
    }
    return n
  }
  let views=[],previous,revision=0,source,signature,restoring=false
  const title=name(root,'Project name')
  title.value='Untitled water'
  const actions=row()
  const picker=make('input',root)
  picker.type='file'
  picker.accept='.json,application/json'
  picker.hidden=true
  picker.onchange=async()=>{
    const file=picker.files[0]
    picker.value=''
    if(!file)return
    try{
      if(file.size>8*1024*1024)throw Error('Choose an Undavell project under 8 MB.')
      const text=await file.text()
      open(readWorkspace(JSON.parse(text)))
    }catch(error){report(error.message,true)}
  }
  const projectName=()=>title.value.trim()||'Untitled water'
  const download=button(actions,'Save project',()=>{
    const filename=projectName().toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'')||'water'
    const text=workspaceJSON(snapshot())
    save(text,'application/json',filename+'.undavell.json')
    report('Project prepared · '+Math.ceil(new Blob([text]).size/1024)+' KB')
  })
  download.className='project-primary'
  button(actions,'Open project',()=>picker.click())
  const movie=renderDialog(sea,{make,snapshot})
  const render=button(root,'Render image or clip',movie,'Render the water from one camera or move between saved views')
  const back=button(root,'Return to previous project',()=>open(previous))
  back.hidden=true
  const message=make('small',root)
  message.setAttribute('role','status')
  message.hidden=true
  make('small',root,'Projects keep water, keyframes, cameras, pins and both mix slots. Export gives you the water for your website.')
  const examples=make('details',root)
  make('summary',examples,'Try an example project')
  const sample=make('div',examples)
  sample.className='project-row'
  const options=starterProjects()
  const choice=make('select',sample)
  choice.setAttribute('aria-label','Example project')
  for(const [id,[name,style]] of Object.entries(options))choice.add(new Option(name+' · '+style,id))
  button(sample,'Try it',()=>{
    try{
      open(starterProject(choice.value,sea.settings.quality))
      report('Opened '+projectName()+'. Use Return to restore your last project.')
    }catch(e){report(e.message,true)}
  })
  const description=make('small',examples)
  choice.onchange=()=>{description.textContent=options[choice.value][2]}
  choice.onchange()

  const viewTitle=make('h3',root,'Saved views')
  const camera=row()
  const viewName=name(camera,'View name')
  const add=button(camera,'Store view',()=>{
    if(views.length>=12)return
    const name=viewName.value.trim()||'View '+(views.length+1)
    views.push({...cameraBookmark(sea),name})
    viewName.value=''
    revision++
    draw()
    report('Saved '+name+' in this project.')
  })
  const list=make('div',root)
  list.className='project-views'
  const hint=make('small',root)
  function draw(){
    const s=sea.settings
    viewTitle.textContent='Saved views · '+views.length+' / 12'
    add.disabled=views.length>=12||sea.navigation.active
    render.disabled=sea.navigation.active
    const incompatible=views.some(c=>c.scene!==s.scene||c.area!==s.area)
    hint.textContent=sea.navigation.active?'Leave the helm to store a free camera view.':
      incompatible?'Switch to the saved scene and water area to recall its view.':
      'Move the camera, then store the angle. Each view belongs to its scene and water area.'
    list.replaceChildren()
    for(const [index,c] of views.entries()){
      const node=make('div',list)
      node.className='project-row'
      const go=button(node,'',()=>{recall(c);report('Camera · '+c.name)})
      go.className='project-view'
      go.disabled=c.scene!==s.scene||c.area!==s.area
      make('span',go,c.name)
      make('small',go,scenes[c.scene][0]+' · '+(c.framing?'Tank':c.view.altitude.toFixed(1)+' m'))
      const replace=button(node,'Update',()=>{
        views[index]={...cameraBookmark(sea),name:viewName.value.trim()||c.name}
        viewName.value=''
        revision++
        draw()
        report('Updated '+views[index].name)
      },'Replace the saved camera and optional name')
      replace.disabled=go.disabled||sea.navigation.active
      const drop=button(node,'×',()=>{
        views.splice(index,1)
        revision++
        draw()
      })
      drop.setAttribute('aria-label','Delete view '+c.name)
    }
  }

  make('h3',root,'Recovery on this device')
  const local=row()
  const auto=make('input',make('label',local,'Autosave'))
  auto.type='checkbox'
  const recover=button(local,'Open draft',()=>{
    try{
      const data=JSON.parse(localStorage.getItem(localKey))
      if(!data)throw Error('No saved draft in this browser.')
      open(readWorkspace(data.workspace))
    }catch(error){report(error.message,true)}
  })
  button(local,'Save draft',()=>store())
  const stamp=make('small',root)
  function status(){
    try{
      const data=JSON.parse(localStorage.getItem(localKey))
      recover.disabled=!data
      stamp.textContent=data?'Draft · '+data.workspace.title+' · '+new Date(data.saved).toLocaleString():'No draft yet. Save a file to move between browsers.'
    }catch{
      recover.disabled=true
      stamp.textContent='Draft unavailable. Save the project as a file.'
    }
  }
  auto.onchange=()=>{
    if(auto.checked)store()
    else report('Autosave is off. Your saved draft is still available.')
  }
  make('small',root,'One local draft per browser. Autosave replaces it after edits. Temporary props, manual steering and splashes restart on open.')
  function report(text,error=false){
    message.hidden=false
    message.textContent=text
    message.classList.toggle('failed',error)
  }
  function snapshot(){
    return {...read(),title:projectName(),settings:sea.settings,views:views.slice(),
      camera:cameraBookmark(sea),playing:sea.playing,environment:sea.environmentEnabled,
      playback:sea.capturePlayback()}
  }
  function open(data,first=false){
    const old=first?null:snapshot()
    restoring=true
    try{
      title.value=data.title
      views=data.views.slice()
      viewName.value=''
      auto.checked=false
      load(data)
      previous=old
      back.hidden=!old
      if(old)back.textContent='Return to '+old.title
      const sampleId=Object.keys(options).find(id=>options[id][0]===data.title)
      if(sampleId){choice.value=sampleId;choice.onchange()}
      revision++
      draw()
      report('Opened '+data.title)
    }finally{restoring=false}
  }
  function store(onlyChanges=false){
    // Detect edits without serializing a large depth map every few seconds.
    // Advancing the ocean by itself is not an edit.
    if(restoring||document.querySelector('dialog[open]'))return
    const data=snapshot()
    const stampKey=JSON.stringify([revision,data.title,data.camera,data.keepMotion,data.pins,data.mix,
      data.playing,data.environment,data.playback.sequencePlaying])
    if(onlyChanges&&source===sea.settings&&signature===stampKey)return
    try{
      localStorage.setItem(localKey,'{"saved":'+Date.now()+',"workspace":'+workspaceJSON(data)+'}')
      source=sea.settings
      signature=stampKey
      status()
      if(!onlyChanges)report('Saved in this browser.')
    }catch{
      auto.checked=false
      report('Could not store this draft. Use Save project to keep a file.',true)
      stamp.textContent='Autosave stopped. Storage is full or disabled.'
    }
  }
  setInterval(()=>{if(auto.checked&&!document.hidden)store(true)},6000)
  window.addEventListener('pagehide',()=>{if(auto.checked)store(true)})
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&auto.checked)store(true)})
  return {
    mount(parent){parent.append(root);draw();status()},
    sync(){if(root.isConnected&&!restoring)draw()},
    snapshot,
    open
  }
}

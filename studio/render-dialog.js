import {movieRenderer,needsMatte} from './render.js'

export function renderDialog(sea,{make,snapshot}){
  const film=movieRenderer()
  const dialog=make('dialog',document.body)
  dialog.className='floating'
  dialog.id='renderWater'
  const top=make('div',dialog)
  top.className='row'
  make('h2',top,'Render water').id='renderHeading'
  dialog.setAttribute('aria-labelledby','renderHeading')
  const close=make('button',top,'Close')
  const fields=make('fieldset',dialog)
  function menu(name,items){
    const item=make('label',fields,name)
    const control=make('select',item)
    control.setAttribute('aria-label',name)
    for(const [id,label] of items)make('option',control,label).value=id
    return control
  }
  const format=menu('Output',[['webm','Video · WebM'],['png','Still · PNG'],['zip','PNG sequence · ZIP']])
  if(typeof VideoEncoder==='undefined'||typeof VideoFrame==='undefined'){
    format.options[0].disabled=true
    format.value='png'
  }
  const aspect=menu('Frame',[['wide','16:9 · Wide'],['tall','9:16 · Tall'],['square','1:1 · Square']])
  const compression=menu('Video quality',[['detail','Fine water detail'],['compact','Smaller file']])
  const size=menu('Resolution',[[360,'360p · Draft'],[540,'540p'],[720,'720p · HD'],[1080,'1080p · Full HD'],[2160,'2160p · Still']])
  size.value=720
  const quality=menu('Water detail',[['low','Low'],['balanced','Balanced'],['high','High'],['ultra','Ultra']])
  const fps=menu('Frame rate',[12,24,25,30,60].map(n=>[n,n+' fps']))
  fps.value=24
  const seconds=make('input',make('label',fields,'Duration (s)'))
  Object.assign(seconds,{type:'number',min:.25,max:30,step:.25,value:4})
  seconds.setAttribute('aria-label','Duration in seconds')
  const first=menu('Start view',[])
  const last=menu('End view',[])
  const keys=menu('Timeline',[['current','From playhead'],['start','From start'],['hold','Hold current frame']])
  const backdrop=menu('Video backdrop',[['studio','Studio gradient'],['color','Solid color']])
  const color=make('input',make('label',fields,'Backdrop color'))
  color.type='color'
  color.value='#213b68'
  color.setAttribute('aria-label','Backdrop color')
  const note=make('small',dialog)
  const preview=make('div',dialog)
  preview.className='render-preview'
  const meter=make('progress',dialog)
  meter.setAttribute('aria-label','Frames rendered')
  const status=make('output',dialog)
  status.setAttribute('role','status')
  const actions=make('div',dialog)
  actions.className='render-actions'
  const begin=make('button',actions,'Render')
  const download=make('a',actions,'Download')
  let task,workspace,views,url
  function clear(){
    if(url)URL.revokeObjectURL(url)
    url=null
    download.removeAttribute('href')
    download.hidden=true
    preview.replaceChildren()
    meter.hidden=true
    preview.hidden=true
  }
  function options(){
    const still=format.value==='png',h=+size.value,w=aspect.value==='square'?h:h*16/9
    const horizontal=aspect.value!=='tall'
    const start=views[Number(first.value)||0],end=still||last.value==='stay'?start:views[Number(last.value)||0]
    return {workspace,format:format.value,compression:compression.value,width:horizontal?w:h,height:horizontal?h:w,
      fps:+fps.value,duration:still?1:seconds.valueAsNumber,quality:quality.value,start,end,
      background:backdrop.value==='color'?color.value:null,animation:still?'hold':keys.value}
  }
  function describe(){
    const still=format.value==='png'
    size.options[4].disabled=!still
    compression.parentElement.hidden=format.value!=='webm'
    backdrop.parentElement.hidden=format.value!=='webm'||!needsMatte(workspace)
    color.parentElement.hidden=backdrop.parentElement.hidden||backdrop.value!=='color'
    if(!still&&+size.value===2160)size.value=1080
    for(const input of [seconds,fps,last])input.parentElement.hidden=still
    keys.parentElement.hidden=still||!workspace.settings.timeline?.enabled
    const opt=options()
    const count=still?1:Math.round(opt.fps*opt.duration)
    begin.disabled=(!still&&(!seconds.validity.valid||!Number.isFinite(count)))||!opt.start||!opt.end
    status.textContent=opt.width+' × '+opt.height+' px'+(still?'':begin.disabled?' · Enter 0.25–30 seconds':' · '+count+' frames')
    const frameInfo=still?'Save the current moment at a chosen resolution.':
      format.value==='zip'?'Full-color PNGs preserve transparency. Use short clips for the 384 MB archive limit.':
      'Silent video. Use PNG for transparent backgrounds. Slower devices take longer to render.'
    const s=workspace.settings
    const noCodec=format.options[0].disabled?'Video encoding unavailable here. ':''
    const slow=s.speed===0&&!still?'Motion speed is zero. ':''
    const movement=first.options.length<2&&!still?' Store another view in Project to animate the camera.':''
    note.textContent=noCodec+slow+frameInfo+movement+
      (s.object!=='none'?' Test objects restart.':'')
  }
  fields.oninput=()=>{clear();describe()}
  function release(){
    clear()
    if(workspace?.playing)sea.play()
    workspace=null
  }
  function cancel(){
    if(!task)return
    task.abort()
    close.disabled=begin.disabled=true
    status.textContent='Canceling…'
  }
  close.onclick=()=>task?cancel():dialog.close()
  dialog.onclose=release
  dialog.oncancel=e=>{if(task){e.preventDefault();cancel()}}
  begin.onclick=async()=>{
    if(task){cancel();return}
    clear()
    const opt=options()
    task=new AbortController()
    fields.disabled=true
    close.hidden=true
    begin.textContent='Cancel'
    status.textContent='Preparing water…'
    const monitor=make('canvas',preview)
    const scale=Math.min(1,560/opt.width,320/opt.height)
    monitor.width=Math.round(opt.width*scale)
    monitor.height=Math.round(opt.height*scale)
    const context=monitor.getContext('2d')
    const start=performance.now()
    function progress(frame,count,surface){
      preview.hidden=meter.hidden=false
      meter.max=count
      meter.value=frame
      context.clearRect(0,0,monitor.width,monitor.height)
      context.drawImage(surface,0,0,monitor.width,monitor.height)
      status.textContent='Frame '+frame+' of '+count+' · '+((performance.now()-start)*.001).toFixed(1)+' s'
    }
    try{
      await new Promise(done=>setTimeout(done,30))
      const file=await film.render({...opt,progress,signal:task.signal})
      if(task.signal.aborted)throw new DOMException('Render canceled.','AbortError')
      const prefix=workspace.title.toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'')||'water'
      url=URL.createObjectURL(file)
      download.href=url
      download.download=prefix+'-'+opt.width+'x'+opt.height+'.'+opt.format
      download.textContent='Save '+opt.format.toUpperCase()
      download.hidden=preview.hidden=false
      meter.hidden=true
      if(opt.format!=='zip'){
        preview.replaceChildren()
        const player=make(opt.format==='webm'?'video':'img',preview)
        player.controls=player.playsInline=true
        player.alt='Rendered water preview'
        player.src=url
      }
      status.textContent='Ready · '+opt.width+' × '+opt.height+' · '+(file.size/1e6).toFixed(2)+' MB'
    }catch(error){
      clear()
      status.textContent=task.signal.aborted?'Render canceled.':error.message
    }finally{
      task=null
      fields.disabled=begin.disabled=close.hidden=close.disabled=false
      begin.textContent='Render'
      actions.scrollIntoView({block:'nearest'})
    }
  }
  return ()=>{
    if(dialog.open||task)return
    workspace=snapshot()
    sea.pause()
    const now=workspace.camera
    views=[now,...workspace.views.filter(c=>c.area===now.area&&c.scene===now.scene&&
      (now.area!=='tank'||c.tankView===now.tankView)&&!!c.framing===!!now.framing)]
    first.replaceChildren()
    last.replaceChildren()
    make('option',last,'Stay still').value='stay'
    views.forEach((view,i)=>{
      for(const menu of [first,last])make('option',menu,i?view.name:'Current camera').value=i
    })
    quality.value=sea.stats.quality
    clear()
    describe()
    dialog.showModal()
  }
}

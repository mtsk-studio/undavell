import {waterMaps} from '../src/bake.js'
import {mapBudget,writeMaps} from './map-job.js'

export function mapExporter(sea,save,changePlayback){
  const el=id=>document.getElementById(id)
  const root=el('mapExport'),fields=el('mapFields'),preview=el('mapCanvas'),message=el('mapInfo')
  const selector=el('mapPreview'),cursor=el('mapTime'),button=el('playMaps')
  const picks=[...root.querySelectorAll('input[type=checkbox][value]')]
  const ctx=preview.getContext('2d',{alpha:false})
  const scratch=document.createElement('canvas')
  const pencil=scratch.getContext('2d',{alpha:false})
  let active=false,hold,running,playing=false,request,stamp,plan,job,raw,owner
  let working=null,serial=0
  const setText=(text,error=false)=>{
    message.textContent=text
    message.toggleAttribute('data-error',error)
  }
  function fit(){
    const s=sea.settings
    let x=s.centerX,z=s.centerZ,size=s.area==='infinite'?48:Math.max(s.width,s.length)
    if(s.depthPaint&&s.area!=='tank'){
      const [a,b,c,d]=s.depthPaint.bounds
      x=(a+c)/2;z=(b+d)/2;size=Math.max(c-a,d-b)
    }else if(s.zones.length&&s.area==='infinite'){
      const xs=[],zs=[]
      for(const {x0,x1,z0,z1,radius:r} of s.zones){
        xs.push(x0-r,x0+r,x1-r,x1+r)
        zs.push(z0-r,z0+r,z1-r,z1+r)
      }
      x=(Math.min(...xs)+Math.max(...xs))/2
      z=(Math.min(...zs)+Math.max(...zs))/2
      size=1.06*Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs))
    }
    el('mapX').value=+x.toFixed(4)
    el('mapZ').value=+z.toFixed(4)
    el('mapSide').value=+Math.max(size,.1).toFixed(4)
  }
  function settings(){
    const number=id=>el(id).valueAsNumber
    const {time,clock,sequenceTime,weather}=hold
    const loop=+el('mapDuration').value
    return {settings:sea.settings,format:el('mapType').value,fps:+el('mapFps').value,grid:el('mapGrid').checked,
      channels:picks.filter(c=>c.checked&&!c.disabled).map(c=>c.value),
      options:{x:number('mapX'),z:number('mapZ'),size:number('mapSide'),resolution:+el('mapResolution').value,
        tile:el('mapMode').value==='tile',filter:el('mapFilter').checked,loop,time,clock,sequenceTime,weather}}
  }
  function draw(){
    if(!plan||!active)return
    cursor.style.setProperty('--v',(100*cursor.valueAsNumber/Number(cursor.max))+'%')
    const n=plan.metadata.resolution
    const kind=selector.value
    const frame=plan.frame(cursor.valueAsNumber)
    const sample=kind==='depth'?frame.masks:frame[kind]
    const image=pencil.createImageData(n,n),p=image.data
    const m=plan.metadata
    const factor=1/Math.max(.0001,sea.conditions.height)
    for(let i=0,j=0;i<n*n;i++,j+=3){
      const a=sample[j],b=sample[j+1],c=sample[j+2],v=i*4
      if(kind==='normal'){
        p[v]=128+127*a;p[v+1]=128+127*b;p[v+2]=128+127*c
      }else if(kind==='depth'){
        p[v]=c?10:17;p[v+1]=c?238-177*b/m.maxDepth:20;p[v+2]=c?195-60*b/m.maxDepth:29
      }else if(kind==='flow'){
        p[v]=128+42*a;p[v+1]=128+42*b;p[v+2]=127*c
      }else{
        const k=kind==='masks'?255*a:128+130*b*factor
        p[v]=p[v+1]=p[v+2]=k
      }
      p[v+3]=255
    }
    if(scratch.width!==n)scratch.width=scratch.height=n
    pencil.putImageData(image,0,0)
    const repeat=plan.metadata.tile?2:1
    const side=n*repeat
    if(preview.width!==side)preview.width=preview.height=side
    for(let i=0;i<repeat;i++)for(let j=0;j<repeat;j++)ctx.drawImage(scratch,n*i,n*j)
    const name={displacement:'Vertical motion',normal:'X, Z, up',masks:'Foam potential',depth:'Dark is deep',flow:'X, Z, roughness'}[kind]
    el('mapCaption').textContent=name+' · '+n+' px · '+Number(cursor.value).toFixed(2)+' s'+(repeat===2?' · 2 × 2':'')
  }
  function stop(){
    playing=false
    cancelAnimationFrame(request)
    button.textContent='Play'
    button.setAttribute('aria-pressed','false')
  }
  function play(){
    if(playing||!active||!plan||working)return
    playing=true
    stamp=performance.now()
    button.textContent='Pause'
    button.setAttribute('aria-pressed','true')
    const tick=now=>{
      if(!playing||!active)return
      if(now-stamp>=65&&!document.hidden){
        cursor.value=(cursor.valueAsNumber+Math.min(.2,(now-stamp)/1000))%Number(cursor.max)
        stamp=now
        draw()
      }
      request=requestAnimationFrame(tick)
    }
    request=requestAnimationFrame(tick)
  }
  function update(){
    if(!active||working)return
    const tile=el('mapMode').value==='tile'
    const moving=+el('mapDuration').value>0
    el('mapFps').disabled=!moving
    const flow=el('mapFlow')
    flow.disabled=tile||sea.settings.area==='tank'||!sea.settings.zones.some(zone=>zone.enabled)
    flow.closest('label').title=flow.disabled?'Requires a world patch with a current zone':'One static velocity map'
    selector.querySelector('[value="flow"]').disabled=flow.disabled
    if(flow.disabled&&selector.value==='flow')selector.value='normal'
    cursor.max=moving?el('mapDuration').value:8
    el('mapHint').textContent=(tile?'Repeats in X and Z. Omits banks, zones and area limits. ':'Includes the wet area and local depth. ')+
      (moving?'Fits wave speeds to a loop starting at 0 s.':'Saves the frame shown.')+' Weather and keyed settings stay fixed.'
    try{
      if(![el('mapX'),el('mapZ'),el('mapSide')].every(input=>input.validity.valid))
        throw RangeError('Check the centre coordinates and patch size.')
      job=settings()
      const sampleOptions={...job.options,resolution:Math.min(job.options.resolution,128)}
      const key=JSON.stringify(sampleOptions)
      if(raw!==key||!plan){
        plan=waterMaps(job.settings,sampleOptions)
        raw=key
        draw()
      }
      const {images,bytes}=mapBudget(job)
      const size=bytes<1e6?Math.ceil(bytes/1000)+' KB':(bytes/1e6).toFixed(1)+' MB'
      setText(images+' image'+(images>1?'s':'')+' · ~'+size+' raw')
      el('saveMaps').disabled=false
    }catch(error){
      stop()
      el('saveMaps').disabled=true
      setText(error.message,true)
    }
  }
  function busy(on){
    el('mapFields').disabled=on
    el('saveMaps').hidden=on
    el('mapProgress').hidden=!on
    el('stopMaps').hidden=!on
    el('mapProgress').value=0
  }
  function cancel(){
    serial++
    working?.terminate?.()
    working=null
    if(owner){URL.revokeObjectURL(owner);owner=null}
    busy(false)
  }
  function createWorker(){
    const packed=el('mapJobSource')
    if(packed){
      owner=URL.createObjectURL(new Blob([packed.textContent],{type:'text/javascript'}))
      return new Worker(owner)
    }
    if(el('runtime'))return new Worker('./map-worker.js')
    return new Worker('/studio/map-worker.js',{type:'module'})
  }
  function bake(){
    stop()
    update()
    if(working||!job||el('saveMaps').disabled)return
    if(!job.options.loop)job.options.time+=cursor.valueAsNumber
    const ticket=++serial
    busy(true)
    setText('Preparing maps…')
    function reply({written,images,result,error}){
      if(ticket!==serial)return
      if(written){
        el('mapProgress').value=written/images
        setText('Baking '+written+' / '+images)
        return
      }
      cancel()
      if(error){setText(error,true);return}
      const name='undavell-'+(job.options.tile?'tile':'patch')+'-'+job.options.resolution+(job.options.loop?'-'+job.options.loop+'s':'')+'.zip'
      save(result,'application/zip',name)
      setText('ZIP ready · '+(result.size/1e6).toFixed(2)+' MB')
    }
    try{
      working=createWorker()
      working.onmessage=e=>reply(e.data)
      working.onerror=e=>reply({error:e.message||'Unable to start the map worker.'})
      working.postMessage(job)
    }catch{
      // Some local policies disable workers. Keep the small still workflow
      // available, and avoid monopolising the UI with a full sequence.
      if(job.options.loop||job.options.resolution>256)return reply({error:'Workers unavailable. Choose a still at 256 or less.'})
      working={}
      writeMaps(job).then(result=>reply({result}),e=>reply({error:e.message}))
    }
  }
  el('mapFit').onclick=()=>{fit();update()}
  fields.oninput=e=>{
    if(e.target===cursor){stop();draw();return}
    if(e.target===selector){draw();return}
    if(e.target===el('mapDuration')){stop();cursor.value=0}
    update()
  }
  selector.onchange=draw
  button.onclick=()=>playing?stop():play()
  el('saveMaps').onclick=bake
  el('stopMaps').onclick=()=>{cancel();setText('Export cancelled')}
  return show=>{
    root.hidden=!show
    if(active===show)return
    active=show
    if(active){
      running=sea.playing
      if(running)changePlayback()
      hold=sea.capturePlayback()
      raw=''
      cursor.value=0
      fit()
      el('mapFlow').checked=!!sea.settings.zones.length
      update()
    }else{
      cancel();stop()
      plan=job=hold=null
      if(running&&!sea.playing)changePlayback()
    }
  }
}

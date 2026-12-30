import {water,presets,scenes,waterTypes,oceanLooks,gameLooks} from './undavell.js'
import {previewPlan,previewRequest,previewHash,previewAddress,compactPreview} from './preview-spec.js'

const ui=id=>document.getElementById(id)
const canvas=document.createElement('canvas')
canvas.width=1024
canvas.height=576
const initial={look:'northSea',weather:'overcast',hour:17,quality:'balanced'}
let sea,active,previous,review=false,busy=false,version=0,downloadURL,starting
const starts=new Map()
const title=id=>id.replace(/-/g,' ').replace(/[A-Z]/g,c=>' '+c.toLowerCase()).replace(/^./,c=>c.toUpperCase())
const json=value=>JSON.stringify(value,null,2)
function group(label,objects,make){
  const options=document.createElement('optgroup')
  options.label=label
  for(const key of Object.keys(objects)){
    const spec=make(key),id=label+'/'+key
    const opt=new Option(title(key),id)
    starts.set(id,spec)
    options.append(opt)
  }
  ui('base').append(options)
}
group('Open Sea',oceanLooks,look=>look==='northSea'?initial:{look,quality:'balanced'})
group('Studio presets',presets,preset=>({preset}))
group('Game water',gameLooks,game=>({scene:'ocean',game,quality:'balanced'}))
for(const [type,[,label]] of Object.entries(waterTypes))group(label,scenes,scene=>({scene,type,quality:'balanced'}))

function status(state,message){
  document.body.dataset.state=state
  ui('status').textContent=message
}
function enable(link,href){
  // Refresh the URL exposed to accessibility tools as well as the DOM.
  if(link.hasAttribute('href')&&link.href!==href){
    const next=link.cloneNode(true)
    link.replaceWith(next)
    link=next
  }
  if(href){link.href=href;link.removeAttribute('aria-disabled')}
  else{link.removeAttribute('href');link.setAttribute('aria-disabled','true')}
}
function show(){
  const frame=review?previous:active
  ui('frame').src=frame.png
  ui('frame').alt=frame.caption
  ui('frame').hidden=false
  ui('empty').hidden=true
  ui('badge').hidden=!review
  ui('compare').textContent=review?'Current':'Previous'
  ui('compare').disabled=!previous
  ui('compare').setAttribute('aria-pressed',String(review))
  ui('caption').textContent=frame.caption
  ui('info').textContent='1024 × 576 · '+title(frame.settings.quality)+' · '+frame.t+' s'
  ui('resolved').textContent=frame.json
  if(downloadURL)URL.revokeObjectURL(downloadURL)
  downloadURL=URL.createObjectURL(new Blob([frame.json],{type:'application/json'}))
  enable(ui('settings'),downloadURL)
  enable(ui('png'),frame.png)
  enable(ui('studio'),frame.studio)
  ui('copy').disabled=!frame.link
  ui('note').textContent=review?'Viewing the previous frame. The editor still contains the current recipe.':
    !frame.link?'This recipe is too large for a link. Save JSON and load it in Studio under My looks.':
    frame.settings.mode==='inherit'?'The preview uses fallback light. Check reflections again inside the host scene.':
    'Compare one change at a time. The PNG captures this instant. Studio opens the water settings in live playback.'
}
function fail(error){
  status('error',error.message||String(error))
  if(!active)ui('empty').textContent='No frame rendered'
  else ui('note').textContent='Showing the last successful frame. Fix the recipe and render again.'
}
function checkInput(text){
  if(text.length>4*1024*1024)throw RangeError('Use a smaller recipe or open large projects directly in Studio.')
  return JSON.parse(text)
}
function setEditor(spec){
  ui('recipe').value=json(spec)
  ui('base').value=[...starts].find(([,v])=>json(v)===json(spec))?.[0]||''
}
function expose(frame){
  return {recipe:structuredClone(frame.spec),settings:structuredClone(frame.settings),camera:{...frame.camera},
    time:frame.t,width:canvas.width,height:canvas.height,revision:frame.version,url:frame.link,studio:frame.studio}
}
async function render(input){
  if(busy)throw Error('Wait for the current render to finish')
  busy=true
  ui('render').disabled=true
  ui('compare').disabled=true
  ui('recipe').readOnly=ui('base').disabled=ui('reset').disabled=true
  status('loading','Preparing water…')
  try{
    const spec=typeof input==='string'?checkInput(input):structuredClone(input)
    const plan=previewPlan(spec)
    if(!sea){
      sea=water(canvas,plan.settings)
      sea.pause()
      sea.setRenderingEnabled(false)
    }else{
      // Rewind dynamic state before reusing the same WebGL context and programs.
      const snapshot=sea.capturePlayback()
      sea.restorePlayback({time:0,clock:0,sequenceTime:0,sequencePlaying:true,
        weather:snapshot.weather,route:{dx:0,dz:0,travelled:0}})
      sea.set(plan.settings)
    }
    if(plan.camera)sea.look(plan.camera)
    else sea.frame()
    await sea.prepare(n=>status('loading',n?'Preparing water · '+n+' remaining':'Rendering PNG…'))
    let seconds=plan.t
    while(seconds>1){sea.step(1);seconds--}
    sea.step(seconds)
    if(canvas.getContext('webgl2').isContextLost())throw Error('Graphics context lost. Reload to retry.')
    const png=canvas.toDataURL('image/png')
    if(!png.startsWith('data:image/png;base64,'))throw Error('PNG encoding failed')
    const decoded=new Image()
    decoded.src=png
    await decoded.decode()
    const s=sea.settings
    const address=previewAddress(spec)
    const compact=previewHash(compactPreview(s,plan.camera?sea.view:null))
    const original=previewHash(spec)
    const liveHash=compact&&(!original||compact.length<original.length)?compact:original
    const link=address?new URL('preview.html'+address,location.href).href:null
    const studio=liveHash?new URL('./?scene='+s.scene+liveHash,location.href).href:null
    const caption=[scenes[s.scene][0],waterTypes[s.style][1],s.area==='tank'?'Indoor':title(s.weather)].join(' · ')
    if(active&&location.protocol!=='file:')history.replaceState(null,'',link||'preview.html')
    previous=active
    active={spec,png,studio,link,caption,settings:s,camera:sea.view,t:plan.t,version:++version,json:json(s)}
    review=false
    setEditor(spec)
    show()
    await ui('frame').decode()
    document.body.dataset.revision=String(version)
    status('ready','Frame '+version+' ready')
    return expose(active)
  }catch(error){
    fail(error)
    throw error
  }finally{
    busy=false
    ui('render').disabled=ui('recipe').readOnly=ui('base').disabled=ui('reset').disabled=false
    ui('compare').disabled=!previous
  }
}

ui('compare').onclick=()=>{if(previous){review=!review;show()}}
ui('base').onchange=()=>{const spec=starts.get(ui('base').value);if(spec)setEditor(spec)}
ui('render').onclick=()=>render(ui('recipe').value).catch(()=>{})
ui('recipe').oninput=()=>{ui('base').value=''}
ui('recipe').onkeydown=e=>{
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();ui('render').click()}
}
ui('reset').onclick=()=>setEditor(starting)
ui('copy').onclick=async()=>{
  const link=(review?previous:active).link
  try{await navigator.clipboard.writeText(link);ui('note').textContent='Preview link copied.'}
  catch{ui('note').textContent=link}
}
window.addEventListener('hashchange',()=>{
  if(location.hash.startsWith('#water='))location.reload()
})
window.addEventListener('pagehide',event=>{
  if(!event.persisted){sea?.dispose();if(downloadURL)URL.revokeObjectURL(downloadURL)}
})
async function start(){
  try{
    const spec=previewRequest(location.search,location.hash)
    starting=Object.keys(spec).length?spec:initial
    setEditor(starting)
    return await render(starting)
  }catch(error){
    if(!starting){starting=initial;setEditor(initial);ui('render').disabled=false;fail(error)}
    throw error
  }
}
const ready=start()
ready.catch(()=>{})
window.undavellPreview=Object.freeze({
  ready,render,
  tweak:patch=>{
    if(!active)return Promise.reject(Error('Render a valid recipe first'))
    if(!patch||typeof patch!=='object'||Array.isArray(patch))return Promise.reject(TypeError('Expected a settings object'))
    return render({...active.spec,...patch})
  },
  current:()=>active?expose(active):null,
  png:()=>active?.png||null
})

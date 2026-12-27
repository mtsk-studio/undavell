// Keep the perspective camera inside the visible preview on a desktop.
// A drag moves a lightweight guide. Reallocate the WebGL buffers only
// once on release, including while Ultra supersampling is selected.
export function studioLayout($){
  const body=document.body,rail=$('panelResize'),button=$('dockEditor'),line=$('panelGuide')
  const eligible=matchMedia('(min-width:1000px) and (min-height:621px)')
  const key='undavell.panel.v1'
  const defaults={width:408,docked:true}
  let state={...defaults},drag
  try{
    const saved=JSON.parse(localStorage.getItem(key))
    if(typeof saved?.docked==='boolean'&&Number.isFinite(saved.width)&&saved.width>=360&&saved.width<=580)
      state={width:saved.width,docked:saved.docked}
  }catch{}
  const limit=()=>Math.max(360,Math.min(580,innerWidth-626))
  const clamp=n=>Math.max(360,Math.min(limit(),Math.round(n)))
  function sync(){
    const width=clamp(state.width)
    const docked=eligible.matches&&state.docked
    body.classList.toggle('panel-docked',docked)
    body.classList.toggle('narrow-preview',docked&&innerWidth-width<812)
    body.style.setProperty('--editor-width',width+'px')
    rail.setAttribute('aria-valuemax',String(limit()))
    rail.setAttribute('aria-valuenow',String(width))
    rail.setAttribute('aria-valuetext',width+' pixels')
    rail.hidden=!docked
    button.hidden=!eligible.matches
    button.setAttribute('aria-pressed',String(docked))
    button.title=docked?'Float the controls over the preview':'Show controls beside the preview'
    button.setAttribute('aria-label',button.title)
  }
  function store(next){
    state={...state,...next}
    sync()
    try{localStorage.setItem(key,JSON.stringify(state))}catch{}
  }
  function stop(save){
    if(!drag)return
    const {width}=drag
    drag=null
    line.hidden=true
    if(save)store({width})
  }
  function move(e){
    if(!drag||e.pointerId!==drag.pointerId)return
    drag.width=clamp(drag.origin-e.clientX)
    line.style.right=drag.width+'px'
    line.dataset.size=drag.width+' px'
  }
  button.onclick=()=>store({docked:!state.docked})
  rail.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary||drag)return
    rail.setPointerCapture(e.pointerId)
    drag={pointerId:e.pointerId,origin:e.clientX+clamp(state.width)}
    line.hidden=false
    move(e)
  }
  rail.onpointermove=move
  rail.onpointerup=e=>{
    if(e.pointerId!==drag?.pointerId)return
    move(e)
    stop(true)
  }
  rail.onpointercancel=rail.onlostpointercapture=()=>stop(false)
  rail.ondblclick=()=>store({width:defaults.width})
  rail.onkeydown=e=>{
    if(e.key==='Escape'&&drag){e.stopPropagation();stop(false);return}
    const size=clamp(state.width),inc=e.shiftKey?40:12
    const sizes={ArrowLeft:size+inc,ArrowRight:size-inc,Home:360,End:limit(),Enter:defaults.width}
    if(!Object.hasOwn(sizes,e.key))return
    e.preventDefault()
    e.stopPropagation()
    store({width:clamp(sizes[e.key])})
  }
  addEventListener('resize',()=>{stop(false);sync()})
  addEventListener('blur',()=>stop(false))
  sync()
}

// The compact selector and the desktop grid address the same controls.
export function sectionMenu(selector,buttons){
  const table=buttons.map(b=>b.textContent).join(',')
  if(selector.dataset.layout===table)return
  selector.replaceChildren()
  for(const [label,items] of [
    ['Water',['Surface','Material','Finish','Effects','Motion','Layers']],
    ['Depth and flow',['Shore','Paint','Zones','Flow','Dive']],
    ['Scene',['Sky','Weather','Boat','Physics']],
    ['Studio',['Mix','Timeline','Pins','Project']]
  ]){
    const group=document.createElement('optgroup')
    group.label=label
    for(const b of buttons)if(items.includes(b.dataset.section))
      group.append(new Option(b.textContent,b.dataset.section))
    if(group.childElementCount)selector.append(group)
  }
  selector.dataset.layout=table
}

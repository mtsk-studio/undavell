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

// Keep favorites and search indexed by their original section names. Only
// the small front panel varies with the physical environment being edited.
export function essentialGroups(cfg){
  const tank=cfg.area==='tank',ocean=!tank&&cfg.scene==='ocean'
  const movement=[['Motion','height'],cfg.scene==='falls'&&!tank?['Surface','flow']:['Motion','ripples']]
  if(ocean)movement.push(['Motion','foam'])
  const appearance=[['Surface','deep']]
  if(tank)appearance.push(['Surface','transmission'])
  else if(!ocean)appearance.push(['Surface','shoal'],['Surface','clarity'])
  if(cfg.mode!=='plain')appearance.push(['Surface','reflection'])
  const preview=[['Surface','quality']]
  if(ocean&&cfg.boat&&cfg.area==='infinite'&&cfg.mode==='complete')preview.unshift(['Boat','shipSpeed'])
  return [['Waves',movement],['Water & light',appearance],['Preview',preview]]
}

export const sectionGroups=[
  ['Appearance',['Surface','Material','Finish','Effects']],
  ['Waves & physics',['Motion','Layers','Flow','Physics']],
  ['Depth & local edits',['Shore','Paint','Zones','Dive']],
  ['Environment',['Sky','Weather','Boat']],
  ['Studio',['Mix','Timeline','Project']]
]

export function customizeTabs($,open){
  const tabs=Array.from($('tabs').children),menu=$('compactSection')
  const panel=$('customView')
  let advanced='Surface'
  const targets=['Essentials','Advanced','Pins']
  tabs.forEach((button,i)=>{
    button.onclick=()=>open(i===1?advanced:targets[i])
    button.onkeydown=e=>{
      const next={ArrowRight:(i+1)%3,ArrowLeft:(i+2)%3,Home:0,End:2}[e.key]
      if(next===undefined)return
      e.preventDefault()
      e.stopPropagation()
      tabs[next].focus()
      tabs[next].click()
    }
  })
  menu.onchange=()=>open(menu.value)
  function select(name,hide,tank){
    const mode=name==='Essentials'||name==='Pins'?name:'Advanced'
    if(mode==='Advanced')advanced=name
    if(hide(advanced))advanced='Surface'
    const selected=tabs[targets.indexOf(mode)]
    for(const b of tabs){
      b.setAttribute('aria-selected',String(b===selected))
      b.tabIndex=b===selected?0:-1
    }
    panel.setAttribute('aria-labelledby',selected.id)
    panel.dataset.mode=mode
    $('advancedSection').hidden=mode!=='Advanced'
    if(mode!=='Advanced')return
    // Don't replace a focused native menu during an edit.
    const layout=sectionGroups.flatMap(([,items])=>items.filter(item=>!hide(item))).join(',')+':'+tank
    if(menu.dataset.layout!==layout){
      menu.replaceChildren()
      for(const [label,items] of sectionGroups){
        const group=document.createElement('optgroup')
        group.label=label
        for(const item of items)if(!hide(item)){
          const caption=item==='Sky'?'Lighting':item==='Dive'&&tank?'Aquarium':item
          group.append(new Option(caption,item))
        }
        if(group.childElementCount)menu.append(group)
      }
      menu.dataset.layout=layout
    }
    menu.value=advanced
  }
  return {select}
}

import {rampColor,waterRamps} from './undavell.js'
import {normalizeRamp,rampRange} from '../src/ramp.js'

export function addRampStop(ramp,position){
  const stops=ramp.stops.slice()
  if(stops.length>=8)throw RangeError('Use up to eight colors.')
  if(position===undefined){
    let size=0
    for(let i=1;i<stops.length;i++){
      const gap=stops[i].at-stops[i-1].at
      if(gap>size){size=gap;position=(stops[i].at+stops[i-1].at)/2}
    }
  }
  const at=+position.toFixed(3)
  const color=rampColor(ramp,ramp.min+at*(ramp.max-ramp.min))
  const index=stops.findIndex(s=>s.at>=at)
  if(index<1||at-stops[index-1].at<.001-1e-10||stops[index].at-at<.001-1e-10)
    throw RangeError('Choose a gap between existing colors.')
  stops.splice(index,0,{at,color})
  return {ramp:normalizeRamp({...ramp,stops}),index}
}

export function moveRampStop(ramp,index,t){
  const stops=ramp.stops.slice()
  if(index<=0||index>=stops.length-1)return ramp
  const low=stops[index-1].at+.001,high=stops[index+1].at-.001
  const at=Math.min(high,Math.max(low,+t.toFixed(3)))
  if(at===stops[index].at)return ramp
  stops[index]={...stops[index],at}
  return normalizeRamp({...ramp,stops})
}
export function flipRamp(ramp){
  return normalizeRamp({...ramp,stops:ramp.stops.slice().reverse().map(s=>({...s,at:+(1-s.at).toFixed(12)}))})
}

export function rampEditor(sea,container,make,update){
  const card=make('section',container)
  card.className='ramp-editor'
  card.setAttribute('aria-label','Water color ramp')
  function row(cls){
    const node=make('div',card)
    node.className=cls
    return node
  }
  const head=row('ramp-head')
  make('strong',head,'Color ramp')
  function menu(parent,label,options,change){
    const field=make('select',parent)
    field.setAttribute('aria-label',label)
    for(const [key,name] of Object.entries(options))field.add(new Option(name,key))
    field.onchange=()=>change(field.value)
    return field
  }
  function button(parent,label,fn){
    const node=make('button',parent,label)
    node.type='button'
    node.onclick=fn
    return node
  }
  function number(parent,label,callback){
    const el=make('input',parent)
    el.setAttribute('aria-label',label)
    Object.assign(el,{type:'number',min:-1000,max:1000,step:'any',inputMode:'text'})
    el.onfocus=()=>el.select()
    el.onkeydown=e=>{
      if(e.key==='Enter'){e.preventDefault();el.blur()}
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();sync();el.blur()}
    }
    el.onchange=()=>{
      if(!Number.isFinite(el.valueAsNumber))return sync()
      try{callback(el.valueAsNumber)}
      catch(e){sync();warn(e.message)}
    }
    return el
  }
  const selected=()=>sea.settings.colorRamp
  const recipe=menu(head,'Color ramp',{'off':'Off',custom:'Custom',pair:'Shallow to deep',lagoon:'Island lagoon',estuary:'Estuary',
    strait:'Swell crests',ink:'Ink bands',prism:'Prism'},name=>{
    const {depth,bedDepth,area,shoal,deep,rampAmount}=sea.settings
    const next=name==='off'?null:name==='pair'?{axis:'depth',min:0,max:area==='tank'?bedDepth:depth,
      mode:'linear',stops:[{at:0,color:shoal},{at:1,color:deep}]}:waterRamps[name]
    if(next===undefined)return sync()
    const recreate=!!next!==!!selected()
    index=0
    update({colorRamp:next,...(next&&!selected()&&!rampAmount?{rampAmount:1}:{})},null,recreate)
    if(!recreate)sync()
  })
  recipe.name='colorRamp'
  recipe.options[1].disabled=true
  let index=0,drag,gesture,buttons=[],serial=0
  const current=()=>selected().stops[index]
  const preview=row('ramp-preview')
  const strip=make('div',preview)
  strip.className='ramp-strip'
  strip.title='Select a point. Double-click the strip to add a color.'
  const keys=make('div',preview)
  keys.className='ramp-handles'
  const labels=row('ramp-scale')
  const from=make('span',labels),choice=menu(labels,'Select a color stop',{},key=>{index=Number(key);sync()}),to=make('span',labels)
  const source=row('ramp-pair')
  const axis=menu(source,'Ramp source',{depth:'Depth',height:'Wave height',slope:'Slope',angle:'View angle'},axis=>{
    const [min,max]=rampRange(sea.settings,axis)
    patch({axis,min,max})
  })
  const mode=menu(source,'Ramp transitions',{smooth:'Smooth',linear:'Linear',bands:'Bands'},mode=>patch({mode}))
  const axisRange=row('ramp-pair')
  const rangeMin=number(make('label',axisRange,'From'),'Ramp start',min=>patch({min}))
  const rangeMax=number(make('label',axisRange,'To'),'Ramp end',max=>patch({max}))
  const stop=row('ramp-edit')
  const swatch=make('input',stop)
  Object.assign(swatch,{type:'color'})
  swatch.setAttribute('aria-label','Selected ramp color')
  const hex=make('input',stop)
  Object.assign(hex,{type:'text',spellcheck:false,maxLength:7})
  hex.setAttribute('aria-label','Ramp hex color')
  const position=number(make('label',stop,'At'),'Selected stop position',value=>{
    const r=selected()
    patchStop((value-r.min)/(r.max-r.min))
  })
  const actions=row('ramp-actions')
  const add=button(actions,'Add color',()=>insert())
  const remove=button(actions,'Remove',()=>{
    const stops=selected().stops.slice()
    if(index<1||index>=stops.length-1)return
    stops.splice(index,1)
    index=Math.max(0,index-1)
    patch({stops})
  })
  button(actions,'Reverse',()=>{
    index=selected().stops.length-1-index
    patch(flipRamp(selected()))
  })
  const hint=make('small',card)
  hint.setAttribute('role','status')
  function warn(text){hint.textContent=text;hint.classList.add('ramp-warning')}
  function insert(at){
    try{
      const added=addRampStop(selected(),at)
      index=added.index
      patch(added.ramp)
      buttons[index].focus({preventScroll:true})
    }catch(e){warn(e.message)}
  }
  function patch(change,token){
    const next=normalizeRamp({...selected(),...change})
    update({colorRamp:next},token,false)
    sync()
  }
  function patchStop(at,token){
    const next=moveRampStop(selected(),index,at)
    if(next!==selected())update({colorRamp:next},token,false)
    sync()
  }
  function color(value,token){
    if(!/^#[a-f\d]{6}$/i.test(value)){sync();warn('Use six hex digits, for example #218ca9.');return}
    const stops=selected().stops.slice()
    stops[index]={...current(),color:value}
    patch({stops},token)
  }
  swatch.oninput=()=>color(swatch.value,gesture??='ramp-color-'+(++serial))
  swatch.onblur=swatch.onchange=()=>{gesture=null}
  hex.onfocus=()=>hex.select()
  hex.onchange=()=>color('#'+hex.value.trim().replace(/^#/,''))
  hex.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();hex.blur()}
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();hex.value=current().color;hex.blur()}
  }
  function percent(e){
    const rect=strip.getBoundingClientRect()
    return Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width))
  }
  strip.ondblclick=e=>insert(percent(e))
  strip.onclick=e=>{
    const x=percent(e)
    const stops=selected().stops
    index=stops.reduce((best,s,i)=>Math.abs(s.at-x)<Math.abs(stops[best].at-x)?i:best,0)
    sync()
  }
  function createMarker(i){
    const marker=button(keys,'',()=>{index=i;sync()})
    marker.className='ramp-point'
    marker.setAttribute('aria-label','Color stop '+(i+1))
    marker.onpointerdown=e=>{
      if(e.button!==0||drag)return
      index=i
      sync()
      if(i===0||i===buttons.length-1)return
      marker.setPointerCapture(e.pointerId)
      drag={id:e.pointerId,token:'ramp-move-'+(++serial),start:percent(e),at:current().at}
    }
    marker.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return
      patchStop(drag.at+percent(e)-drag.start,drag.token)
    }
    marker.onpointercancel=marker.onlostpointercapture=marker.onpointerup=()=>{drag=null}
    marker.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','Backspace','Delete'].includes(e.key))return
      e.stopPropagation()
      e.preventDefault()
      index=i
      sync()
      if(e.key.startsWith('Arrow'))patchStop(current().at+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?.05:.005))
      else if(!remove.disabled)remove.click()
    }
    return marker
  }
  function sync(){
    const ramp=selected()
    hint.classList.remove('ramp-warning')
    for(const el of [source,axisRange,preview,labels,stop,actions])el.hidden=!ramp
    if(!ramp){
      recipe.value='off'
      hint.textContent='Map color to water depth, wave height, slope or view angle.'
      return
    }
    const {stops,min,max}=ramp
    axis.value=ramp.axis
    mode.value=ramp.mode
    rangeMin.value=min;rangeMax.value=max
    recipe.value=Object.keys(waterRamps).find(k=>JSON.stringify(waterRamps[k])===JSON.stringify(ramp))||'custom'
    if(buttons.length!==stops.length){
      keys.replaceChildren()
      buttons=stops.map((_,i)=>createMarker(i))
      choice.replaceChildren(...stops.map((_,i)=>new Option('',i)))
    }
    index=Math.min(stops.length-1,index)
    choice.value=index
    const suffix=['depth','height'].includes(ramp.axis)?' m':''
    const steps=[]
    const round=x=>+x.toFixed(4)
    for(let i=0;i<stops.length;i++){
      const s=stops[i],marker=buttons[i]
      const style=marker.style
      style.left=s.at*100+'%'
      style.setProperty('--dye',s.color)
      marker.setAttribute('aria-pressed',String(i===index))
      marker.title=s.color+' at '+round(min+(max-min)*s.at)
      choice.options[i].text='Stop '+(i+1)+' · '+round(min+(max-min)*s.at)+suffix
      if(i&&ramp.mode==='smooth'){
        const previous=stops[i-1].at
        for(let k=1;k<8;k++){
          const p=previous+(s.at-previous)*k/8
          steps.push(rampColor(ramp,min+p*(max-min))+' '+p*100+'%')
        }
      }
      if(i&&ramp.mode==='bands')steps.push(stops[i-1].color+' '+s.at*100+'%')
      steps.push(s.color+' '+s.at*100+'%')
    }
    strip.style.background='linear-gradient(90deg,'+steps.join(',')+')'
    const tips={
      depth:sea.settings.area==='tank'?'Down the sides from the moving surface.':'Use a depth map or shelf for changes across flat water.',
      height:'Wave height in metres above or below still water.',
      slope:'Vertical rise per metre across a wave. Zero is flat.',
      angle:'Zero faces the viewer. One is a grazing view.'
    }
    hint.textContent=tips[ramp.axis]
    from.textContent=round(min)+suffix
    to.textContent=round(max)+suffix
    position.disabled=remove.disabled=index===0||index===stops.length-1
    add.disabled=stops.length>=8
    position.min=min
    position.max=max
    position.value=round(min+(max-min)*current().at)
    swatch.value=current().color
    hex.value=current().color
  }
  sync()
}

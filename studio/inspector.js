// A favorite follows its setting across tabs, even if that control has
// another name or moves to a different section in the next scene.
export function pinboard(sea,{build,reset,baseline,jump,search,format,openTrack}){
  const storage='undavell.pins.v1',pins=new Map()
  try{
    const saved=JSON.parse(localStorage.getItem(storage))
    if(Array.isArray(saved))for(const item of saved){
      if(Array.isArray(item)&&typeof item[0]==='string'&&Object.hasOwn(sea.settings,item[0])&&
        typeof item[1]==='string')pins.set(item[0],item[1])
    }
  }catch{} // Private windows and some file URLs have no storage.

  function node(tag,cls,parent,caption){
    const el=document.createElement(tag)
    el.className=cls
    if(caption!==undefined)el.textContent=caption
    parent?.append(el)
    return el
  }
  function action(parent,cls,title,path){
    const button=node('button',cls,parent)
    button.type='button'
    button.setAttribute('aria-label',title)
    button.title=title
    const svg=document.createElementNS(document.querySelector('svg').namespaceURI,'svg')
    svg.setAttribute('aria-hidden','true')
    svg.setAttribute('viewBox','0 0 24 24')
    const line=document.createElementNS(svg.namespaceURI,'path')
    line.setAttribute('d',path)
    svg.append(line)
    button.append(svg)
    return button
  }

  const root=node('div','pin-board')
  function heading(label){
    const h=node('h3','pin-title',root,label)
    return node('span','pin-count',h)
  }
  const count=heading('Pinned controls')
  const favorites=node('div','pin-favorites',root)
  const note=node('small','pin-note',root)
  const changed=heading('Changed controls')
  const list=node('div','pin-changes',root)
  const empty=node('small','pin-note',root,'Your edits will appear here. Reset one control at a time.')
  const controls=new Map(),diffs=new Map(),visible=new Map()
  let previous,reference

  function updateCount(){
    count.textContent=controls.size
    favorites.hidden=!controls.size
    const hidden=pins.size-controls.size
    note.hidden=!!controls.size&&!hidden
    if(!note.hidden)note.textContent=hidden?
      hidden+(hidden===1?' pin is':' pins are')+' unavailable in this view.':
      'Select the star beside a control in any tab to keep it here.'
  }

  function decorate(row,key,label,tab){
    // Keep the star outside the label so it cannot activate the input.
    if(row.parentElement?.classList.contains('pin-control'))return row.parentElement
    const wrapper=node('div','pin-control')
    row.replaceWith(wrapper)
    const toggle=action(wrapper,'pin-star','Pin '+label,
      'M12 2.8l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z')
    wrapper.append(row)
    if(row.querySelector('[data-animated]')){
      const link=node('button','clip-link',wrapper,'◆ Edit track')
      link.type='button'
      link.title='Edit '+label+' in Timeline'
      link.onclick=()=>openTrack(key)
    }
    const paint=()=>{
      toggle.setAttribute('aria-pressed',String(pins.has(key)))
      toggle.title=(pins.has(key)?'Unpin ':'Pin ')+label
    }
    paint()
    toggle.onclick=()=>{
      if(pins.has(key))pins.delete(key)
      else pins.set(key,tab)
      try{localStorage.setItem(storage,JSON.stringify([...pins]))}catch{}
      paint()
      if(favorites.contains(wrapper)){
        const adjacent=wrapper.nextElementSibling||wrapper.previousElementSibling
        controls.delete(key)
        wrapper.remove()
        updateCount()
        const focus=adjacent?.querySelector('.pin-star')||list.querySelector('button')||root
        focus.focus({preventScroll:true})
      }
    }
    return wrapper
  }

  function value(key,v){
    if(typeof v==='number')return format(key,v)
    if(typeof v==='boolean')return v?'On':'Off'
    if(v==='fantasy')return 'Cinematic'
    if(v==='natural')return 'Real-world'
    return v.charAt(0).toUpperCase()+v.slice(1)
  }
  function renderValue(el,key,v){
    el.textContent=value(key,v)
    if(typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)){
      el.classList.add('pin-color')
      el.style.setProperty('--sample',v)
    }
  }
  function difference(key,{tab,label}){
    const row=node('div','pin-change',list)
    const go=node('button','pin-jump',row)
    go.type='button'
    go.title='Open '+label+' in '+(tab==='Sky'?'Lighting':tab)
    go.onclick=()=>jump(tab,key)
    node('span','pin-key',go,label)
    const values=node('span','pin-values',go)
    const from=node('span','pin-from',values)
    node('span','pin-arrow',values,'→')
    const to=node('span','pin-to',values)
    const undo=action(row,'pin-reset','Reset '+label,'M4 5v6h6 M4 11a8 8 0 1 1 3 8')
    undo.onclick=()=>reset(key)
    return {row,from,to,undo}
  }

  function sync(){
    if(!root.isConnected)return
    const settings=sea.settings,base=baseline()||settings
    if(settings===previous&&base===reference)return
    // The original row owns live input. Avoid replacing it, re-indexing
    // the inspector or moving focus during a slider drag.
    for(const [key,source] of visible){
      if(previous?.[key]===settings[key]&&reference?.[key]===base[key])continue
      const control=controls.get(key)
      if(control&&previous&&control!==document.activeElement&&!control.disabled){
        if(control.type==='checkbox')control.checked=settings[key]
        else if(key!=='sun'&&key!=='mode'){
          control.value=settings[key]
          control.refresh?.()
        }
      }
      let diff=diffs.get(key)
      if(base[key]===undefined||base[key]===settings[key]){
        if(diff){
          diff.row.remove()
          diffs.delete(key)
        }
        continue
      }
      if(!diff){
        diff=difference(key,source)
        diffs.set(key,diff)
      }
      renderValue(diff.from,key,base[key])
      renderValue(diff.to,key,settings[key])
      diff.undo.title='Reset '+source.label+' to '+diff.from.textContent
    }
    if(changed.textContent!==String(diffs.size))changed.textContent=diffs.size
    empty.hidden=!!diffs.size
    list.hidden=!diffs.size
    previous=settings
    reference=base
  }

  function mount(container){
    previous=reference=undefined
    favorites.replaceChildren()
    list.replaceChildren()
    controls.clear()
    diffs.clear()
    visible.clear()
    // Search is a live index of the controls available in this scene.
    // Some settings appear in two tabs. Only mount one editor per key.
    for(const [tab,label,key] of search()){
      if(!key||!label||!Object.hasOwn(sea.settings,key))continue
      if(!visible.has(key)||pins.get(key)===tab)visible.set(key,{tab,label})
    }
    for(const key of pins.keys()){
      const source=visible.get(key)
      if(!source)continue
      const row=build(source.tab,key)
      if(!row)continue
      const control=row.querySelector('[name]')
      if(!control)continue
      favorites.append(decorate(row,key,source.label,source.tab))
      controls.set(key,control)
    }
    root.tabIndex=-1
    container.append(root)
    updateCount()
    sync()
  }
  return {mount,decorate,sync,
    read:()=>Array.from(pins),
    load(items){
      // Loading a collaborator's project should not immediately replace
      // the user's own saved favorites on this device.
      pins.clear()
      for(const [key,tab] of items)pins.set(key,tab)
    }}
}

import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync} from 'node:fs'
import {library,previewSignature} from '../studio/library.js'
import {scenes,recipe,waterTypes,oceanLooks,gamePatch,gameLooks,gameLookKey} from '../src/index.js'
import {resolve} from '../src/surface.js'

// Exercise the real picker and its queued render jobs without a graphics context.
function picker(t,search,prepare,inspect){
  const nodes={},queue=[],drawn=[]
  function element(textContent=''){
    const children=[],attributes=new Map()
    return {textContent,children,options:children,dataset:{},checked:false,
      style:{setProperty(){}},replaceChildren(){children.length=0},
      setAttribute:(key,val)=>attributes.set(key,val),getAttribute:key=>attributes.get(key),
      querySelector:s=>s==='[aria-pressed="true"]'?children.find(c=>c.getAttribute('aria-pressed')==='true'):{},
      get firstElementChild(){return children[0]},
      getBoundingClientRect:()=>({bottom:0}),getContext(){return {drawImage:source=>{this.snapshot=source.snapshot}}},focus(){},
      showModal(){this.open=true},close(){this.open=false;this.onclose?.()}}
  }
  const $=id=>nodes[id]??=element()
  const api={$,on:(id,fn)=>$(id).onclick=fn,make(tag,parent,text){
    const child=element(text)
    parent.children.push(child)
    return child
  },update(){},refresh(){},createPreview(canvas){
    return {prepare,pause(){},setEnvironmentEnabled(){},look(){},frame(){},render(){},set(cfg){inspect?.(cfg);canvas.snapshot=resolve(cfg);drawn.push(canvas.snapshot)}}
  }}
  const sea={settings:recipe(),environmentEnabled:true,
    get conditions(){return this.settings},set(p){this.settings=resolve(p,this.settings)},
    look(view){this.view=view},frame(){this.view={altitude:4}}}
  const env={document:{addEventListener(){},createElement:()=>element()},location:{search},
    setInterval:()=>0,requestAnimationFrame:fn=>queue.push(fn),cancelAnimationFrame(){}}
  for(const [k,v] of Object.entries(env)){
    const old=Object.getOwnPropertyDescriptor(globalThis,k)
    Object.defineProperty(globalThis,k,{configurable:true,value:v})
    t.after(()=>old?Object.defineProperty(globalThis,k,old):delete globalThis[k])
  }
  library(sea,api)
  const choose=label=>$('tiles').children.find(c=>c.getAttribute('aria-label')===label).onclick()
  const flush=()=>{
    while(queue.length)queue.shift()()
    return drawn.splice(0)
  }
  const frames=()=>{
    flush()
    return $('tiles').children.map(b=>b.children[0].snapshot)
  }
  return {$,sea,choose,flush,frames,next:()=>queue.shift()()}
}

test('Starter captures match the actual type, scene and return paths without stale cards',t=>{
  const expected=new Set()
  // Read the key before resolution, exactly where the preview renderer receives it.
  const capture=cfg=>expected.add(previewSignature(JSON.stringify([true,cfg])))
  for(const [id,[,label]] of Object.entries(waterTypes)){
    const {$,choose,frames}=picker(t,'',undefined,capture)
    assert.equal(frames().length,4)
    choose(label)
    assert.equal(frames().length,6)
    $('stages').children[0].onclick()
    frames()
    picker(t,'?type='+id,undefined,capture).frames()
  }
  const files=readdirSync(new URL('../studio/previews/',import.meta.url)).filter(f=>f.endsWith('.webp'))
  const actual=files.map(file=>file.slice(0,-5).split('-').slice(-2).join('-'))
  assert.deepEqual(actual.sort(),[...expected].sort())
})

test('Water type selects all compatible scene thumbnails, followed by weather at the same time',t=>{
  const {$,choose,frames,sea}=picker(t,'?hour=12.25&weather=breeze')
  assert.deepEqual($('stages').children.map(c=>c.textContent.trim().replace(/ +/g,' ')),['1 Water type','2 Scene','3 Weather'])
  assert.deepEqual(frames().map(s=>s.style),['natural','fantasy','game','anime'])
  for(const [style,[,label]] of Object.entries(waterTypes)){
    $('catalog').onclick()
    choose(label) // old queued previews must cancel before any new ones paint
    const tiles=frames()
    assert.deepEqual(tiles.map(s=>s.scene),Object.keys(scenes))
    assert.ok(tiles.every(s=>s.style===style&&s.quality==='low'&&
      (s.scene==='tank'?s.hour===12&&s.weather==='clear':s.hour===12.25&&s.weather==='breeze')))
    assert.ok(tiles.every(s=>s.gameStyle===(style==='game'?1:0)))
    choose('Waterfall')
    const weather=frames()
    assert.equal(weather.length,6)
    assert.ok(weather.every(s=>s.style===style&&s.scene==='falls'&&s.hour===12.25))
    choose('Breeze')
    assert.equal($('gallery').open,false)
    assert.equal(sea.settings.style,style)
  }
})

test('Type-only links start on scenes and custom Game controls carry into a new preview',t=>{
  const {$,choose,flush,sea}=picker(t,'?type=game')
  assert.equal(flush().length,6)
  sea.set({gameTint:'#39dbc8',gameScale:1.71,gameLines:.29})
  $('name').onclick()
  assert.ok(flush().every(s=>s.gameTint==='#39dbc8'&&s.gameScale===1.71&&s.gameLines===.29))
  choose('Waterfall')
  assert.equal($('gallery').open,false)
  $('conditionsBtn').onclick()
  choose('Rain')
  assert.equal(sea.settings.scene,'falls')
  assert.equal(sea.settings.gameLines,.29)
  assert.equal(sea.settings.weather,'rain')
  assert.equal(sea.settings.style,'game')
})
test('The aquarium pauses an outdoor storm and keeps the selected Game finish and wave model',t=>{
  const {$,sea,choose,frames}=picker(t,'?scene=ocean&type=game&weather=storm&hour=21.5&waveModel=fft')
  $('catalog').onclick()
  choose('Game')
  assert.equal($('variants').children.length,5)
  $('variants').children[1].onclick()
  const views=frames()
  assert.ok(views.every(c=>c.gameCells===.65&&c.waveModel==='fft'))
  choose('Glass tank')
  assert.equal(sea.settings.hour,12)
  assert.equal(sea.settings.weather,'clear')
  assert.equal(sea.settings.gameCells,.65)
  $('catalog').onclick()
  assert.equal($('stages').children.length,2)
  choose('Game')
  assert.ok(frames().filter(c=>c.scene!=='tank').every(c=>c.weather==='storm'&&c.hour===21.5))
  choose('Open Sea')
  assert.equal(sea.settings.weather,'storm')
  assert.equal(sea.settings.hour,21.5)
  assert.equal(sea.settings.gameCells,.65)
  assert.equal(sea.settings.waveModel,'fft')
})

test('Tank links can turn fish on without enabling outdoor weather',t=>{
  const {sea}=picker(t,'?scene=tank&type=anime&aquarium=1&hour=22&weather=rain')
  assert.equal(sea.settings.tankLife,true)
  assert.equal(sea.settings.style,'anime')
  assert.equal(sea.settings.weather,'clear')
  assert.equal(sea.settings.hour,12)
})
test('Old FFT links select Real-world and retain FFT after a style switch',t=>{
  const {$,sea,choose}=picker(t,'?type=fft')
  assert.equal(sea.settings.style,'natural')
  $('waterKind').onclick()
  choose('Anime')
  assert.equal(sea.settings.waveModel,'fft')
  assert.equal(sea.settings.style,'anime')
})
test('Completed scene previews are reused while settings match, and refresh after a change',t=>{
  const {$,sea,flush}=picker(t,'?type=game')
  assert.equal(flush().length,6)
  $('name').onclick()
  assert.equal(flush().length,0)
  sea.set({gameTint:'#eeccd4'})
  $('name').onclick()
  assert.equal(flush().length,6)
})
test('North Sea owns its original bands without overwriting authored waves or changing another basin',t=>{
  const {$,sea,choose,frames}=picker(t,'?scene=ocean&look=northSea&hour=17&weather=overcast')
  assert.equal(sea.settings.weather,'overcast')
  assert.equal(sea.settings.hour,17)
  assert.deepEqual(sea.settings.waveLayers,oceanLooks.northSea.waveLayers)
  assert.equal(sea.settings.skySoftness,.78)
  const select=name=>{
    $('builtins').value=name
    $('builtins').onchange()
  }
  assert.ok($('builtins').children.some(item=>item.value==='northSea'&&item.textContent==='North Sea'))
  select('windsea')
  assert.equal(sea.settings.waveLayers,null)
  assert.equal(sea.settings.skySoftness,0)
  select('northSea')
  $('conditionsBtn').onclick()
  choose('Windy')
  assert.equal(sea.settings.hour,17)
  assert.deepEqual(sea.settings.waveLayers,oceanLooks.northSea.waveLayers)
  $('name').onclick()
  for(const frame of frames().filter(x=>x.scene!=='ocean'))assert.equal(frame.waveLayers,null)
  choose('Tropical cove')
  assert.equal(sea.settings.waveLayers,null)
  assert.equal(sea.settings.skySoftness,0)
  select('northSea')
  sea.set({waveLayers:[{name:'Wind test',wavelength:22}]})
  select('windsea')
  assert.equal(sea.settings.waveLayers[0].name,'Wind test')
})

test('Studio material links apply the requested optics alongside lighting and scene',t=>{
  const {sea}=picker(t,'?scene=ocean&type=natural&material=blue&weather=breeze&hour=16')
  assert.equal(sea.settings.absorbRed,.16)
  assert.equal(sea.settings.scatterTint,'#37bbce')
  assert.equal(sea.settings.weather,'breeze')
  assert.equal(sea.settings.hour,16)
})

for(const selector of ['condition=storm','weather=storm']){
  test('Silver passage stages the strait at the requested hour via '+selector,t=>{
    const {sea}=picker(t,'?look=passage&'+selector+'&hour=16.25')
    assert.deepEqual(sea.settings,recipe('ocean','cinematic','storm',{...oceanLooks.passage,hour:16.25}))
  })
}

test('Cinematic Open Sea starts with Stormlight and Kestrel across weather',t=>{
  const {$,sea,choose,frames}=picker(t,'?scene=cove&type=cinematic&hour=13')
  $('name').onclick()
  const preview=frames().find(card=>card.scene==='ocean')
  choose('Open Sea')
  for(const k of Object.keys(oceanLooks.stormlight)){
    assert.equal(preview[k],oceanLooks.stormlight[k],k)
    assert.equal(sea.settings[k],preview[k],k)
  }
  for(const weather of ['Breeze','Windy','Overcast','Rain','Storm','Clear']){
    $('conditionsBtn').onclick()
    choose(weather)
    for(const [k,v] of Object.entries(oceanLooks.stormlight))assert.equal(sea.settings[k],v,k)
    assert.equal(sea.settings.boat,true)
    assert.equal(sea.settings.land,true)
  }
  sea.set({boat:false,land:false})
  $('conditionsBtn').onclick()
  choose('Storm')
  assert.equal(sea.settings.boat,false)
  assert.equal(sea.settings.land,false)
})

test('Studio links can lower render resolution independently of the Stormlight preset',t=>{
  const {sea}=picker(t,'?scene=ocean&type=cinematic&look=stormlight&condition=storm&renderScale=0.8')
  assert.deepEqual(sea.settings,recipe('ocean','cinematic','storm',{...oceanLooks.stormlight,renderScale:.8}))
})
test('Stormlight changes light with weather, while the wave pattern and edits stay put',t=>{
  const {$,sea,choose}=picker(t,'?scene=ocean&type=cinematic&look=stormlight&condition=storm&hour=13')
  const look=oceanLooks.stormlight
  const storm=recipe('ocean','cinematic','storm',{...look,hour:13})
  assert.deepEqual(sea.settings,storm)
  assert.equal($('builtins').options.find(o=>o.value==='stormlight').textContent,'Stormlight')
  sea.set({glintScatter:.42,rainSize:.82})
  $('conditionsBtn').onclick()
  choose('Clear')
  assert.equal(sea.settings.lensBloom,recipe('ocean','cinematic','day').lensBloom)
  assert.equal(sea.settings.hour,13)
  for(const k of Object.keys(look))assert.equal(sea.settings[k],look[k],k)
  $('conditionsBtn').onclick()
  choose('Storm')
  assert.deepEqual(sea.settings,{...storm,glintScatter:.42,rainSize:.82})
})

test('Cinematic scene picker gives each basin its own finish and keeps the outdoor sky',t=>{
  const {$,sea,choose}=picker(t,'?scene=ocean&type=cinematic&condition=storm&hour=15.25')
  for(const id of ['swamp','oasis','falls','tank','cove','ocean']){
    $('name').onclick()
    choose(scenes[id][0])
    const expected=recipe(id,'cinematic','storm',id==='ocean'?oceanLooks.stormlight:{})
    for(const key of ['style','scene','bed','deep','glow','emission','reflection','glitter','lensBloom','windGrain','filmGrade','height','bedDepth','windResponse']){
      assert.equal(sea.settings[key],expected[key],id+' '+key)
    }
    assert.equal(sea.settings.weather,id==='tank'?'clear':'storm')
    assert.equal(sea.settings.hour,id==='tank'?12:15.25)
  }
})

test('Silver passage is an editable look on a calm sea and preserves manual framing',t=>{
  const {$,sea,choose}=picker(t,'?scene=ocean&type=cinematic&hour=9.25&weather=breeze')
  const view={...sea.view,altitude:3.9,yaw:21}
  sea.look(view)
  const custom={shipX:4,shipZ:38,heading:78,shipSpeed:3,followBoat:false,quality:'balanced'}
  sea.set(custom)
  const entry=$('builtins').options.find(o=>o.value==='passage')
  assert.equal(entry.textContent,'Silver passage')
  $('builtins').value=entry.value
  $('builtins').onchange()
  const expected={...oceanLooks.passage,...custom,hour:9.25}
  assert.deepEqual(sea.settings,recipe('ocean','cinematic','day',{...expected,weather:'breeze'}))
  assert.equal(sea.settings.land,true)
  assert.deepEqual(sea.view,view)
  $('conditionsBtn').onclick()
  choose('Storm')
  assert.deepEqual(sea.settings,recipe('ocean','cinematic','storm',expected))
  assert.equal(sea.settings.land,true)
  assert.deepEqual(sea.view,view)
})

test('Switching from another scene loads the tuned rain and waves without replacing the clock',t=>{
  const {$,sea,choose}=picker(t,'?scene=falls&type=game&hour=21.75&weather=storm&waveModel=fft')
  $('name').onclick()
  choose('Glass tank')
  assert.equal(sea.settings.weather,'clear')
  $('builtins').value='passage'
  $('builtins').onchange()
  assert.deepEqual(sea.settings,recipe('ocean','cinematic','storm',{...oceanLooks.passage,hour:21.75,waveModel:'fft'}))
})

test('The menu honors a locked swell and route when selecting Silver passage',t=>{
  const {$,sea}=picker(t,'?scene=ocean&type=natural&condition=storm&hour=7.5')
  const initial=sea.settings
  $('keepMotion').checked=true
  $('builtins').value='passage'
  $('builtins').onchange()
  assert.equal(sea.settings.style,'fantasy')
  for(const key of ['land','heading','shipX','shipZ','shipSpeed','waveSeed','wind','height','hour','weather'])
    assert.equal(sea.settings[key],initial[key],key)
})

test('Preview labels change one choice and the library stays guided',t=>{
  const {$,sea,choose,frames}=picker(t,'?scene=oasis&type=natural&hour=16.375&weather=rain')
  const pick=(button,label,title)=>{
    $(button).onclick()
    assert.equal($('galleryTitle').textContent,title)
    assert.equal($('stages').hidden,true)
    assert.equal($('variants').hidden,true)
    if(button==='waterKind')assert.ok(frames().every(s=>s.scene==='swamp'&&s.weather==='rain'))
    choose(label)
    assert.equal($('gallery').open,false)
    assert.equal(sea.settings.hour,16.375)
  }
  pick('name','Forest swamp','Choose a scene')
  assert.equal(sea.settings.style,'natural')
  assert.equal(sea.settings.weather,'rain')
  pick('waterKind','Cinematic','Choose a water type')
  assert.equal(sea.settings.scene,'swamp')
  assert.equal(sea.settings.weather,'rain')
  pick('conditionsBtn','Storm','Choose weather')
  assert.equal(sea.settings.scene,'swamp')
  assert.equal(sea.settings.style,'fantasy')
  assert.equal(sea.settings.weather,'storm')
  $('catalog').onclick()
  assert.equal($('stages').hidden,false)
  assert.equal($('galleryTitle').textContent,'Water library')
  choose('Anime')
  assert.ok($('gallery').open)
  assert.equal($('tiles').dataset.stage,1)
})

test('Going back to water types shows the Open Sea Game finish, including its line scale',t=>{
  const {$,choose,frames}=picker(t,'')
  choose('Game')
  const ocean=frames().find(c=>c.scene==='ocean')
  $('stages').children[0].onclick()
  const card=frames().find(c=>c.style==='game')
  assert.deepEqual(card,ocean)
})

test('Edited Game swatches keep hand adjustments and adopt local detail on scene change',t=>{
  for(const id of Object.keys(gameLooks)){
    const {$,sea,frames,choose}=picker(t,'?scene=cove&type=game&game='+id)
    const edits={gameTint:'#609699',gameLines:.23,gameScale:1.63,gameDepth:.74}
    sea.set(edits)
    $('name').onclick()
    const shot=frames().find(s=>s.scene==='swamp')
    choose('Forest swamp')
    const target=gamePatch({scene:'swamp'},id)
    for(const [key,value] of Object.entries({...target,...edits})){
      assert.equal(shot[key],value,id+' preview '+key)
      assert.equal(sea.settings[key],value,id+' applied '+key)
    }
  }
})

test('Game scene picker uses destination pigments and keeps custom touches',t=>{
  const {$,sea,frames,choose}=picker(t,'?scene=ocean&type=game&weather=windy')
  for(const id of Object.keys(gameLooks)){
    sea.set(gamePatch(sea.settings,id))
    $('name').onclick()
    for(const shot of frames()){
      assert.equal(gameLookKey(shot),id,shot.scene)
      assert.equal(shot.deep,gamePatch(shot,id).deep)
    }
    choose('Forest swamp')
    assert.equal(gameLookKey(sea.settings),id)
    assert.equal(sea.settings.weather,'windy')
    sea.set({gameLines:.23,shoal:'#baffdd',physics:'cartoon',splashCrown:.53,swimSpeed:2.7})
    $('name').onclick()
    choose('Palm oasis')
    assert.equal(sea.settings.gameLines,.23)
    assert.equal(sea.settings.shoal,'#baffdd')
    assert.equal(sea.settings.physics,'cartoon')
    assert.equal(sea.settings.swimSpeed,2.7)
    assert.equal(sea.settings.splashCrown,.53)
    assert.equal(sea.settings.deep,gamePatch(sea.settings,id).deep)
  }
})

test('A late shader must not paint the previous card after switching library steps',async t=>{
  let release
  const wait=new Promise(done=>{release=done})
  const {$,choose,next}=picker(t,'',()=>wait)
  const old=$('tiles').children[0].children[0]
  const first=next()
  assert.equal(old.getAttribute('aria-busy'),'true')
  choose('Cinematic')
  const current=$('tiles').children[0].children[0]
  const second=next()
  release()
  await Promise.all([first,second])
  assert.equal(old.snapshot,undefined)
  assert.equal(current.snapshot.style,'fantasy')
  assert.equal(current.getAttribute('aria-busy'),'false')
  $('gallery').close()
  await next()
})

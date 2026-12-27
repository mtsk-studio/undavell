import {test} from 'node:test'
import assert from 'node:assert/strict'
import {depthBrush,depthStroke,depthTemplate} from '../studio/brush.js'
import {copyDepthMap,depthAt} from '../src/bathymetry.js'

const options={tool:'set',depth:.5,strength:1,feather:.6,radius:2,base:12}
const grid=()=>({width:21,height:11,bounds:[-10,4,10,14],data:new Float32Array(231).fill(12)})
const at=(map,x,z)=>depthAt({depth:12},map,x,z)

test('a continuous stroke reaches the same floor at fast or slow pointer speeds',()=>{
  const a=grid(),b=grid()
  const fast=depthStroke(a,{...options,strength:.5})
  fast(-9,9)
  fast(9,9)
  const slow=depthStroke(b,{...options,strength:.5})
  for(let x=-9;x<=9;x+=.25)slow(x,9)
  slow(0,9)
  assert.deepEqual(a.data,b.data)
  assert.equal(at(a,0,9),6.25)
  assert.ok(at(a,0,10)>6.25&&at(a,0,10)<12)
  assert.equal(at(a,0,11),12)
})

test('brush extents follow world distance even on a stretched depth map',()=>{
  const a=grid()
  a.bounds[2]=30
  depthStroke(a,{...options,tool:'dry',radius:3,feather:0})(0,9)
  assert.equal(at(a,2,9),0)
  assert.equal(at(a,4,9),12)
  assert.equal(at(a,0,12),0)
  assert.equal(at(a,0,13),12)
  depthStroke(a,{...options,tool:'restore',radius:4,feather:0})(0,9)
  assert.equal(at(a,0,9),12)
})

test('smoothing reads a stable source and depth deltas clamp to wet values',()=>{
  const a=grid()
  depthStroke(a,{...options,tool:'raise',depth:20,radius:.5})(0,9)
  assert.ok(at(a,0,9)>0&&at(a,0,9)<.02)
  depthStroke(a,{...options,tool:'smooth',radius:4})(0,9)
  assert.ok(at(a,0,9)>8&&at(a,0,9)<10)
  assert.equal(at(a,1,9),at(a,-1,9))
  depthStroke(a,{...options,tool:'lower',depth:1})(-10,4)
  assert.equal(at(a,-10,4),13)
  assert.ok(a.data.every(d=>d>=0&&Number.isFinite(d)))
})

test('starters are editable map data and only a dry island cuts out the water',()=>{
  const bounds=[-48,-2,48,62]
  for(const kind of ['beach','channel','island','reef','flat']){
    const source=depthTemplate(kind,bounds,12)
    const map=copyDepthMap(source)
    assert.equal(map.width*map.height,6144)
    assert.equal(at(map,-48,-2),12)
    assert.equal(at(map,48,62),12)
    assert.equal(map.data.includes(0),kind==='island')
    if(kind!=='flat')assert.ok(Math.min(...map.data)<1)
  }
  const source=depthTemplate('existing',bounds,12,(x,z)=>x+z+50)
  assert.equal(at(source,-48,-2),0)
  assert.equal(at(source,48,62),160)
})

test('Studio paints +Z upward, commits once, rolls back cancelled strokes and keeps undo snapshots independent',t=>{
  let frame,commits=0,uploaded
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),putImageData(){},drawImage(){},
    beginPath(){},lineTo(){},moveTo(){},stroke(){},ellipse(){},arc(){},fill(){}}
  const elements=[]
  const el=tag=>{
    const e={tag,append(){},classList:{add(){}},style:{setProperty(){}},setAttribute(){},getContext:()=>ctx,
      get valueAsNumber(){return Number(this.value)},setPointerCapture(){},
      getBoundingClientRect:()=>({left:0,top:0,width:200,height:100})}
    elements.push(e)
    return e
  }
  for(const [name,value] of Object.entries({document:{createElement:el},requestAnimationFrame:fn=>{frame=fn;return 1},cancelAnimationFrame:()=>{frame=null}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{configurable:true,value})
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name])
  }
  const sea={settings:{depth:12,scene:'ocean',area:'infinite'},depthAt:()=>12,setDepthMap:m=>{uploaded=copyDepthMap(m)}}
  const brush=depthBrush(el('div'),sea,()=>commits++)
  brush.mount(el('div'))
  const board=elements.find(e=>e.tag==='canvas')
  const click=name=>elements.find(e=>e.tag==='button'&&e.textContent===name).onclick()
  const point={clientX:100,clientY:0,pointerId:1,button:0}
  brush.load(grid())
  click('Dry cutout')
  board.onpointerdown(point)
  frame()
  assert.equal(commits,0)
  assert.equal(at(uploaded,0,14),0)
  assert.equal(at(uploaded,0,4),12)
  board.onpointercancel(point)
  assert.equal(at(uploaded,0,14),12)
  board.onpointerdown(point)
  board.onpointerup(point)
  assert.equal(commits,1)
  const snapshot=brush.value()
  snapshot.data.fill(47)
  assert.equal(at(brush.value(),0,14),0)
  click('Undo')
  assert.equal(at(uploaded,0,14),12)
  click('Redo')
  assert.equal(at(uploaded,0,14),0)
  click('Clear')
  assert.equal(brush.value(),null)
  assert.equal(uploaded,null)
  assert.equal(commits,4)
  brush.load(null)
  assert.equal(commits,4)
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {zoneFrame,zoneTemplate,moveZone,zoneEditor} from '../studio/zones.js'
import {normalizeZones,flowAt} from '../src/zones.js'

const ocean={area:'infinite',scene:'ocean',zones:[]}
const scene=zoneFrame(ocean)
const [zone]=zoneTemplate(scene,'flow',1)

test('zone starters fit in world limits and map bounds include the brush radius',()=>{
  for(const frame of [scene,{x:1e5,z:-1e5,height:1000},{x:0,z:0,height:.6}]){
    for(const kind of ['flow','river','calm','surf']){
      const created=normalizeZones(zoneTemplate(frame,kind,1))
      assert.equal(created.length,kind==='river'?3:1)
      const fit=zoneFrame(ocean,created,false)
      for(const item of created)for(const i of [0,1]){
        assert.ok(Math.abs(item['x'+i]-fit.x)+item.radius<=fit.width/2)
        assert.ok(Math.abs(item['z'+i]-fit.z)+item.radius<=fit.height/2)
      }
    }
  }
  const area=zoneFrame({...ocean,depthPaint:{bounds:[10,-10,90,40]}})
  assert.equal(area.x,50)
  assert.equal(area.z,15)
})

test('dragging a segment preserves its direction, respects limits and cannot collapse the endpoints',()=>{
  const item={...zone,x0:0,z0:0,x1:10,z1:0}
  assert.equal(moveZone(item,0,10,0),item)
  const turn=moveZone(item,1,-10,10)
  const flow=flowAt({...ocean,zones:[turn]},0,5)
  assert.equal(flow.x,0)
  assert.equal(flow.z,zone.speed)
  const edge=moveZone(turn,'body',-1e6,1e6)
  assert.equal(edge.z1,100000)
  assert.equal(edge.z0,99990)
  assert.equal(edge.x0,-100000)
  assert.equal(edge.x1,-100000)
  assert.deepEqual(normalizeZones([edge])[0],edge)
})

test('the map groups a drag into one gesture, allows non-destructive stacking and reloads external edits',t=>{
  let draw
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),putImageData(){},drawImage(){},
    beginPath(){},lineTo(){},moveTo(){},stroke(){},arc(){},fill(){},setLineDash(){},fillText(){},fillRect(){}}
  const elements=[]
  const el=tag=>{
    const children=[]
    const node={tag,isConnected:true,children,options:children,append(child){children.push(child)},replaceChildren(){children.length=0},
      style:{setProperty(){}},setAttribute(){},getContext:()=>ctx,setPointerCapture(){},
      getBoundingClientRect:()=>({left:0,top:0,width:360,height:200})}
    elements.push(node)
    return node
  }
  for(const [name,value] of Object.entries({document:{createElement:el},requestAnimationFrame:fn=>{draw=fn;return 1},cancelAnimationFrame:()=>{draw=null}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{configurable:true,value})
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name])
  }
  const groups=[],sea={settings:ocean,depthAt:()=>12}
  const editor=zoneEditor(sea,{apply(next,id){
    groups.push(id)
    sea.settings={...ocean,zones:normalizeZones(next)}
    editor.sync()
  }})
  editor.mount(el('div'))
  const map=elements.find(e=>e.tag==='canvas')
  const click=name=>elements.find(e=>e.tag==='button'&&e.textContent===name).onclick()
  const event=(clientX,clientY)=>({clientX,clientY,pointerId:2,button:0})
  map.onpointerdown(event(50,170))
  map.onpointermove(event(210,100))
  draw()
  map.onpointerup(event(310,30))
  const [painted]=sea.settings.zones
  assert.ok(painted.z1>painted.z0&&painted.x1>painted.x0)
  assert.equal(groups.length,2)
  assert.ok(groups[0]&&groups[0]===groups[1])
  click('Duplicate')
  assert.equal(sea.settings.zones.length,2)
  click('↓')
  assert.equal(sea.settings.zones[0].name,painted.name+' copy')
  click('Hide')
  assert.equal(sea.settings.zones[0].enabled,false)
  click('Show')
  click('Reverse flow')
  assert.equal(sea.settings.zones[0].speed,-painted.speed)
  click('Delete')
  assert.deepEqual(sea.settings.zones,[painted])
  sea.settings={...ocean,zones:[]}
  editor.sync()
  assert.equal(elements.find(e=>e.className==='zone-inspector').hidden,true)
})

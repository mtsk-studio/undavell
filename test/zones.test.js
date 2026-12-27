import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {normalizeZones,flowAt,zoneUniforms} from '../src/zones.js'
import {advance,makeBody} from '../src/dynamics.js'
import {recipe,stylePatch} from '../src/index.js'
import {resolve,spectrum} from '../src/surface.js'
import * as slim from '../dist/undavell-water.js'
import * as full from '../dist/undavell.js'

const route={name:'Jet',enabled:true,x0:-10,z0:0,x1:10,z1:0,feather:.4,
  radius:5,speed:2,roughness:1.5,opacity:1,tint:'#00eeaa',tintStrength:.35,foam:.8}
const make=extra=>recipe('ocean','natural','day',{height:0,zones:[route],...extra})

test('Zones are immutable, bounded and supported in all editions and through style changes',()=>{
  const source=[{...route}]
  const s=make({zones:source})
  source[0].speed=-2
  assert.equal(s.zones[0].speed,2)
  assert.ok(Object.isFrozen(s.zones[0])&&Object.isFrozen(s.zones))
  assert.equal(normalizeZones(s.zones),s.zones)
  for(const change of [{name:''},{name:'a'.repeat(33)},{tint:'#33'},{speed:NaN},{radius:0},{x1:-10},{x1:1e10},{enabled:1},{typo:true}]){
    assert.throws(()=>make({zones:[{...route,...change}]}))
  }
  for(const zones of [Array(9).fill(route),[null],{},undefined,Array(2)])assert.throws(()=>make({zones}))
  for(const lib of [slim,full]){
    const restored=lib.recipe('ocean','natural','day',JSON.parse(JSON.stringify(s)))
    assert.deepEqual(restored,s)
  }
  for(const style of ['game','anime','cinematic'])assert.equal(resolve(stylePatch(s,style),s).zones,s.zones)
  const schema=JSON.parse(readFileSync(new URL('../dist/undavell.schema.json',import.meta.url)))
  assert.deepEqual(schema.properties.zones.items.required.sort(),Object.keys(route).sort())
})

test('Current masks use rounded caps, smooth overlap, and consistent world units',()=>{
  const s=make()
  assert.deepEqual(flowAt(s,0,0),{x:2,z:0,roughness:1.5,foam:.8})
  assert.ok(Math.abs(flowAt(s,0,4).x-1)<1e-6)
  assert.ok(Math.abs(flowAt(s,14,0).x-1)<1e-6)
  assert.equal(flowAt(s,-16,0).x,0)
  const turn={...route,x0:0,x1:0,z0:-10,z1:10,speed:-1,opacity:.5}
  const overlay=make({zones:[route,turn,{...route,enabled:false}]})
  assert.deepEqual(flowAt(overlay,0,0),{x:1,z:-.5,roughness:1.5,foam:.8})
  assert.throws(()=>flowAt(s,NaN,0))
  const data=zoneUniforms(overlay)
  assert.equal(data.zoneCount,2)
  assert.equal(data.zonePath[7],10)
  assert.equal(data.zoneParams[7],-1)
  assert.equal(data,zoneUniforms({...overlay,height:.5}))
  const tank={...overlay,area:'tank'}
  assert.equal(zoneUniforms(tank).zoneCount,0)
  assert.equal(flowAt(tank,0,0).x,0)
})

test('Current drift only moves free immersed props, respects wet coverage and remains opt-in',()=>{
  function run(patch,limit=100){
    const s=make({zoneDrift:1,...patch})
    const field=spectrum(s)
    const body=makeBody('ball',0,0,s)
    body.y=0
    const trail=[]
    for(let i=1;i<300;i++)advance(body,s,field,i*.01,.01,(x,z)=>trail.push([x,z]),x=>x<limit)
    return {body,trail}
  }
  const {body,trail}=run({})
  assert.ok(body.x>3&&body.x<6&&body.vx>1.5&&Math.abs(body.z)<.001)
  assert.ok(trail.length>1)
  const blocked=run({},1).body
  assert.ok(blocked.x<1&&blocked.x>.94)
  assert.equal(run({physics:'off'}).body.x,0)
  assert.equal(run({zoneDrift:0}).body.x,0)
  assert.equal(run({zones:[]}).body.x,0)
  assert.ok(run({zones:[{...route,speed:-1}]}).body.x<0)
})

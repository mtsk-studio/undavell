import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,stylePatch,waterTypes,scenes,conditions,oceanGLB} from '../src/index.js'
import {climate,spectrum,resolve,sample,rad} from '../src/surface.js'

const live=s=>climate(s,{clock:0,weather:{}},Infinity)
const field=s=>spectrum(live(s))
function energy(s){
  const {waves}=field(s)
  const a=s.wind*rad
  let variance=0,lateral=0
  for(let i=0;i<waves.length;i+=4){
    const power=waves[i+3]**2
    variance+=power
    lateral+=power*(waves[i]*Math.cos(a)-waves[i+1]*Math.sin(a))**2
  }
  return {cross:lateral/variance,height:4*Math.sqrt(.5*variance)}
}

test('Only Open Sea presets opt in, and serialized recipes retain both controls',()=>{
  for(const scene in scenes)for(const style in waterTypes)for(const condition in conditions){
    const cfg=recipe(scene,style,condition)
    const offshore=scene==='ocean'
    assert.equal(cfg.swellMix,Number(offshore))
    assert.equal(cfg.facetResponse,Number(offshore))
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(cfg))),cfg)
  }
  for(const key of ['swellMix','facetResponse'])for(const n of [-.01,1.01,Infinity,NaN]){
    assert.throws(()=>resolve({[key]:n}),RangeError)
  }
})

test('Crossing swell changes direction statistics with comparable overall height',()=>{
  for(const light of ['day','storm']){
    const s=recipe('ocean','natural',light)
    const original=energy(resolve({swellMix:0},s)),changed=energy(s)
    assert.ok(changed.cross>2*original.cross&&changed.cross<.44)
    assert.ok(Math.abs(changed.height/original.height-1)<.15)
    const rotated=energy(resolve({wind:-121},s))
    assert.ok(Math.abs(changed.cross-rotated.cross)<1e-6)
  }
})

test('Mixed seas remain ordered, invertible, and continuous across weather, with zero energy on flat water',()=>{
  const base=recipe('ocean','natural','day',{waveSeed:572,current:.35,chop:.86})
  for(const swellMix of [0,.16,.35,.67,.96,1]){
    const clear=resolve({swellMix},base)
    const a=field(clear),b=field(resolve({weather:'storm'},clear))
    assert.ok(b.rmsSlope>a.rmsSlope)
    assert.equal(field(resolve({height:0},clear)).rmsSlope,0)
    assert.deepEqual(a.phase,b.phase)
    for(let i=6;i<a.waves.length;i+=4)assert.ok(a.waves[i]>a.waves[i-4])
    for(let t=0;t<20;t+=.61){
      const point=sample(b,4.3*t,-1.8*t,t)
      assert.ok(point.converged&&Math.abs(Math.hypot(...point.normal)-1)<1e-6)
    }
    const changed=resolve(stylePatch(clear,'anime',{keepMotion:true}),clear)
    assert.deepEqual(field(clear),field(changed))
  }
})

test('Facet shading leaves CPU buoyancy and GLB geometry untouched',()=>{
  const cfg=recipe('ocean','natural','gold')
  const old=resolve({facetResponse:0},cfg),mesh=s=>oceanGLB(s,{segments:8,time:2})
  assert.deepEqual(field(cfg),field(old))
  assert.deepEqual(mesh(cfg),mesh(old))
  assert.notDeepEqual(mesh(cfg),mesh(resolve({swellMix:0},cfg)))
})

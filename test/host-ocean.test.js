import test from 'node:test'
import assert from 'node:assert/strict'
import {addWater} from '../src/three.js'
import {recipe} from '../src/catalog.js'
import {climate,sample,spectrum} from '../src/surface.js'

// CPU queries must work before the host's first frame. Allocate only the
// constructor handles required at mount, without a renderer or GPU.
function mount(settings){
  class Handle {
    setAttribute(){}
    setIndex(){}
    dispose(){}
    removeFromParent(){}
  }
  class Mesh extends Handle {
    constructor(geometry,material){
      super()
      this.geometry=geometry
      this.material=material
    }
  }
  const T={Mesh,BufferGeometry:Handle,BufferAttribute:Handle,RawShaderMaterial:Handle,
    DataTexture:Handle,WebGLRenderTarget:Handle,PerspectiveCamera:Handle,
    Vector3:Handle,Vector4:Handle,Color:Handle,DirectionalLight:Handle}
  return addWater(T,{isScene:true,add(){}},settings)
}

test('Host samples use the latest settings before the next animation frame',()=>{
  const sea=mount(recipe('ocean','natural','gold',{mode:'inherit',boat:false}))
  try{
    sea.set({height:0})
    assert.equal(sea.conditions.height,0)
    assert.equal(sea.sample(6,12).height,0)
    const storm=recipe('ocean','cinematic','storm',{mode:'inherit',boat:false})
    sea.set(storm)
    const state=climate(storm,{clock:0,weather:{}},Infinity)
    assert.deepEqual(sea.conditions,state)
    const expected=sample(spectrum(state),6,12,0)
    assert.deepEqual(sea.sample(6,12),{...expected,inside:true})
  }finally{sea.dispose()}
})

test('Immediate edits retain the active manual wake until physics is disabled',()=>{
  const sea=mount(recipe('ocean','natural','day',{mode:'inherit',boat:false,height:0}))
  try{
    sea.setWake({x:0,z:0,speed:5,heading:0})
    const wake=sea.sample(10,-28)
    assert.ok(Math.abs(wake.height)>.01)
    sea.set({sunSpread:1.6})
    assert.deepEqual(sea.sample(10,-28),wake)
    sea.set({physics:'off'})
    assert.equal(sea.sample(10,-28).height,0)
  }finally{sea.dispose()}
})

test('Host toggles FFT before the first draw while preserving style and sampled geometry',()=>{
  const sea=mount(recipe('ocean','game','day',{mode:'inherit',boat:false}))
  try{
    for(const scene of ['tank','falls','ocean']){
      const cfg=recipe(scene,'anime','day',{mode:'inherit',waveModel:'standard',quality:'low',boat:false})
      sea.set(cfg)
      const original=sea.sample(1,-2)
      sea.set({waveModel:'fft'})
      assert.equal(sea.settings.style,'anime')
      assert.notEqual(sea.sample(1,-2).height,original.height)
      const expected=sample(spectrum(sea.conditions),1,-2,0)
      assert.deepEqual(sea.sample(1,-2),{...expected,inside:true})
      sea.set({waveModel:'standard'})
      assert.deepEqual(sea.sample(1,-2),original)
    }
  }finally{sea.dispose()}
})

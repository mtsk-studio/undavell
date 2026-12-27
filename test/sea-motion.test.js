import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe} from '../src/catalog.js'
import {climate,resolve,spectrum} from '../src/surface.js'
import {voyage} from '../src/maritime.js'
import {seaShot} from '../src/shot.js'

const field=cfg=>spectrum(climate(cfg,{clock:0,weather:{}},Infinity))

test('Changing long swell preserves dispersion and short chop in physical and cinematic seas',()=>{
  for(const style of ['natural','cinematic']){
    const cfg=recipe('ocean',style,'storm')
    const base=field(resolve({swellBalance:1},cfg))
    const rough=field(resolve({swellBalance:2},cfg))
    assert.deepEqual(base.phase,rough.phase)
    assert.deepEqual(base.waves.slice(9*4),rough.waves.slice(9*4))
    assert.equal(rough.waves[3],base.waves[3]*2)
    const flat=field(resolve({swellBalance:0},cfg))
    assert.equal(flat.waves[3],0)
    assert.deepEqual(base.waves.slice(9*4),flat.waves.slice(9*4))
    assert.deepEqual(rough,field(resolve({swellBalance:2,glintExposure:0,mistDrift:0},cfg)))
    for(const invalid of [{swellBalance:2.6},{glintExposure:51},{mistDrift:-.1}]){
      assert.throws(()=>resolve(invalid,cfg),RangeError)
    }
  }
})

test('The tracking pass is continuous over its seam and compensates for camera following',()=>{
  for(const condition of ['gold','storm']){
    const cfg=recipe('ocean','cinematic',condition,{boat:true}),sea=field(cfg),sail=voyage()
    for(let j=0;j<129;j++){
      const t=j/8
      const vessel=sail.advance(cfg,sea,j?1/8:0)
      for(const ar of [16/9,1,.5625]){
        const follow=seaShot(t,cfg,vessel,ar)
        const absolute=seaShot(t,{...cfg,followBoat:false},vessel,ar)
        const loop=seaShot(t+16,cfg,vessel,ar)
        assert.deepEqual(follow,loop)
        const extraX=Math.min(.66,Math.max(0,(.97-ar)*1.09))*cfg.shipX
        const extraZ=Math.min(29,Math.max(0,(1.1-ar)*35))
        assert.ok(Math.abs(follow.x+vessel.x-cfg.shipX+extraX-absolute.x)<1e-6)
        assert.ok(Math.abs(follow.z+vessel.z-cfg.shipZ-extraZ-absolute.z)<1e-6)
        const distance=Math.hypot(absolute.x-vessel.x,absolute.z-vessel.z)
        assert.ok(distance>=33.99&&distance<75)
        assert.ok(follow.altitude>3&&follow.altitude<14)
        const later=seaShot(t+.001,cfg,vessel,ar)
        assert.ok(Math.abs(later.yaw-follow.yaw)<.04&&Math.abs(later.altitude-follow.altitude)<.01)
      }
    }
  }
})

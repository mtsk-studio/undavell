import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,oceanLooks} from '../src/catalog.js'
import {spectrum,climate,sample} from '../src/surface.js'

// For a translating surface, h_t = -vx*h_x - vz*h_z. Fit the best constant
// velocity over space and time. The explained fraction tends to one when
// the whole wave field scrolls like a sheet, whatever the wind direction.
function motion(settings){
  const field=spectrum(climate(settings,{clock:0,weather:{}},Infinity))
  const height=(x,z,t)=>sample(field,x,z,t).height
  let xx=0,zz=0,xz=0,xt=0,zt=0,tt=0,power=0
  for(const t of [0,2.25,6.5,11.3]){
    const points=[]
    // Sample in time order so FFT updates only happen once per instant.
    for(let i=0;i<160;i++){
      const x=(i*14.321)%116-58,z=(i*8.5123)%103
      const dx=(height(x+.08,z,t)-height(x-.08,z,t))/.16
      const dz=(height(x,z+.08,t)-height(x,z-.08,t))/.16
      points.push({x,z,dx,dz,h:height(x,z,t)})
    }
    for(const {x,z,dx,dz,h} of points){
      const dt=(height(x,z,t+.06)-h)/.06
      power+=h*h
      xx+=dx*dx
      zz+=dz*dz
      xz+=dx*dz
      xt+=dx*dt
      zt+=dz*dt
      tt+=dt*dt
    }
  }
  return {drift:(xt*xt*zz+zt*zt*xx-2*xt*zt*xz)/((xx*zz-xz*xz)*tt),power}
}

test('Open Sea starters cross the local wind without flattening storm swells',()=>{
  for(const [style,look] of [['natural',oceanLooks.windsea],['fantasy',oceanLooks.stormlight],['game'],['anime']]){
    const trial=weather=>{
      const cfg=recipe('ocean',style,'day',{...look,weather,quality:'balanced',boat:false})
      assert.equal(cfg.current,0)
      const result=motion(cfg)
      assert.ok(result.drift<.55,`${style} ${weather} fit ${result.drift}`)
      return result.power
    }
    const clear=trial('clear'),windy=trial('windy'),storm=trial('storm')
    assert.ok(clear>0&&clear<windy&&windy<storm,style)
  }
})
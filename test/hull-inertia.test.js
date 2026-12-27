import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe} from '../src/catalog.js'
import {spectrum,climate} from '../src/surface.js'
import {waterplane} from '../src/maritime.js'

const sea=(options={})=>climate(recipe('ocean','natural','day',{
  quality:'balanced',waveModel:'fft',height:.54,chop:.98,shortWaves:1.25,scale:1.24,
  wind:-19,swellTurn:102,waveSeed:37,fftEnergy:.72,fftSpread:.91,crossSwell:1.28,
  swellPeriod:10.8,swellBalance:1.94,swellMix:.85,...options
}),{weather:{},clock:0},Infinity)
const near=(a,b,tolerance=1e-9)=>assert.ok(Math.abs(a-b)<tolerance,a+' differs from '+b)

test('Hull pressure modes match the amplitude and phase of both rendered wind bands',()=>{
  const {fft}=spectrum(sea({current:.46})),n=fft.size,t=4.3
  const data=fft.update(t)
  fft.hullModes().forEach(({waves,phase},band)=>{
    const spacing=fft.lengths[band]/n
    for(const i of [0,4,waves.length-4]){
      const k=waves[i+2]*spacing
      const theta=phase[i/2+1]-phase[i/2]*t
      let aligned=0,cross=0
      for(let z=0;z<n;z++)for(let x=0;x<n;x++){
        const h=data[4*((band*n+z)*n+x)],angle=theta+k*(x*waves[i]+z*waves[i+1])
        aligned+=h*Math.sin(angle)
        cross+=h*Math.cos(angle)
      }
      near(2*aligned/(n*n),waves[i+3]*fft.amplitude[band],1e-7)
      near(2*cross/(n*n),0,1e-7)
    }
  })
})

test('Cached forces survive seeks, rudder changes, resizing and wave retuning',()=>{
  const cfg={...sea(),hullInertia:1},field=spectrum(cfg)
  const at=(t,a,size=1)=>waterplane(cfg,field,t,8,-17,a,28*size,8.38*size)
  const initial=at(8,.4)
  assert.notDeepEqual(at(2,.4),initial)
  assert.notDeepEqual(at(8,.7),initial)
  assert.notDeepEqual(at(8,.4,.3),initial)
  assert.deepEqual(at(8,.4),initial)
  // The pressure solver needs neither texture readback nor a new FFT.
  assert.equal(field.fft.version,0)
  const dry=waterplane(cfg,{...field,fft:null},8,8,-17,.4,28,8.38)
  assert.notDeepEqual(initial,dry)
  field.fft.retune({...cfg,height:0})
  assert.deepEqual(at(8,.4),dry)
  field.fft.retune(cfg)
  assert.deepEqual(at(8,.4),initial)
  assert.deepEqual(waterplane({...cfg,physics:'off'},field,8,8,-17,.4,28,8.38),{y:0,pitch:0,roll:0})
})

test('Inertia blends wind pressure independently of impacts and signed encounter speed',()=>{
  const cfg=sea(),field={...spectrum(cfg),waves:[],phase:[]}
  const at=(hullInertia,speed,stability=1)=>waterplane({...cfg,hullInertia,stability},
    {...field,userWake:{state:{speed}}},.18,0,0,0,4,1.3)
  const base=at(0,0),full=at(1,0),half=at(.5,0)
  assert.notDeepEqual(full,at(1,6))
  assert.notDeepEqual(full,at(1,0,2))
  for(const key of ['roll','pitch'])
    near(Math.tan(half[key]),.5*(Math.tan(base[key])+Math.tan(full[key])))
  field.impacts=Float32Array.of(.55,1.2,0,1)
  const kick=state=>Math.tan(state.roll)
  assert.notDeepEqual(at(1,0),full)
  near(kick(at(1,0))-kick(full),kick(at(0,0))-kick(base))
})

test('Steep crossing seas keep broad heave while filtering harsh hull accelerations',()=>{
  const cfg=sea(),field=spectrum(cfg),speed=5.5,a=Math.PI/5
  field.vessel={state:{speed}}
  const paths=[[],[]]
  for(let i=0;i<24*12;i++){
    const t=i/24,x=-12+speed*t*Math.sin(a),z=56+speed*t*Math.cos(a)
    paths.forEach((path,hullInertia)=>path.push(waterplane({...cfg,hullInertia},field,t,x,z,a,28,8.38)))
  }
  const energy=values=>values.reduce((sum,v)=>sum+v*v,0)
  for(const key of ['y','pitch','roll']){
    const [raw,filtered]=paths.map(path=>path.map(state=>state[key]))
    const acceleration=path=>energy(path.slice(2).map((v,i)=>v-2*path[i+1]+path[i]))
    assert.ok(acceleration(filtered)<.5*acceleration(raw),key)
    if(key==='y')near(energy(filtered)/energy(raw),1,.15)
  }
})

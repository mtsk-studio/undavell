import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,oceanLooks} from '../src/catalog.js'
import {climate,spectrum,sample,resolve} from '../src/surface.js'
import {voyage,trawler,pose,sternProfile} from '../src/maritime.js'
import {halfBeam} from '../src/trawler.js'

for(const film of [false,true])test((film?'Cinematic ':'')+'Kestrel matches all fourteen hydrostatic sections',()=>{
  const mesh=trawler(film),{vertices,indices}=mesh
  assert.equal(trawler(film),mesh)
  assert.notEqual(trawler(!film),mesh)
  assert.ok(vertices.every(Number.isFinite))
  assert.ok(indices.length<75000&&indices.every(i=>i<vertices.length/6))
  const lines=new Map()
  for(let i=0;i<vertices.length;i+=6){
    if(Math.abs(vertices[i+1]-1.05)>1e-5)continue
    const z=vertices[i+2]
    if(!lines.has(z))lines.set(z,[])
    lines.get(z).push(vertices[i])
  }
  assert.equal(halfBeam.length,14)
  halfBeam.forEach((w,j)=>{
    for(const side of [-1,1])assert.ok(lines.get(j*2-13).some(x=>Math.abs(x-w*side)<1e-5))
  })
})

test('The Three.js hull reverses only its aft stencil for the opposite camera convention',()=>{
  const studio=trawler(true).vertices,host=trawler(true,true).vertices
  let changed=0
  assert.equal(studio.length,host.length)
  for(let i=0;i<host.length;i+=6){
    if(studio[i]===host[i])continue
    changed++
    assert.ok(Math.abs(host[i+2]+14.277)<.04&&Math.abs(host[i])<1.45)
    assert.equal(host[i],-studio[i])
  }
  assert.ok(changed>100)
})

test('Cinematic storm samples the full moving transom without changing the sea',()=>{
  const cfg=climate(recipe('ocean','cinematic','storm',{...oceanLooks.stormlight,quality:'balanced'}),
    {weather:{},clock:0},Infinity)
  const field=spectrum(cfg),pilot=voyage(),levels=new Float32Array(26)
  pilot.advance(cfg,field,2.35)
  const boat=pose(cfg,field,2.35)
  const {origin,basis}=boat
  const point=(x,i)=>origin[i]+basis[i]*x+basis[3+i]*cfg.draft-14.25*basis[6+i]
  const surface=sample(field,point(0,0),point(0,2),2.35).height
  assert.equal(sternProfile(field,2.35,boat,cfg.draft,levels),levels)
  assert.equal(levels[12],Math.fround(surface))
  for(let i=0;i<13;i++){
    const x=(i-6)*.6
    assert.equal(levels[2*i],Math.fround(sample(field,point(x,0),point(x,2),2.35).height))
    assert.equal(levels[2*i+1],Math.fround(point(x,1)))
  }
  assert.ok(Math.abs(levels[12]-.5*(levels[0]+levels[24]))>.01)
})

test('Focused storm crests load both rails consistently across playback seeks',()=>{
  const cfg=climate(recipe('ocean','cinematic','storm',{...oceanLooks.stormlight,quality:'balanced'}),
    {weather:{},clock:0},Infinity)
  const field=spectrum(cfg),pilot=voyage(),speeds=new Float32Array(28)
  pilot.advance(cfg,field)
  assert.ok(field.fft.ridge[2]>0)
  const start=pose(cfg,field,1.1,speeds),saved=speeds.slice()
  assert.deepEqual(pose(cfg,field,1.1),start)
  const strength=field.fft.ridge[2]
  field.fft.ridge[2]=0
  const plain=pose(cfg,field,1.1,speeds)
  assert.notDeepEqual(plain,start)
  assert.notDeepEqual(speeds,saved)
  field.fft.ridge[2]=strength
  for(let i=1;i<=120;i++){
    const frame=pose(cfg,field,i/12,speeds)
    assert.ok(frame.origin.every(Number.isFinite)&&frame.basis.every(Number.isFinite))
    assert.ok(speeds.every(Number.isFinite))
  }
  assert.deepEqual(pose(cfg,field,1.1,speeds),start)
  assert.deepEqual(speeds,saved)
  assert.equal(field.fft.version,0)
  const locked={...cfg,physics:'off'}
  assert.deepEqual(pose(locked,field,0),pose(locked,field,3,speeds))
  assert.equal(speeds.some(Boolean),false)
})

test('Steered wake bends with signed yaw rate and retains physical surface normals',()=>{
  const calc=(rudder,wakeStrength=1)=>{
    const cfg=recipe('ocean','natural','day',{height:0,heading:0,shipSpeed:6,wakeStrength})
    const field=spectrum(cfg),pilot=voyage()
    pilot.advance(cfg,field)
    pilot.helm({view:'bow',manual:true,throttle:.66,rudder},cfg)
    const ship=pilot.advance(cfg,field,2)
    const a=ship.heading*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
    return (x,back)=>{
      const u=ship.x+x*c-back*s,v=ship.z-x*s-back*c
      const {height,normal:n}=sample(field,u,v,2),e=.0001
      const delta=(i,j)=>sample(field,u+i,v+j,2).height
      assert.ok(Math.abs((delta(e,0)-delta(-e,0))/(2*e)+n[0]/n[1])<1e-6)
      assert.ok(Math.abs((delta(0,e)-delta(0,-e))/(2*e)+n[2]/n[1])<1e-6)
      return height
    }
  }
  const left=calc(-1),right=calc(1),off=calc(1,0)
  let difference=0
  for(const x of [7,8,9,10,11,12,13,14]){
    assert.ok(Math.abs(left(-x,28)-right(x,28))<1e-5)
    difference+=Math.abs(left(x,28)-right(x,28))
    assert.equal(off(x,28),0)
  }
  assert.ok(difference>.1)
})

test('Independent controls separate the short wind sea from long swell and optical effects',()=>{
  const cfg=recipe('ocean','cinematic','storm')
  const base=spectrum(cfg)
  const smooth=spectrum(resolve({shortWaves:0},cfg))
  assert.equal(smooth.waves[3],base.waves[3])
  assert.equal(smooth.waves[59],0)
  assert.ok(base.waves[59]>0)
  const edit=resolve({grainScale:.48,rippleSpeed:0,sprayAmount:0,wakeFoam:2},cfg)
  assert.deepEqual(spectrum(edit).waves,base.waves)
  assert.deepEqual(resolve(JSON.parse(JSON.stringify(edit))),edit)
  assert.notEqual(spectrum(resolve({crossSwell:.68},cfg)).waves[0],base.waves[0])
  for(const k of ['shortWaves','crossSwell','grainScale','rippleSpeed','sprayAmount','wakeFoam','wakeStrength']){
    assert.throws(()=>resolve({[k]:-1},cfg),RangeError)
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,oceanLooks} from '../src/catalog.js'
import {climate,resolve,spectrum,sample} from '../src/surface.js'
import {voyage,channel} from '../src/maritime.js'
import {cliffRanges,cameraFrame} from '../src/renderer.js'

function calm(options={},wake){
  const cfg=recipe('ocean','cinematic','gold',{boat:true,height:0,shipX:0,shipZ:32,heading:0,shipSpeed:6,...options})
  const field=spectrum(cfg),pilot=voyage()
  if(wake)pilot.setWake(wake)
  pilot.advance(cfg,field)
  return (x,z)=>sample(field,x,z,0)
}

test('Moving bow raises the water and cuts a trough, stopped or disabled hulls exert no pressure',()=>{
  const moving=calm()
  assert.ok(moving(2.6,43).height>.15)
  assert.ok(moving(4.4,43).height<0)
  for(const options of [{shipSpeed:0},{physics:'off'},{boat:false}]){
    const still=calm(options)
    for(const z of [43,10])assert.equal(still(2.6,z).height,0)
  }
})

test('Water normals follow the pressure of a turning, scaled host vessel',()=>{
  for(const heading of [-135,0,58,90])for(const length of [8,28,50]){
    const read=calm({boat:false},{x:-6,z:20,speed:5,heading,length})
    const a=heading*Math.PI/180,c=Math.cos(a),s=Math.sin(a),scale=length/28
    const x=-6+(3.1*c+11*s)*scale,z=20+(11*c-3.1*s)*scale
    const {normal:[nx,ny,nz],height}=read(x,z),e=.0001
    assert.ok(height>.04)
    const dx=(read(x+e,z).height-read(x-e,z).height)/(2*e)
    const dz=(read(x,z+e).height-read(x,z-e).height)/(2*e)
    assert.ok(Math.abs(dx+nx/ny)<1e-6&&Math.abs(dz+nz/ny)<1e-6)
  }
})

test('Ocean orbits cannot pull the pressure line or its normal away from the hull',()=>{
  const config=recipe('ocean','cinematic','storm',{...oceanLooks.stormlight,
    shipSpeed:8,shipX:0,shipZ:32,heading:0,boat:true})
  const field=spectrum(climate(config,{weather:{},clock:0},Infinity))
  voyage().advance(config,field)
  const ocean={...field,vessel:null}
  const pressure=calm({shipSpeed:8,wakeStrength:field.wakeStrength,kelvinWake:field.kelvinWake})
  assert.ok(field.drift>0&&field.fft.orbit>0)
  for(const t of [0,.7,2.1,3.92,7])for(const [x,z] of [[2.6,43],[-4.6,32],[6,32],[3.8,37]]){
    const a=sample(field,x,z,t),b=sample(ocean,x,z,t),p=pressure(x,z)
    assert.ok(Math.abs(a.height-b.height-p.height)<1e-6)
    for(const i of [0,2]){
      const slope=n=>n.normal[i]/n.normal[1]
      assert.ok(Math.abs(slope(a)-slope(b)-slope(p))<1e-6)
    }
  }
  assert.ok(pressure(4.6,32).height<-.05)
  assert.ok(pressure(6,32).height>.05)
})

test('Cliff culling keeps all visible vertices for the camera and its mirror',()=>{
  for(const low of [true,false]){
    const {groups,indices,vertices}=channel(low)
    assert.equal(groups[0].first,0)
    for(let i=0;i<groups.length;i++){
      const box=groups[i],end=groups[i+1]?.first??indices.length
      for(let j=box.first;j<end;j++){
        const k=6*indices[j],x=vertices[k],y=vertices[k+1],z=vertices[k+2]
        assert.ok(x>=box.x0&&x<=box.x1&&y>=box.y0&&y<=box.y1&&z>=box.z0&&z<=box.z1)
      }
    }
    for(const flip of [-1,1])for(const [pitch,yaw,h] of [[90,0,50],[8,0,6],[22,-43,130],[43,67,40],[12,176,30]]){
      const camera=cameraFrame({pitch,yaw,altitude:h,fov:68},1.4)
      const spans=[]
      cliffRanges(groups,indices.length,{...camera,flip},(first,n)=>spans.push([first,first+n]))
      if(pitch===90)assert.equal(spans.length,0)
      const retained=new Uint8Array(vertices.length/6)
      for(const [a,b] of spans)for(let j=a;j<b;j++)retained[indices[j]]=1
      for(let i=0;i<vertices.length;i+=6){
        const x=vertices[i],y=vertices[i+1]*flip-h,z=vertices[i+2]
        const project=a=>x*a[0]+y*a[1]+z*a[2]
        const d=project(camera.forward)
        if(d>0&&Math.abs(project(camera.rightAxis))<=d*camera.lens[0]&&
            Math.abs(project(camera.upAxis))<=d*camera.lens[1])assert.equal(retained[i/6],1)
      }
    }
  }
})

test('Storm swell can be disabled independently of wind chop and foam',()=>{
  for(const type of ['natural','cinematic']){
    const weather=(key,stormSwell)=>climate(recipe('ocean',type,key,{stormSwell}),{weather:{},clock:0},Infinity)
    const clear=weather('day',0),wet=weather('storm',0),rough=weather('storm',1)
    assert.equal(wet.height,clear.height)
    assert.ok(rough.height>wet.height&&wet.foam>clear.foam&&wet.chop>clear.chop)
    assert.deepEqual(spectrum(wet).waves,spectrum(clear).waves)
    assert.deepEqual(spectrum(rough).phase,spectrum(clear).phase)
  }
})

test('Offshore controls survive JSON transfer and reject out-of-range values',()=>{
  const cfg=recipe('ocean','cinematic','storm',{microDetail:.4,draft:1.3,stability:2,stormSwell:.7})
  assert.ok(cfg.sunSpread>recipe('ocean','cinematic','gold').sunSpread)
  assert.deepEqual(resolve(JSON.parse(JSON.stringify(cfg))),cfg)
  for(const [key,value] of Object.entries({microDetail:2.1,draft:0,stability:4,stormSwell:-.01})){
    assert.throws(()=>resolve({[key]:value},cfg),RangeError)
  }
})

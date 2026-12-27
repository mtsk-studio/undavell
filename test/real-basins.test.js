import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,stylePatch} from '../src/catalog.js'
import {basinGrid,bedDepthAt,depthAt,depthUniforms,shoreProfile,shoreline,swampPace} from '../src/bathymetry.js'
import {resolve,spectrum,sample} from '../src/surface.js'
import {advance,makeBody} from '../src/dynamics.js'
import {flowAt,plungeRun,landing} from '../src/zones.js'

test('curved waterfall roller follows the height field, including its transverse slope',()=>{
  const setup=(fallsHeight,flow)=>spectrum(recipe('falls','natural','day',{height:0,fallsHeight,flow}))
  const base=setup(11,.92)
  assert.ok(base.cascade.power>setup(4,.92).cascade.power)
  assert.ok(base.cascade.power>setup(11,.28).cascade.power)
  const {run}=base.cascade
  assert.ok(landing(-2,run).z>landing(0,run).z+.5)
  for(const x of [-8.52,-4.92,-2.28,.67,3.91,5.64]){
    const centre=x===-8.52?23.6-run:landing(x,run).z
    for(const z of [centre-.4,centre+.13,centre+1.9]){
      const normal=sample(base,x,z,.45).normal,eps=.0001
      const height=x=>sample(base,x,z,.45).height
      const slope=(height(x+eps)-height(x-eps))/(2*eps)
      assert.ok(Math.abs(-normal[0]/normal[1]-slope)<.0001)
    }
  }
})

const profiles={
  cove:[[-16,35],[0,48]],falls:[[0,0],[0,17]],swamp:[[8,0],[0,0]],oasis:[[16,8],[0,8]]
}
for(const [scene,[near,deep]] of Object.entries(profiles)){
  test(scene+' shares underwater terrain, damping and physical floor',()=>{
    const s=recipe(scene,'natural','day'),grid=basinGrid(s)
    assert.equal(s.physics,'physical')
    assert.equal(s.density,scene==='cove'?1025:1000)
    assert.ok(grid?.basin)
    const a=depthAt(s,grid,...near),b=depthAt(s,grid,...deep)
    assert.ok(a>0&&a<b&&b<=s.bedDepth)
    assert.equal(bedDepthAt(s,grid,...near),a)
    assert.equal(bedDepthAt(s,grid,400,400),s.bedDepth)
    assert.equal(depthUniforms(s,grid,null).mappedBed,true)
    assert.equal(depthUniforms(s,grid,null).wetFeather,0)
    const shore=shoreline(s,grid)
    assert.ok((shoreProfile(shore,...near)?.[0]??1)<=(shoreProfile(shore,...deep)?.[0]??1))
    assert.equal(basinGrid({...s,hour:1}),grid)
    const deeper=resolve({bedDepth:s.bedDepth*2},s)
    const doubled=basinGrid(deeper,grid)
    assert.equal(grid.shape,doubled.shape)
    assert.ok(Math.abs(depthAt(deeper,doubled,...near)-a*2)<.001)
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(s))),s)
    const ball=makeBody('ball',...deep,s)
    ball.y=-15
    advance(ball,s,spectrum(s),0,.01,()=>{})
    assert.ok(Math.abs(ball.y-(ball.radius-bedDepthAt(s,grid,ball.x,ball.z)))<.001)
  })
}

test('The winding channel has shallows, deeper pools and matching contact depths',()=>{
  for(const style of ['natural','cinematic']){
    const s=recipe('swamp',style,'day'),g=basinGrid(s)
    const depth=(x,z)=>bedDepthAt(s,g,x,z)
    assert.ok(depth(2,6)>2.3&&depth(4,17)>2.1)
    assert.ok(depth(-2,6)<depth(0,6)&&depth(0,6)<depth(2,6)&&depth(2,6)>depth(4,6))
    assert.ok(depth(1,12)<depth(2,6)-1)
    assert.ok(depthUniforms(s,g,null).bedSpan[1]>=depth(2,6))
    assert.ok(depth(2,6)===depthAt(s,g,2,6))
    const flat={...s,basinRelief:0}
    assert.equal(bedDepthAt(flat,basinGrid(flat),2,6),s.bedDepth)
  }
})

test('Swamp drag is limited and respects vegetation, depth, and physical mode',()=>{
  const s=recipe('swamp','natural','day')
  assert.ok(swampPace(s,0,0,-.12,.69)<.9)
  assert.equal(swampPace(s,0,0,-1,2.5),1)
  for(const patch of [{physics:'off'},{physics:'cartoon'},{scene:'cove'},{mode:'inherit'},
    {simpleBed:true},{bankCover:0,plants:0},{land:false}]){
    assert.equal(swampPace({...s,...patch},0,0,-.1,.6),1)
  }
  let slow=1
  for(let x=-3;x<3;x+=.02)slow=Math.min(slow,swampPace(s,x,2,-.77,1))
  assert.ok(slow>.6&&slow<.8)
})

test('the cove shelf follows the western headland and has no rectangular drop-off',()=>{
  const s=recipe('cove','cinematic','day'),grid=basinGrid(s)
  const fraction=(x,z)=>depthAt(s,grid,x,z)/s.bedDepth
  assert.ok(fraction(-57,45)<.7)
  assert.ok(fraction(-20,35)<.4)
  // The former isolated turquoise spit must stay navigably deep.
  for(let x=0;x<=36;x+=3)for(let z=-24;z<=35;z+=3)assert.ok(fraction(x,z)>.9)
  assert.ok(fraction(0,48)>.9&&fraction(0,-35)>.8)
  const [left,near,right,far]=grid.bounds
  for(let x=left;x<=right;x++){
    assert.equal(fraction(x,near),1)
    assert.equal(fraction(x,far),1)
    for(let z=near;z<=far;z++){
      const depth=fraction(x,z)
      if(x===left||x===right)assert.equal(depth,1)
      // Include the old chart boundary and all four edges of the new chart.
      assert.ok(Math.abs(depth-fraction(x+1,z))<.1&&Math.abs(depth-fraction(x,z+1))<.1)
    }
  }
})

test('generated terrain stays in complete scenes and gives way to authored data',()=>{
  const s=recipe('cove','natural','day'),g=basinGrid(s)
  const user={width:2,height:2,bounds:[-2,-2,2,2],data:new Float32Array([1,2,3,4])}
  assert.equal(basinGrid(s,user),user)
  for(const patch of [{land:false},{shelf:true},{area:'tank'},{basinRelief:0},{mode:'current'},{mode:'inherit'},{mode:'plain'}])
    assert.equal(basinGrid({...s,...patch},g),null)
  for(const scene of ['tank','ocean'])assert.equal(basinGrid(recipe(scene,'natural','day'),g),null)
  for(const style of ['game','anime','fantasy']){
    const other=resolve(stylePatch(s,style),s)
    assert.equal(basinGrid(other,g),g)
    assert.ok(basinGrid(resolve(stylePatch(other,'natural'),other)))
  }
})

test('waterfall outflow uses the impact position and leaves user worlds alone',()=>{
  const s=recipe('falls','natural','day'),z=25-plungeRun(s)
  assert.equal(spectrum(s).cascade.run,plungeRun(s))
  const flow=flowAt(s,0,z)
  assert.ok(flow.z<0&&flow.z<flowAt(s,0,0).z)
  assert.ok(flowAt(s,3,z).x>0&&flowAt(s,-3,z).x<0)
  assert.equal(flowAt({...s,mode:'inherit'},0,z).z,0)
  const run=cfg=>{
    const ball=makeBody('ball',0,z,cfg),field=spectrum(cfg)
    ball.y=0
    for(let i=0;i<60;i++)advance(ball,cfg,field,i/60,1/60,()=>{})
    return ball.z
  }
  assert.ok(run(s)<z-.02)
  assert.equal(run({...s,zoneDrift:0}),z)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {sceneryMesh,cruisingBoat} from '../src/scenery.js'
import {terrain,duneFloor} from '../src/terrain.js'
import {groveStyle} from '../src/habitat.js'
import {coastline} from '../src/world.js'
import {throughWindow,bedMesh,bedCone,bedRange,bedLayers,bedCopies,diveArt,detailedDive,nearBed} from '../src/dive.js'
import {sceneryData} from '../src/scenery-data.js'
import {recipe} from '../src/catalog.js'
import {shadowKey,renderProfile,cameraFrame,groveRanges} from '../src/renderer.js'

function inspect(mesh){
  const {vertices,indices}=mesh
  assert.equal(vertices.length%6,0)
  assert.ok(vertices.length>0&&vertices.every(Number.isFinite))
  assert.ok(indices.length>0&&indices.length%3===0&&indices.every(i=>i<vertices.length/6))
  const kinds=new Set()
  for(let i=3;i<vertices.length;i+=6)kinds.add(Math.floor(vertices[i]))
  return kinds
}

test('Submerged scan meshes share compact layouts and stay within the instance budget',()=>{
  const scans=new Set()
  for(const scene of ['cove','swamp','falls','ocean']){
    let triangles=0
    for(let lane=0;lane<bedLayers(scene);lane++){
      const mesh=bedMesh(scene,lane)
      scans.add(mesh)
      assert.equal(mesh,bedMesh(scene,lane))
      const slots=inspect(mesh)
      for(const slot of slots)assert.ok(slot>=8&&slot<=23&&slot!==15)
      for(let i=4;i<mesh.vertices.length;i+=6){
        assert.ok(mesh.vertices[i]>=0&&mesh.vertices[i]<=1)
        assert.ok(mesh.vertices[i+1]>=0&&mesh.vertices[i+1]<=1)
      }
      if(lane<4)triangles+=mesh.indices.length/3
    }
    const s=recipe(scene,'cinematic','day',{visibility:60})
    for(const [quality,cap] of [['low',4],['balanced',6],['ultra',8]]){
      const side=bedRange({...s,quality})
      assert.ok(side<=cap&&side>=3)
      assert.ok(triangles*side**2<cap**2*5100)
      let leaves=0
      for(let i=4;i<bedLayers(scene);i++){
        leaves+=bedMesh(scene,i).indices.length/3*bedCopies(s,i,side)
      }
      assert.ok(leaves<=(scene==='swamp'?4900*Math.min(cap+1,6)**2:1600*cap**2))
    }
  }
  assert.equal(scans.size,16)
  assert.ok([...scans].reduce((n,m)=>n+m.indices.length/3,0)<18500)
  assert.ok(Buffer.byteLength(sceneryData.bedAtlas,'base64')<450000)
})

test('Freshwater and reef assets respect separate plant and rock controls in both dive styles',()=>{
  const expected={swamp:[8,10,11,11,19,21,22,23],cove:[13,14,9,17,18],falls:[11,9,16,11],ocean:[13,14,9,14]}
  for(const style of ['natural','cinematic'])for(const [scene,slots] of Object.entries(expected)){
    const s=recipe(scene,style,'day')
    const range=bedRange(s)
    assert.equal(bedLayers(scene),slots.length)
    for(const [i,slot] of slots.entries()){
      assert.equal(Math.floor(bedMesh(scene,i).vertices[3]),slot)
      assert.ok(bedCopies(s,i,range)>0)
      assert.equal(bedCopies({...s,plants:0},i,range)>0,i<4)
      assert.equal(bedCopies({...s,rocks:0},i,range)>0,i>=4)
    }
  }
  for(const scene of ['oasis','tank'])assert.equal(bedLayers(scene),0)
})

test('Bed culling preserves both lens edges, including shifted Three cameras and vertical dives',()=>{
  for(const pitch of [-1,-.92,-.53,0,.17,.42,.99,1]){
    for(const sx of [-.4,0,.5])for(const sy of [-.6,0,.7]){
      const lens=[.96,.68],axis=Math.sqrt(1-pitch*pitch)
      const [side,along]=bedCone(pitch,0,lens,sx,sy)
      for(const x of [-1,1])for(const y of [-1,1]){
        const dx=lens[0]*(x+sx),dz=axis+pitch*lens[1]*(y+sy)
        assert.ok(Math.abs(dx)*side-dz*axis*along<=1e-9)
      }
    }
  }
  assert.deepEqual(bedCone(.7,.52,[.5,1]),[0,0])
  assert.deepEqual(bedCone(1,0,[1,1]),[0,0])
  assert.ok(bedCone(0,0,[.5,1])[0]>.8)
})

test('Deep offshore beds can be skipped in midwater without disabling a mapped shelf',()=>{
  for(const type of ['natural','cinematic']){
    const s=recipe('ocean',type,'day')
    assert.ok(detailedDive(s))
    assert.equal(nearBed(s,-1),false)
    assert.equal(nearBed(s,1-s.bedDepth),true)
    assert.equal(nearBed({...s,bedFollowsDepth:true},-1),true)
    assert.equal(nearBed({...s,diveFalloff:.1},-1),true)
  }
})

test('Only a full eligible dive requests the underwater atlas',t=>{
  const prior=globalThis.Image
  t.after(()=>{if(prior)globalThis.Image=prior;else delete globalThis.Image})
  let loads=0
  globalThis.Image=class{constructor(){loads++}}
  for(const scene of ['swamp','falls','cove','tank','oasis','ocean']){
    const s=recipe(scene,'cinematic','day')
    for(const patch of [{simpleBed:true},{mode:'current'},{mode:'inherit'},{mode:'included'},
      {bed:'crystal'},{bed:'abyss'},{area:'tank'},{style:'anime'},{style:'game'}]){
      assert.equal(diveArt({...s,...patch}),null)
    }
    if(['tank','oasis'].includes(scene))assert.equal(diveArt(s),null)
    if(scene==='ocean')assert.equal(diveArt(s,-1),null)
    else assert.equal(diveArt({...s,land:false}),null)
  }
  assert.equal(loads,0)
  for(const scene of ['swamp','falls','cove','ocean'])for(const style of ['natural','cinematic']){
    assert.ok(diveArt(recipe(scene,style,'day')).src.endsWith(sceneryData.bedAtlas))
  }
  assert.equal(loads,1)
})

test('Full exports retain scan notices, offline credits and source attribution',async()=>{
  const text=name=>readFile(new URL('../'+name,import.meta.url),'utf8')
  const credits=await text('credits.txt'),full=await text('dist/undavell.js')
  const lean=await text('dist/undavell-water.js'),page=await text('dist/Undavell.html')
  assert.equal(await text('dist/credits.txt'),credits)
  assert.ok(page.includes(Buffer.from(credits).toString('base64')))
  assert.ok(full.includes(sceneryData.bedAtlas))
  assert.ok(!lean.includes(sceneryData.bedAtlas.slice(0,90)))
  for(const key of ['grafi (@zdenkoroman)','Robob3ar (@robobear)','creativecommons.org/licenses/by/4.0/',
    'c53807eff7c4427faacfde6c1b581532','e563bcf9d31146ed8a1bf4f61f083a00',
    'b34ed521c5bb45ca9191b6213e1830d6','f34fac656a364f8eaeab0918179d6df6',
    '26d9808f1ff64dc2a7e2d27bc9ab6ffe','5de19cd89d9f4af6884cfcb903427073',
    'b474815522af41cdb609899d6e520fac','Valery.Li','Nullifiedit','evan4129','rinaskylark','patric_ocean']){
    assert.ok(credits.includes(key)&&full.includes(key)&&page.includes(key),key)
    assert.ok(!lean.includes(key))
  }
})

test('Only an upward view into a visible Real-world shoreline needs a land capture',()=>{
  const sky=(s)=>throughWindow(s,.87,0,.5,[1,.6])
  for(const scene of ['falls','oasis','swamp','cove']){
    const s=recipe(scene,'natural','day')
    assert.equal(sky(s),true)
    assert.equal(throughWindow(s,-.78,0,.62,[1,.6]),false)
    for(const option of [{land:false},{simpleBed:true},{mode:'inherit'},{mode:'plain'},
      {mode:'current'},{mode:'included'},{style:'anime'},{style:'fantasy'},{style:'game'}]){
      assert.equal(sky({...s,...option}),false)
    }
  }
  for(const scene of ['ocean','tank'])assert.equal(sky(recipe(scene,'natural','day')),false)
})

test('Cinematic riverbanks continue behind the starting camera on both sides of the channel',()=>{
  for(const name of ['falls','swamp']){
    const s=recipe(name,'cinematic','day')
    const style=groveStyle(s,true)
    assert.equal(style,'film')
    assert.equal(groveStyle(recipe(name,'natural','day'),true),'scan')
    assert.equal(groveStyle({...s,filmGrade:0},true),'scan')
    const film=terrain(name,true,style),base=terrain(name,true,'scan')
    assert.notEqual(film,base)
    for(const sign of [-1,1])assert.ok(film.groups.some(g=>g.z< -45&&g.x*sign>4))
  }
})

test('tree culling retains every visible crown in reflected and direct views',()=>{
  for(const name of ['falls','swamp']){
    const {vertices:v,indices:ix,groups}=terrain(name,true,'scan')
    for(let i=0;i<groups.length;i++){
      const {x,y,z,first,radius}=groups[i]
      for(let j=first;j<(groups[i+1]?.first??ix.length);j++){
        const k=6*ix[j]
        assert.ok(Math.hypot(v[k]-x,v[k+1]-y,v[k+2]-z)<radius)
      }
    }
    for(const flip of [-1,1])for(const yaw of [0,128]){
      const state={...cameraFrame({yaw,pitch:flip*4,altitude:1.4,fov:58},1.6),flip,habitat:name==='falls'?3:4,fallsHeight:9}
      const visible=[]
      groveRanges(groups,ix.length,state,(at,n)=>visible.push([at,at+n]))
      assert.equal(visible[0][0],0)
      assert.ok(visible[0][1]>=groups[0].first)
      const dot=(p,d)=>p[0]*d[0]+p[1]*d[1]+p[2]*d[2]
      for(const {first,x,y,z} of groups){
        const p=[x,flip*y-1.4,z],d=dot(p,state.forward)
        if(Math.abs(dot(p,state.rightAxis))<d*state.lens[0]&&Math.abs(dot(p,state.upAxis))<d*state.lens[1])
          assert.ok(visible.some(([a,b])=>a<=first&&b>first))
      }
      assert.ok(visible.reduce((sum,[a,b])=>sum+b-a,0)<ix.length)
    }
  }
})

test('Local environment primitives are finite and fit the existing six-float batch',()=>{
  for(const name of ['sloop','canal','ridge','hill','snag','stump','bluff','ledge','stone1','stone4']){
    const mesh=sceneryMesh(name)
    inspect(mesh)
    assert.equal(sceneryMesh(name),mesh)
    const {indices:i,vertices:v}=mesh
    for(let j=0;j<i.length;j+=3){
      assert.equal(v[i[j]*6+3],v[i[j+1]*6+3])
      assert.equal(v[i[j]*6+3],v[i[j+2]*6+3])
    }
  }
  const boat=cruisingBoat()
  assert.ok(inspect(boat).has(25))
  let bow=0,stern=0,low=0,high=0
  for(let i=0;i<boat.vertices.length;i+=6){
    const x=boat.vertices[i],y=boat.vertices[i+1]
    bow=Math.min(x,bow);stern=Math.max(stern,x)
    low=Math.min(y,low);high=Math.max(high,y)
  }
  assert.ok(bow< -3.5&&stern>3.5&&low<0&&high>9&&high<10)
})

test('both dune tessellations support the camera and keep the side plunge corridor clear',()=>{
  for(const low of [true,false]){
    const {vertices:p,gridSize:n}=terrain('oasis',low,'scan')
    const i=(n/2+10)*(n+1)+n/2+20
    const a=6*i,b=6*(i+1),c=6*(i+n+2)
    const mid=k=>(p[a+k]+p[b+k]+p[c+k])/3
    assert.ok(Math.abs(duneFloor(mid(0),mid(2),low)-mid(1))<.00001)
    assert.ok(duneFloor(14,-19,low)>1.8)
    const {vertices:v}=terrain('falls',low,'scan')
    for(let j=0;j<v.length;j+=6){
      const material=v[j+3]
      if(material<16.5||material>18.5||v[j+2]<13||v[j+2]>22||v[j+1]<0)continue
      assert.ok(Math.abs(v[j]+8.52)>1.45)
    }
  }
})

test('Cinematic pool camera height is sampled from the visible dune triangles',()=>{
  const grove=groveStyle(recipe('oasis','cinematic','day'),true)
  assert.equal(grove,'film')
  for(const low of [false,true]){
    const {vertices:p,gridSize:n}=terrain('oasis',low,grove)
    for(const [x,z] of [[.25,.6],[.63,.42],[.77,.82],[.19,.13]]){
      const a=6*(Math.floor(z*n)*(n+1)+Math.floor(x*n))
      for(const b of [a+6,a+6*(n+1)]){
        const c=a+6*(n+2)
        const mid=k=>(p[a+k]+p[b+k]+p[c+k])/3
        assert.ok(Math.abs(duneFloor(mid(0),mid(2),low,grove)-mid(1))<1e-5)
      }
    }
  }
})

test('Calm foliage refreshes sun shadows on simulation time, static ground stays cached',()=>{
  const settings=recipe('oasis','cinematic','day')
  const key=(time,extra={},x=.4)=>shadowKey({...settings,vegetation:1,storm:0,...extra},
    renderProfile('balanced'),1024,[x,.7,.38],time)
  assert.equal(key(1),key(1.01))
  assert.notEqual(key(1),key(1.4))
  assert.equal(key(1,{vegetation:0}),key(2,{vegetation:0}))
  assert.notEqual(key(1),key(1,{filmGrade:0}))
  assert.notEqual(key(1),key(1,{},.402))
})

test('Shore silhouettes and shadow cache stay separate when switching art styles',()=>{
  const light=[.2,.5,.4],profile=renderProfile('balanced')
  const key=(style,ready)=>shadowKey({style,scene:'swamp',vegetation:1,landscapeReady:ready},profile,1024,light,1)
  assert.notEqual(key('natural',true),key('natural',false))
  assert.notEqual(key('natural',true),key('anime',false))
  for(const [scene,id] of [['swamp',16],['oasis',7],['falls',17]]){
    const scan=terrain(scene,true,'scan')
    assert.ok(inspect(scan).has(id))
    assert.ok(!inspect(terrain(scene,true,false)).has(id))
    assert.notEqual(terrain(scene,true,true),scan)
  }
  const coast=inspect(coastline(.4,true))
  for(const k of [19,20,21,22,23])assert.ok(coast.has(k))
  assert.ok(!inspect(coastline(.4)).has(19))
})

test('Standalone Studio embeds its own scenery and the water-only library omits the data',async()=>{
  const source=await readFile(new URL('../dist/undavell.js',import.meta.url),'utf8')
  const water=await readFile(new URL('../dist/undavell-water.js',import.meta.url),'utf8')
  const atlas=source.match(/atlas:"([A-Za-z0-9+/=]{400,})"/)
  assert.ok(atlas)
  const header=Buffer.from(atlas[1].slice(0,16),'base64')
  assert.equal(header.toString('ascii',8),'WEBP')
  assert.ok(!water.includes(atlas[1].slice(0,64)))
  assert.ok(!water.includes('/* Begin landscape */'))
  const html=await readFile(new URL('../dist/Undavell.html',import.meta.url),'utf8')
  assert.ok(html.includes(atlas[1].slice(0,64)))
})

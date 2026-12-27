import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {waterSection,sectionCSV} from '../src/bake.js'
import * as portable from '../dist/undavell-bake.js'
import {waterChannel} from '../src/channel.js'
import {resolve} from '../src/surface.js'
import {flowAt} from '../src/zones.js'
import {depthAt,bedDepthAt,paintGrid} from '../src/bathymetry.js'

const water={
  sample:(x,z)=>({inside:x>=0&&x<=6,height:z*.1,normal:[0,.8660254037844386,.5],converged:x>0}),
  depthAt:x=>2+x,
  bedDepthAt:()=>10,
  flowAt:()=>({x:2,z:1})
}

test('a ruler reads the live water without advancing it and keeps dry gaps in CSV',()=>{
  const options={from:[-1,0],to:[7,6],samples:9}
  const s=waterSection(water,options)
  assert.deepEqual(portable.waterSection(water,options),s)
  assert.equal(s.length,10)
  assert.equal(s.spacing,1.25)
  assert.equal(s.wet,7)
  assert.equal(s.unresolved,1)
  assert.deepEqual(s.points[0],{x:-1,z:0,distance:0,wet:false})
  const p=s.points[4]
  assert.equal(p.x,3)
  assert.equal(p.z,3)
  assert.ok(Math.abs(p.slope-30)<1e-7)
  assert.equal(p.distance,5)
  assert.equal(p.along,2.2)
  assert.equal(p.across,-.4)
  assert.equal(p.optical,5)
  assert.equal(p.depth,10.3)
  assert.equal(s.shallowest,s.points[1])
  assert.equal(s.deepest,s.points[7])
  assert.equal(s.fastest.speed,Math.sqrt(5))
  const reversed=waterSection(water,{...options,from:options.to,to:options.from})
  assert.equal(reversed.points[4].along,-p.along)
  assert.equal(reversed.points[4].across,-p.across)
  const csv=sectionCSV(s)
  assert.equal(portable.sectionCSV(s),csv)
  const rows=csv.trim().split('\r\n').map(row=>row.split(','))
  assert.equal(rows.length,10)
  for(const row of rows)assert.equal(row.length,rows[0].length)
  assert.deepEqual(rows[1].slice(0,6),['0','-1','0','0','',''])
  assert.equal(rows[5][9],'10.3')
  assert.throws(()=>sectionCSV({points:[{x:'=1+2'}]}),TypeError)
})

test('an entirely dry line is different from a shallow wet point',()=>{
  const s=waterSection(water,{from:[-20,0],to:[-6,0]})
  assert.equal(s.points.length,129)
  assert.equal(s.wet,0)
  assert.equal(s.shallowest,null)
  assert.equal(s.fastest,null)
  const shallow=waterSection(water,{from:[0,-150],to:[0,-120],samples:2})
  assert.equal(shallow.shallowest.depth,0)
  assert.equal(shallow.wet,2)
})

test('channel samples include true edges, linked bed, and cross-stream flow',()=>{
  const settings=resolve(waterChannel({points:[
    {x:-14,z:0,width:10,depth:3,speed:2},{x:14,z:0,width:10,depth:3,speed:2}],
    bounds:[-16,-8,16,8],resolution:129,background:0,link:true}))
  const grid=paintGrid(settings.depthPaint)
  const sea={...water,
    sample(x,z){return {...water.sample(x,z),inside:this.depthAt(x,z)>0,height:0,converged:true}},
    flowAt:(x,z)=>flowAt(settings,x,z),
    depthAt:(x,z)=>depthAt(settings,grid,x,z),
    bedDepthAt:(x,z)=>bedDepthAt(settings,grid,x,z)}
  const s=waterSection(sea,{from:[0,-8],to:[0,8],samples:33})
  assert.equal(s.points[0].wet,false)
  assert.equal(s.points[32].wet,false)
  assert.equal(s.points[16].bed,3)
  assert.equal(s.points[16].optical,3)
  assert.ok(s.points[16].across< -1)
  assert.equal(s.points[16].along,0)
  assert.ok(s.wet>14&&s.wet<24)
})

test('a ruler requires a usable controller, valid endpoints and a bounded sample count',()=>{
  const o={from:[1,2],to:[4,6]}
  for(const from of [[1,2,3],[Infinity,2],[1,-1e7],Array(2),null])assert.throws(()=>waterSection(water,{...o,from}))
  for(const samples of [0,1,1026,2.1,'3',NaN])assert.throws(()=>waterSection(water,{...o,samples}),RangeError)
  assert.throws(()=>waterSection(water,{...o,to:o.from}),RangeError)
  assert.throws(()=>waterSection({},o),TypeError)
})

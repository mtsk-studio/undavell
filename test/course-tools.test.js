import test from 'node:test'
import assert from 'node:assert/strict'
import {channelTemplate,resizeChannel,channelNearest,insertKnot,pathHistory} from '../studio/channel-tools.js'
import {waterChannel,channelSegments} from '../src/channel.js'
import {zonePoint} from '../src/zones.js'
import {resolve} from '../src/surface.js'
import {starterProject} from '../studio/studies.js'
import {workspaceJSON,readWorkspace} from '../studio/project-file.js'

test('channel handles can be inserted on a bend and scaled to a new map',()=>{
  for(const kind of ['stream','bend','mouth']){
    const path=channelTemplate(resolve({scene:'ocean'}),kind)
    const p=zonePoint(channelSegments(path)[1],.38)
    const nearest=channelNearest(path,p.x,p.z)
    assert.ok(nearest.index===1&&Math.abs(nearest.t-.38)<1e-6)
    const updated=insertKnot(path,nearest.index,nearest.t)
    assert.ok(Math.abs(updated.points[2].x-p.x)<1e-7)
    const scaled=resizeChannel(updated,[0,0,48,32])
    assert.equal(scaled.points[2].width,updated.points[2].width/2)
    assert.ok(Math.abs(scaled.points[2].z-(p.z+2)*.5)<1e-8)
    const patch=resolve(waterChannel(scaled))
    assert.ok(patch.depthPaint.data.some(n=>n>3||kind==='stream'&&n>1))
    assert.equal(patch.zones.length,path.points.length)
  }
})

test('path edits have their own gesture history before applying one water change',()=>{
  const path=channelTemplate(resolve({scene:'ocean'}))
  const h=pathHistory(path)
  const g={}
  for(let i=0;i<40;i++)h.change({...path,bank:.62+.005*i},g)
  const end=h.value
  assert.equal(h.undo(),path)
  assert.equal(h.back,false)
  assert.equal(h.redo(),end)
  h.undo()
  const latest=h.change({...path,link:false})
  assert.throws(()=>h.change({...path,resolution:0}))
  assert.equal(h.value,latest)
  assert.equal(h.ahead,false)
  assert.equal(h.undo(),path)
})

test('a Studio project retains an optional editable path without writing it into water options',()=>{
  const s=starterProject('channel')
  const channel=channelTemplate(s.settings)
  const settings=resolve(waterChannel(channel),s.settings)
  const camera={...s.camera,area:settings.area}
  const json=workspaceJSON({...s,camera,settings,channel})
  const data=JSON.parse(json)
  const loaded=readWorkspace(data)
  assert.deepEqual(loaded.channel,channel)
  assert.ok(!Object.hasOwn(loaded.settings,'channel'))
  assert.deepEqual(loaded.settings.depthPaint,waterChannel(loaded.channel).depthPaint)
  assert.throws(()=>readWorkspace({...data,channel:{...channel,points:[{}]}}))
  assert.throws(()=>readWorkspace({...data,settings:{...settings,depthPaint:null}}))
  delete data.channel
  assert.ok(!readWorkspace(data).channel)
})

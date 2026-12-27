import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cameraFrame} from '../src/renderer.js'
import {mapProjection,planeCoordinates} from '../studio/projection.js'

test('viewport paint projects the same depth sample across lenses, headings and phone crops',()=>{
  for(const [width,height] of [[390,844],[844,390],[1440,900]]){
    for(const yaw of [-171,-30,0,27,90,170]){
      const lens=cameraFrame({x:-22,z:13,altitude:45,fov:56,pitch:65,yaw},width/height)
      const {point,matrix}=mapProjection(lens,width,height)
      const m=matrix([-30,-10,50,30],256)
      for(const [u,v] of [[0,0],[1,1],[.3,.7],[.2,.8],[.09,.04]]){
        const x=-30+80*u,z=30-40*v
        const p=point(x,z)
        if(!p)continue
        const [a,b]=planeCoordinates(lens,p[0]/width,p[1]/height)
        assert.ok(Math.hypot(a-x,b-z)<1e-9)
        const at=i=>m[i]*256*u+m[i+4]*256*v+m[i+12]
        assert.ok(Math.hypot(at(0)/at(3)-p[0],at(1)/at(3)-p[1])<1e-9)
      }
    }
  }
})
test('avoid invalid horizon or underwater picks',()=>{
  for(const altitude of [-1,1]){
    const basis=cameraFrame({yaw:0,altitude,fov:50,pitch:0},1)
    assert.equal(planeCoordinates(basis,.5,.5),null)
    assert.equal(planeCoordinates(basis,.5,.2),null)
    assert.equal(mapProjection(basis,420,420).point(0,-1),null)
  }
})

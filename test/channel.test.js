import test from 'node:test'
import assert from 'node:assert/strict'
import {channel} from '../src/maritime.js'

test('Both island meshes have unit normals and closed tips above the waterline',()=>{
  for(const low of [true,false]){
    const {vertices:v,indices}=channel(low)
    for(let i=0;i<v.length;i+=6){
      const size=Math.hypot(v[i+3],v[i+4],v[i+5])
      assert.ok(Math.abs(size-1)<1e-5)
    }
    // Interior edges occur twice with opposite winding. The only
    // permissible open boundary is at the bottom of the submerged skirt.
    const edges=new Set(),count=v.length/6
    function edge(a,b){
      if(!edges.delete(b*count+a)){
        assert.ok(!edges.has(a*count+b))
        edges.add(a*count+b)
      }
    }
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2]
      edge(a,b)
      edge(b,c)
      edge(c,a)
    }
    for(const key of edges){
      assert.ok(v[6*Math.floor(key/count)+1]<0 && v[6*(key%count)+1]<0)
    }
  }
})

test('The opening view retains both western peaks and the east saddle at low detail',()=>{
  const tilt=5.7*Math.PI/180,lens=470.5/Math.tan(26.5*Math.PI/180)
  const cos=Math.cos(tilt),sin=Math.sin(tilt)
  // Surveyed landmarks in the 1672 by 941 framing, including inner ridges.
  const landmarks=[[451,85],[426,109],[505,187],[398,230],[303,259],
    [1205,168],[1184,284],[1433,209],[1379,261],[1491,295]]
  for(const low of [true,false]){
    const v=channel(low).vertices
    const error=landmarks.map(()=>Infinity)
    for(let i=0;i<v.length;i+=6){
      const y=v[i+1]-5.7,z=v[i+2],scale=lens/(z*cos-y*sin)
      const px=836+scale*v[i],py=470.5-scale*(y*cos+z*sin)
      for(let j=0;j<landmarks.length;j++){
        const [x,h]=landmarks[j]
        error[j]=Math.min(error[j],(px-x)**2+(py-h)**2)
      }
    }
    assert.ok(Math.max(...error)<3**2)
  }
})

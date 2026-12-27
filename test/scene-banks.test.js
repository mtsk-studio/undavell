import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe} from '../src/catalog.js'
import {sceneBanks,basinGrid,depthUniforms,bedDepthAt} from '../src/bathymetry.js'

test('A bare material never brings its studio pool or banks into a host',()=>{
  const chart={width:2,height:2,bounds:[-100,-2,100,2],data:new Float32Array([1,2,1,2])}
  for(const style of ['natural','fantasy','game','anime']){
    for(const scene of ['oasis','swamp','falls','cove']){
      const full=recipe(scene,style,'day',{mode:'complete',land:true})
      const grid=basinGrid(full)
      assert.equal(sceneBanks(full,grid),true)
      for(const edit of [{land:false},{mode:'plain'},{mode:'inherit'},{mode:'included'},{mode:'current'},
        {area:'rectangle'},{area:'ellipse'},{area:'tank'},{shelf:true}]){
        const s={...full,...edit}
        const empty=basinGrid(s,grid)
        assert.equal(empty,null)
        const u=depthUniforms(s,empty,0)
        assert.equal(u.sceneBanks,false)
        assert.equal(u.basinDepth,0)
        if(!s.shelf)assert.equal(bedDepthAt(s,empty,80,0),s.bedDepth)
      }
      const custom=depthUniforms(full,chart,8)
      assert.equal(custom.sceneBanks,false)
      assert.equal(custom.hasDepthMap,true)
      assert.equal(bedDepthAt({...full,bedFollowsDepth:true},chart,0,0),1.5)
    }
  }
})

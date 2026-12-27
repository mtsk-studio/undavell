import test from 'node:test'
import assert from 'node:assert/strict'
import {waterRows,cameraFrame,renderProfile} from '../src/renderer.js'

const rad=Math.PI/180
const row=([start,span,ratio],t)=>start+span*t/(1+ratio*(1-t))

test('aerial grid covers displaced water in portrait and landscape, through the horizon',()=>{
  for(const aspect of [852/1583,1,16/9,2.2])for(const h of [14,50,69,220]){
    for(const pitch of [0,21,37,51,66,75,90])for(const fov of [27,53,76]){
      const {forward,upAxis,lens}=cameraFrame({yaw:0,pitch,altitude:h,fov},aspect)
      const down=-forward[1],reach=upAxis[1]
      // At the pole the grid takes its bearing from camera up, so the
      // frustum has zero roll in the new frame for every camera yaw.
      for(const tilt of reach>.0001?[0,.27]:[0]){
        const a=Math.sin(tilt),b=Math.cos(tilt)
        const grid=waterRows(h,down,reach*a,reach*b,lens,.09,-.07)
        assert.ok(grid.every(Number.isFinite))
        assert.ok(grid[1]>0&&grid[2]>=0)
        for(const x of [-1,1])for(const y of [-1,-.5,0,.5,1]){
          const u=(x+.09)*lens[0],v=(y-.07)*lens[1]
          const sideways=u*b-v*a,vertical=u*a+v*b
          const drop=down-reach*vertical
          if(drop<=0)continue
          for(const lift of [-3,0,3]){
            const w=(h-lift)/drop
            const z=w*(reach+down*vertical)
            if(z>4299)continue
            const width=4+grid[3]*(4+Math.max(0,reach*z+down*h))
            assert.ok(row(grid,0)<=z&&row(grid,1)>=z,'missing front or rear corner')
            assert.ok(width>=Math.abs(w*sideways),'missing side edge')
          }
        }
      }
    }
  }
})

test('at 60 m and 76 degrees FOV the grid resolves waves directly below the camera',()=>{
  const down=Math.sin(75*rad),reach=Math.cos(75*rad)
  for(const aspect of [852/1583,16/9]){
    const {lens}=cameraFrame({yaw:0,pitch:75,altitude:60,fov:76},aspect)
    const grid=waterRows(60,down,0,reach,lens)
    for(const quality of ['low','balanced','high','ultra']){
      const [cols,rows]=renderProfile(quality).grid
      let previous=row(grid,0),visible=0
      for(let i=1;i<=rows;i++){
        const z=row(grid,i/rows)
        assert.ok(z>previous)
        if(Math.abs(z)<20){
          const width=4+grid[3]*(4+reach*z+down*60)
          // Long, narrow cells smear foam and highlights into stripes.
          const aspect=(z-previous)*cols/(2*width)
          assert.ok(aspect>.32&&aspect<2.5)
          visible++
        }
        previous=z
      }
      assert.ok(visible>rows*.2)
    }
  }
})

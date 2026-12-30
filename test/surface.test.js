import test from 'node:test'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {resolve,spectrum,sample,presets,ranges} from '../src/surface.js'
import {cameraFrame} from '../src/renderer.js'
import * as built from '../dist/undavell.js'
import {readFile} from 'node:fs/promises'

test('one consistent preset catalog in the module and the standalone edition',()=>{
  assert.deepEqual(presets,built.presets)
  assert.deepEqual(ranges,built.ranges)
  assert.equal(typeof built.water,'function')
  for(const preset in presets){
    const original=resolve({preset})
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(original))),original)
    assert.equal(resolve({height:0},original).height,0)
    assert.ok(Object.isFrozen(original))
    assert.deepEqual(resolve({preset},resolve({height:0},original)),original)
  }
})
test('reject invalid edits before rendering',()=>{
  for(const value of [{preset:'toString'},{height:NaN},{glitter:9},{depth:-1},{boat:1},{speed:null},{clear:1},{deep:'blue'}]){
    assert.throws(()=>resolve(value))
  }
})
test('flat sea has upward normal and zero displacement',()=>{
  const field=spectrum(resolve({height:0}))
  const surface=sample(field,42,-6,13)
  assert.equal(surface.height,0)
  assert.equal(surface.normal[1],1)
})
test('inverted world coordinates and normals agree with finite differences',()=>{
  for(const preset in presets){
    const field=spectrum(resolve({preset}))
    for(let i=0;i<100;i++){
      const x=i*.37-12,z=i*.19,t=i*.43
      const {normal:n,converged}=sample(field,x,z,t)
      assert.ok(converged)
      assert.ok(Math.abs(Math.hypot(...n)-1)<1e-8)
      const height=(dx,dz)=>sample(field,x+dx,z+dz,t).height
      const h=.001
      for(const [ix,dx,dz] of [[0,h,0],[2,0,h]]){
        const slope=(height(dx,dz)-height(-dx,-dz))/(2*h)
        assert.ok(Math.abs(slope+n[ix]/n[1])<.003)
      }
    }
  }
})
test('camera basis stays orthonormal at different orientations',()=>{
  for(const yaw of [-180,0,73]) for(const pitch of [-14,0,75]){
    const c=cameraFrame({...built.defaultView,yaw,pitch},1.5)
    const axes=[c.rightAxis,c.upAxis,c.forward]
    for(const a of axes)for(const b of axes){
      const dot=a.reduce((s,v,i)=>s+v*b[i],0)
      assert.ok(Math.abs(dot-Number(a===b))<1e-8)
    }
  }
})
// Attribution includes source URLs, but a license comment cannot load them.
// Stop at the first '*' so the exception cannot cross a comment boundary.
const executableOnly=page=>page.replace(/\/\*! Underwater scenery,[^*<>]*\*\//g,'')
test('offline studio contains all executable code and styles',async()=>{
  const page=await readFile(new URL('../dist/Undavell.html',import.meta.url),'utf8')
  // Permit only static attribution, license links and the exact handoff URLs.
  const executable=executableOnly(page)
    .replace(/^\/\*! Undavell by MTSK Studio \| [^\n]* \*\/$/m,'')
    .replace('href="https://github.com/mtsk-studio/undavell/blob/main/LICENSE"','')
    .replace("const text='Water created with Undavell by MTSK Studio - https://github.com/mtsk-studio/undavell'",'')
    .replace("    const previewHome='https://mtsk-studio.github.io/undavell/'",'')
    .replace("      'Source https://github.com/mtsk-studio/undavell — read llms.txt and INTEGRATION.md. Browser ES module with WebGL 2. Use the included file or https://mtsk-studio.github.io/undavell/undavell.js. Do not install a second copy of Three.js.',",'')
    .replace("      'For commercial use credit Undavell by MTSK Studio and link https://github.com/mtsk-studio/undavell. Preserve the LICENSE and authorship notices.',",'')
  assert.doesNotMatch(executable,/<script[^>]+src=|<link[^>]+stylesheet|^import |https?:\/\//m)
  const body=page.split('<script type="module" id="runtime">')[1].split('</script>')[0]
  // Parse the entire inline module with its real public exports.
  const check=spawnSync(process.execPath,['--input-type=module','--check'],{input:body,encoding:'utf8'})
  assert.equal(check.status,0,check.stderr)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {leanModule} from '../src/lean.js'
import * as full from '../dist/undavell.js'
import * as lean from '../dist/undavell-water.js'

const load=name=>readFile(new URL('../dist/'+name,import.meta.url),'utf8')

test('Offline and prebuilt water editions omit optional fittings and keep the public API',async()=>{
  const original=await load('undavell.js'),source=await load('undavell-water.js')
  const offline=(await load('Undavell.html')).split('id="runtime">')[1].split('// Studio entry')[0]
  assert.equal(leanModule(original),source)
  assert.equal(leanModule(source),source)
  assert.equal(offline.trimStart(),original)
  assert.equal(leanModule(offline).trimStart(),source)
  assert.deepEqual(full.oceanLooks,lean.oceanLooks)
  assert.equal(lean.oceanLooks.toon.style,'game')
  assert.throws(()=>leanModule('export const x=42'),/Rebuild/)
  const fittings=original.slice(original.indexOf('  /* Detailed fittings */'),original.indexOf('  /* End fittings */'))
  assert.ok(fittings.includes('ring(')&&source.length<=original.length-fittings.length)
  assert.doesNotMatch(source,/Detailed fittings|const packed="|^import /m)
  assert.match(source,/Kestrel base/)
  assert.deepEqual(Object.keys(lean),Object.keys(full))
  for(const mode of ['inherit','included','plain']){
    const args=['ocean','cinematic','storm',{mode}]
    assert.deepEqual(lean.recipe(...args),full.recipe(...args))
  }
})

test('Re-enabling scenery in the water edition yields a cached procedural hull',async()=>{
  const code=(await load('undavell-water.js'))+'\nexport {module_maritime as boats}'
  const {boats}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
  const film=boats.trawler(true)
  assert.ok(film.vertices.every(Number.isFinite)&&film.indices.every(i=>i<film.vertices.length/6))
  assert.notEqual(film,boats.trawler())
  const mesh=boats.trawler()
  assert.equal(mesh,boats.trawler())
  assert.ok(mesh.vertices.length>0&&mesh.vertices.every(Number.isFinite))
  assert.ok(mesh.indices.length>0&&mesh.indices.every(i=>i<mesh.vertices.length/6))
  assert.ok(mesh.indices.length<24973*3)
})

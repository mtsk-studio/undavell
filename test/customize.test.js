import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,scenes,waterTypes} from '../src/catalog.js'
import {customizeTabs,essentialGroups,sectionGroups} from '../studio/layout.js'

test('Essentials keeps at most seven relevant controls across every scene and style',()=>{
  for(const scene in scenes)for(const style in waterTypes){
    const cfg=recipe(scene,style)
    const keys=essentialGroups(cfg).flatMap(([,controls])=>controls.map(([source,key])=>{
      assert.ok(sectionGroups.some(([,names])=>names.includes(source)))
      assert.ok(Object.hasOwn(cfg,key))
      return key
    }))
    assert.equal(new Set(keys).size,keys.length)
    assert.ok(keys.length<=7)
    for(const key of ['height','deep','reflection','quality'])assert.ok(keys.includes(key))
    assert.equal(keys.includes('flow'),scene==='falls')
    assert.equal(keys.includes('transmission'),scene==='tank')
    assert.equal(keys.includes('shipSpeed'),scene==='ocean')
    assert.equal(keys.includes('foam'),scene==='ocean')
  }
  for(const patch of [{mode:'plain'},{boat:false},{area:'tank'}]){
    const keys=essentialGroups({...recipe('ocean'),...patch}).flatMap(([,controls])=>controls.map(([,k])=>k))
    assert.ok(!keys.includes('shipSpeed'))
    if(patch.mode==='plain')assert.ok(!keys.includes('reflection'))
  }
})

test('Advanced retains the full editor, remembers sections and handles tank switches and keys',t=>{
  const element=id=>({
    id,dataset:{},children:[],setAttribute(key,value){this[key]=value},
    focus(){focused=id},click(){this.onclick()},replaceChildren(){this.children=[]},
    append(child){this.children.push(child)},get childElementCount(){return this.children.length}
  })
  for(const [key,value] of Object.entries({
    document:{createElement:element},Option:class{constructor(text,value){Object.assign(this,{text,value})}}
  })){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key])
  }
  const nodes={},$=id=>nodes[id]??=element(id)
  const tabs=$('tabs').children=['tabEssentials','tabAdvanced','tabPins'].map(element)
  const menu=$('compactSection'),panel=$('customView')
  let focused,tank=false
  const nav=customizeTabs($,name=>nav.select(name,key=>tank&&['Boat','Weather','Sky','Shore','Paint','Zones','Flow'].includes(key),tank))
  const press=(index,key)=>tabs[index].onkeydown({key,preventDefault(){},stopPropagation(){}})
  tabs[0].click()
  assert.ok($('advancedSection').hidden)
  press(0,'ArrowRight')
  assert.equal(focused,'tabAdvanced')
  assert.equal(panel['aria-labelledby'],focused)
  assert.deepEqual(tabs.map(b=>b.tabIndex),[-1,0,-1])
  assert.equal(menu.value,'Surface')
  assert.equal($('advancedSection').hidden,false)
  const items=()=>menu.children.flatMap(g=>g.children)
  assert.deepEqual(items().map(o=>o.value).sort(),
    'Boat Dive Effects Finish Flow Layers Material Mix Motion Paint Physics Project Shore Sky Surface Timeline Weather Zones'.split(' '))
  assert.equal(items().find(o=>o.value==='Sky').text,'Lighting')
  menu.value='Motion'
  menu.onchange()
  press(1,'End')
  assert.equal(panel.dataset.mode,'Pins')
  assert.ok($('advancedSection').hidden)
  press(2,'ArrowRight')
  assert.equal(panel.dataset.mode,'Essentials')
  tabs[1].click()
  assert.equal(menu.value,'Motion')
  menu.value='Boat'
  menu.onchange()
  press(1,'Home')
  tank=true
  tabs[1].click()
  assert.equal(menu.value,'Surface')
  assert.ok(!items().some(o=>o.value==='Boat'))
  assert.equal(items().find(o=>o.value==='Dive').text,'Aquarium')
  tank=false
  tabs[1].click()
  assert.ok(items().some(o=>o.value==='Boat'))
  assert.equal(items().find(o=>o.value==='Dive').text,'Dive')
})
export function standalone(script,dive){
  const navigation=dive?'<button id="dive">Dive</button>':''
  const inputs=`
const dive=document.getElementById('dive')
function refresh(){if(dive)dive.textContent=sea.view.altitude<0?'Surface':'Dive'}
refresh()
if(dive)dive.onclick=()=>{
  if(sea.view.altitude<0)sea.surface()
  else sea.dive()
  refresh()
}
const keys=new Set()
let stamp=0
function swim(now){
  if(!keys.size||sea.view.altitude>=2){keys.clear();stamp=0;return}
  const v=sea.settings.swimSpeed*Math.min(.05,stamp?(now-stamp)/1000:.016)
  const diff=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
  sea.swim(diff('w','s')*v,diff('d','a')*v,diff('e','q')*v)
  stamp=now
  refresh()
  requestAnimationFrame(swim)
}
window.addEventListener('keydown',event=>{
  if(sea.view.altitude>=2||event.repeat||event.ctrlKey||event.metaKey||event.altKey)return
  const key=event.key.toLowerCase()
  if(!['w','a','s','d','q','e'].includes(key))return
  if(!keys.size&&!stamp)requestAnimationFrame(swim)
  keys.add(key)
})
window.addEventListener('keyup',event=>keys.delete(event.key.toLowerCase()))
window.addEventListener('blur',()=>keys.clear())
`
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Undavell</title>
<style>body{margin:0;overflow:hidden}button{font:600 14px system-ui;color:white;background:#103146ab;border:1px solid #ffffff55;padding:12px 18px;border-radius:28px;cursor:pointer;position:fixed;right:20px;top:20px;z-index:1}</style><body>${navigation}<script type="module">${script}\n${inputs}</scr`+'ipt></body></html>'
}

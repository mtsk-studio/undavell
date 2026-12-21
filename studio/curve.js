import {ranges} from './undavell.js'
import {chartFor} from './keys.js'

// Render the static curve when the track changes. During playback only a
// thin DOM playhead moves, independent of the ocean's frame budget.
export function curveEditor(parent,{seek,move}){
  const canvas=document.createElement('canvas')
  const marker=document.createElement('span')
  canvas.width=800
  canvas.height=260
  canvas.setAttribute('aria-label','Animation curve. Drag diamonds to retime keys or use the numeric fields below.')
  const g=canvas.getContext('2d'),w=744,h=182,left=28,top=24
  parent.append(canvas,marker)
  let clip,track,limits,drag
  const x=time=>left+w*time/clip.duration
  const y=value=>limits?top+h*(1-(value-limits[0])/(limits[1]-limits[0])):top+h/2
  function plot(sequence,item){
    if(clip?.duration===sequence.duration&&track===item)return
    clip=sequence
    track=item
    const chart=chartFor(clip,track)
    limits=chart.limits
    g.fillStyle='#061a27'
    g.fillRect(0,0,800,260)
    g.lineWidth=2
    for(let i=0;i<5;i++){
      g.strokeStyle='#9fcacc29'
      g.beginPath()
      g.moveTo(left+i*w/4,top)
      g.lineTo(left+i*w/4,top+h)
      g.moveTo(left,top+i*h/4)
      g.lineTo(left+w,top+i*h/4)
      g.stroke()
    }
    g.fillStyle='#a4c3cc'
    g.font='24px system-ui'
    for(let i=0;i<3;i++){
      g.textAlign=['left','center','right'][i]
      g.fillText(+(i*clip.duration/2).toFixed(2)+'s',left+i*w/2,244)
    }
    g.save()
    if(track.muted||!clip.enabled)g.globalAlpha=.43
    const gradient=limits?g.createLinearGradient(0,top,0,top+h):g.createLinearGradient(left,0,left+w,0)
    if(limits){
      gradient.addColorStop(0,'#63efd263')
      gradient.addColorStop(1,'#56b3dd08')
      g.beginPath()
      chart.values.forEach((v,i)=>g.lineTo(left+w*i/(chart.values.length-1),y(v)))
      g.lineWidth=5
      g.strokeStyle='#82f3dd'
      g.lineJoin='round'
      g.stroke()
      g.lineTo(left+w,top+h)
      g.lineTo(left,top+h)
      g.fillStyle=gradient
      g.fill()
    }else{
      chart.values.forEach((v,i)=>gradient.addColorStop(i/(chart.values.length-1),v))
      g.fillStyle=gradient
      g.fillRect(left,top+27,w,h-54)
    }
    for(const p of track.points){
      const a=x(p.time),b=y(p.value)
      g.lineWidth=2
      g.strokeStyle='#83ede974'
      g.beginPath()
      g.moveTo(a,top)
      g.lineTo(a,top+h)
      g.stroke()
      g.lineWidth=4
      g.strokeStyle='#072837'
      g.fillStyle='#e1fffa'
      g.beginPath()
      g.moveTo(a,b-15)
      g.lineTo(a+15,b)
      g.lineTo(a,b+15)
      g.lineTo(a-15,b)
      g.closePath()
      g.fill()
      g.stroke()
    }
    g.restore()
  }
  function location(e){
    const box=canvas.getBoundingClientRect()
    return [(e.clientX-box.left)*800/box.width,(e.clientY-box.top)*260/box.height]
  }
  const timeAt=a=>Math.max(0,Math.min(clip.duration,+((a-left)*clip.duration/w).toFixed(3)))
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||drag)return
    const [a,b]=location(e)
    let index=-1,best=40
    track.points.forEach(({time,value},i)=>{
      const distance=Math.hypot(a-x(time),b-y(value))
      if(distance<best){index=i;best=distance}
    })
    canvas.setPointerCapture(e.pointerId)
    const p=track.points[index]
    drag={id:e.pointerId,index,a,b,dx:p?a-x(p.time):0,dy:p?b-y(p.value):0}
    seek(p?p.time:timeAt(a))
  }
  canvas.onpointermove=e=>{
    if(e.pointerId!==drag?.id)return
    const [a,b]=location(e)
    if(drag.index<0){seek(timeAt(a));return}
    const patch={time:timeAt(a-drag.dx)}
    if(limits&&!e.shiftKey&&(drag.vertical||Math.abs(b-drag.b)>6)){
      drag.vertical=true
      const [min,max]=limits,step=ranges[track.key][2]
      const n=Math.round((1-(b-drag.dy-top)/h)*(max-min)/step)
      patch.value=Math.max(min,Math.min(max,+(min+n*step).toFixed(5)))
    }
    move(drag.index,patch,'curve-drag')
  }
  canvas.onlostpointercapture=()=>{drag=null}
  return {
    plot,
    cursor(t){marker.style.left=(100*x(t)/800)+'%'}
  }
}

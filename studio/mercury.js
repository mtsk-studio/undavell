/*! Liquid motion adapted from MTSK Studio Mercury, 01-mercury-typography.html.
 * github.com/mtsk-studio/profile-cards/tree/23b882b2fc6ee1629e2175df20ab10818d3294e2
 * mercury.webp and wordmark.webp were rendered by mercury-card in logo mode (#6df9ee).

MIT License

Copyright (c) 2026 MTSK Studio (original Off-Axis Studio code only)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

// The Studio uses the Mercury logo finish at rest. Only a local interaction
// needs the droplet solver. Keep it separate from the water render loop.
export function installMercury(mark){
  const image=mark.querySelector('img')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let liquid,frame=0,previous=0,deadline=0,pressed=null
  const lettering=mark.id==='mercuryName'
  const width=lettering?264:132,height=lettering?96:110
  const padX=lettering?16:14,padY=lettering?21:16
  const inkWidth=width-2*padX,inkHeight=height-2*padY
  const cursor={x:0,y:0,until:0}

  function createLiquid(){
    const canvas=document.createElement('canvas')
    canvas.width=width
    canvas.height=height
    canvas.setAttribute('aria-hidden','true')
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    if(!ctx)return
    ctx.drawImage(image,padX,padY,inkWidth,inkHeight)
    canvas.style.width=(100*width/inkWidth)+'%'
    const mask=ctx.getImageData(0,0,width,height).data
    const output=ctx.createImageData(width,height)
    const drops=[]
    for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
      const i=4*(y*width+x)
      if(mask[i+3]<12)continue
      // Neighbours in one bead share a launch angle. Staggered, jittered
      // cells gather the liquid into visible drops when the user taps.
      const gx=Math.floor((x+2*Math.sin(y*.4))/6)
      const gy=Math.floor((y+2*Math.sin(x*.5))/6)
      const phase=6.28*Math.sin(gx*73.7+gy*131.3)
      drops.push({x,y,u:x,v:y,vx:0,vy:0,free:0,s:Math.sin(phase),c:Math.cos(phase),
        r:mask[i],g:mask[i+1],b:mask[i+2],a:mask[i+3]/255})
    }
    const field=new Float32Array(width*height*4)
    const surface=new Float32Array(field.length)
    const row=width*4
    function add(i,w,p){
      field[i]+=w*p.r
      field[i+1]+=w*p.g
      field[i+2]+=w*p.b
      field[i+3]+=w
    }
    function scatter(now){
      for(const p of drops){
        const dx=p.x-cursor.x,dy=p.y-cursor.y
        const strength=44/Math.max(16,Math.hypot(dx,dy))
        const travel=118+38*p.s*p.c
        p.vx=(dx*strength+travel*p.c)*(reduced.matches ? .22 : 1)
        p.vy=(dy*strength+travel*p.s)*(reduced.matches ? .22 : 1)
        p.free=now+(reduced.matches?40:210+75*p.s)
      }
    }
    function draw(now,dt){
      field.fill(0)
      const radius=pressed===null?31:39
      for(const p of drops){
        const dx=p.x-cursor.x,dy=p.y-cursor.y
        const influence=1-(dx*dx+dy*dy)/(radius*radius)
        if(now<cursor.until&&influence>0){
          const push=influence*(pressed===null?168:240)*dt
          p.vx+=(dx+2*p.c)*push
          p.vy+=(dy+2*p.s)*push
        }
        const free=now<p.free
        const spring=free?0:(reduced.matches?260:70)*dt
        const damp=Math.exp(-(free?2.7:reduced.matches?24:10)*dt)
        p.vx=(p.vx+(p.u-p.x)*spring)*damp
        p.vy=(p.vy+(p.v-p.y)*spring)*damp
        if(p.x+p.vx*dt<1||p.x+p.vx*dt>width-2)p.vx*=-.76
        if(p.y+p.vy*dt<1||p.y+p.vy*dt>height-2)p.vy*=-.76
        p.x=Math.max(1,Math.min(width-2,p.x+p.vx*dt))
        p.y=Math.max(1,Math.min(height-2,p.y+p.vy*dt))
        const x=Math.floor(p.x),y=Math.floor(p.y),fx=p.x-x,fy=p.y-y
        const i=(y*width+x)*4
        add(i,p.a*(1-fx)*(1-fy),p)
        add(i+4,p.a*fx*(1-fy),p)
        add(i+width*4,p.a*(1-fx)*fy,p)
        add(i+width*4+4,p.a*fx*fy,p)
      }
      // Merge nearby droplets with a small tent filter before lighting the edges.
      for(let i=row;i<field.length-row;i++){
        surface[i]=.4*field[i]+.15*(field[i-4]+field[i+4]+field[i-row]+field[i+row])
      }
      const rgba=output.data
      rgba.fill(0)
      for(let i=row;i<surface.length-row;i+=4){
        const a=surface[i+3]
        if(a<.15)continue
        const nx=surface[i-1]-surface[i+7],ny=surface[i+3-row]-surface[i+3+row]
        const sheen=Math.max(-42,Math.min(124,-nx*35-ny*76))
        rgba[i]=surface[i]/a+sheen
        rgba[i+1]=surface[i+1]/a+sheen
        rgba[i+2]=surface[i+2]/a+sheen
        rgba[i+3]=(a-.15)*395
      }
      ctx.putImageData(output,0,0)
    }
    mark.append(canvas)
    return {draw,scatter}
  }
  function stop(){
    cancelAnimationFrame(frame)
    frame=0
    pressed=null
    mark.classList.remove('liquid','settling')
    liquid=null
    mark.querySelector('canvas')?.remove()
  }
  function tick(now){
    if(now>=deadline||document.hidden||!mark.offsetWidth)return stop()
    // Limit the time step when the water renderer skips a frame.
    if(now<deadline-220)liquid.draw(now,Math.max(.008,Math.min(.055,(now-previous)/1000)))
    previous=now
    mark.classList.add('liquid')
    mark.classList.toggle('settling',now>=deadline-220)
    frame=requestAnimationFrame(tick)
  }
  function ripple(event,scatter){
    if(!image.naturalWidth||(!scatter&&reduced.matches))return
    const now=performance.now()
    const rect=image.getBoundingClientRect()
    if(!rect.width)return
    cursor.x=event?padX+(event.clientX-rect.left)*inkWidth/rect.width:width/2
    cursor.y=event?padY+(event.clientY-rect.top)*inkHeight/rect.height:height/2
    cursor.until=now+(scatter?0:150)
    deadline=now+(reduced.matches?530:1480)
    if(!liquid){
      // Some embedded browsers block canvas readback. Keep the static badge.
      try{liquid=createLiquid()}catch{return}
    }
    if(!liquid)return
    if(scatter)liquid.scatter(now)
    if(!frame){
      previous=now-16
      frame=requestAnimationFrame(tick)
    }
  }
  mark.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return
    pressed=e.pointerId
    ripple(e,true)
    if(mark.isConnected)mark.setPointerCapture(pressed)
  }
  mark.onpointerenter=e=>{if(e.pointerType==='mouse')ripple(e,false)}
  mark.onpointermove=e=>{if(e.isPrimary)ripple(e,false)}
  mark.onlostpointercapture=()=>{pressed=null}
  mark.onclick=e=>{if(!e.detail)ripple(null,true)}
  reduced.addEventListener('change',stop)
  document.addEventListener('visibilitychange',stop)
}

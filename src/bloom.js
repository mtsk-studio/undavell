import {maskAt,paintAtlas,readSource,visibleField} from './fields.js'
import {flowAt} from './zones.js'

// Disturbances live independently of foam. Coordinates are metres, time is
// simulation seconds. Do not connect a reset, bank crossing or teleport.
const clamp=x=>Math.max(0,Math.min(1,x))
const cap=1800
export function readLight(rows){
  if(!Array.isArray(rows)||rows.length>cap)throw RangeError('Invalid light history')
  return Array.from(rows,r=>{
    if(!Array.isArray(r)||r.length!==10||!Array.from(r).every(n=>Number.isFinite(n)&&Math.abs(n)<=1e9)
      ||r[2]<=0||r[2]>128||r[3]<0||r[3]>16||r[4]<0||r[4]>20||Math.max(...r.slice(5,9).map(Math.abs))>80||![0,1,2,3].includes(r[9]))
      throw RangeError('Invalid light parcel')
    return [...r]
  })
}
// One bit per 32 px tile. Combine matching runs on consecutive tile rows
// so short wakes can be cleared and uploaded with only a few rectangles.
function lightTiles(rows){
  const rects=[]
  for(let y=0;y<rows.length;y++){
    let bits=rows[y]
    while(bits){
      const x=31-Math.clz32(bits&-bits)
      let width=1
      while(bits&(1<<(x+width)))width++
      const mask=((1<<width)-1)<<x
      bits&=~mask
      const above=rects.find(r=>r.x===x*32&&r.y+r.h===y*32&&r.w===width*32)
      if(above)above.h+=32
      else rects.push({x:x*32,y:y*32,w:width*32,h:32})
    }
  }
  return rects
}
export function lightField(wet){
  const last=new Map()
  let s,marks=[],clock=0,anchor=null,cache,revision=0
  function reset(){
    marks=[];clock=0;anchor=null;cache=null;last.clear();revision++
  }
  function sync(next){
    if(s&&(s.bioSource!==next.bioSource||s.bioArea!==next.bioArea||s.bioDemo!==next.bioDemo||s.regions!==next.regions||
      s.bioBoat!==next.bioBoat||s.bioObject!==next.bioObject||s.bioSwimmer!==next.bioSwimmer||s.bioTouch!==next.bioTouch))reset()
    s=next
  }
  function begin(dt){
    clock+=dt
    revision++
    let n=0
    for(const m of marks)if((m[4]+=dt)<s.bioFade)marks[n++]=m
    marks.length=n
    if(anchor&&clock-anchor[2]>.25)anchor=null
    // Dropped objects can disappear without an explicit detach event.
    // Do not keep their scene graphs alive through the motion cache.
    for(const [id,track] of last)if(clock-track[2]>1)last.delete(id)
  }
  function emit(x,z,r,p,tx,tz,speed,kind){
    if(!wet(x,z))return
    if(s.bioArea==='paint')p*=maskAt(s.regions,x,z)
    if(s.bioArea==='follow'&&kind===3)p*=anchor?clamp(1-Math.hypot(x-anchor[0],z-anchor[1])/s.bioRadius):0
    if(!(p>.001))return
    const f=flowAt(s,x,z)
    marks.push([x,z,r,Math.min(16,p),0,f.x,f.z,tx*speed,tz*speed,kind])
    if(marks.length>cap)marks.splice(0,cap>>4)
    revision++
  }
  function move(id,x,z,r,p,dt,kind='object',velocity){
    if(!(dt>0))return
    const target=id===s.bioSource
    if(s.bioArea==='follow'&&!target)return
    if(!wet(x,z)||p<=0){
      last.delete(id)
      if(target)anchor=null
      return
    }
    if(target)anchor=[x,z,clock]
    if(!(kind==='swimmer'?s.bioSwimmer:s.bioBoat&&target||s.bioObject&&(!target||kind==='object')))return
    const prev=last.get(id)
    const track=[x,z,clock,0]
    last.set(id,track)
    if(!prev||clock-prev[2]>dt*1.5+.12)return
    const dx=x-prev[0],dz=z-prev[1],d=Math.hypot(dx,dz)
    if(!d||d>Math.max(.21,dt*65))return
    const f=flowAt(s,x,z),speed=velocity??Math.hypot(dx/dt-f.x,dz/dt-f.z)
    if(speed<=s.bioMinSpeed||speed>60)return
    const gain=p*clamp((speed-s.bioMinSpeed)/Math.max(1,r))
    // Sample by distance travelled, not display refresh rate. Keep the first
    // and last active positions on a short move and split long frame steps.
    const spacing=Math.max(.022,r*.14*Math.min(1,s.bioWidth))
    if(prev[3]!==undefined&&prev.length>4&&prev[5]*dx+prev[6]*dz>=0){
      track[3]=prev[3]+d
      if(track[3]<spacing&&clock-prev[4]<.09){
        track.push(prev[4],dx,dz)
        return
      }
    }
    track[3]=0
    track.push(clock,dx,dz)
    const n=Math.min(40,Math.ceil(d/Math.max(.05,r*.26)))
    for(let i=1;i<=n;i++)emit(prev[0]+dx*i/n,prev[1]+dz*i/n,r,gain,dx/d,dz/d,speed,kind==='boat'?0:1)
  }
  function frame(quality){
    if(!marks.length){cache=null;return null}
    const size=({low:128,balanced:192,high:256,ultra:384})[quality]||192
    if(cache?.revision===revision&&cache.size===size&&cache.settings===s)return cache
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
    const draws=[]
    function add(x,z,r,energy,age,channel){
      if(energy<=.002)return
      x0=Math.min(x0,x-r);x1=Math.max(x1,x+r);z0=Math.min(z0,z-r);z1=Math.max(z1,z+r)
      draws.push([x,z,r,energy,age,channel])
    }
    for(const [x,z,r,p,age,vx,vz,sx,sz,kind] of marks){
      const a=clamp(age/s.bioFade),attack=s.bioAttack?clamp((age+.025)/s.bioAttack):1
      const gain=p*attack*(1-a)**s.bioCurve
      const cx=x+age*vx*s.bioDrift,cz=z+age*vz*s.bioDrift
      const w=r*s.bioWidth*(1+a*.74),speed=Math.hypot(sx,sz)
      const wobble=Math.sin(x*1.3+z*.79+age)*s.bioNoise
      add(cx,cz,w*(1.2+s.bioHalo),gain*.19*s.bioHalo*(kind===0?s.bioProp:1),a,1)
      add(cx,cz,w*(1+.13*wobble),gain*(kind===0?s.bioProp:1),a,0)
      if(kind===0&&speed>.001){
        for(const side of [-1,1]){
          const shift=(side+.14*wobble)/speed
          const distance=r+Math.min(speed*age,14*r)*.354
          add(cx+sz*distance*shift,cz-sx*distance*shift,w*.52,gain*s.bioArms*(1-a),a,0)
          add(cx+sz*r*shift+sx*r*1.8/speed,cz-sx*r*shift+sz*r*1.8/speed,w*.66,gain*s.bioHull*(1-a)**4,a,0)
        }
      }
    }
    if(!draws.length)return null
    const span=Math.max(2,x1-x0,z1-z0)*1.07,k=size/span
    const left=(x0+x1-span)/2,near=(z0+z1-span)/2
    const reuse=cache?.size===size
    const data=reuse?cache.data:new Uint8Array(size*size*4)
    const active=new Uint16Array(size>>5)
    if(reuse)for(const {x,y,w,h} of cache.tiles){
      for(let j=y;j<y+h;j++)data.fill(0,4*(j*size+x),4*(j*size+x+w))
    }
    for(const [x,z,r,e,a,ch] of draws){
      const u=(x-left)*k-.5,v=(z-near)*k-.5,R=Math.max(1.4,r*k)
      const stop=Math.min(size-1,v+R),inv=1/(R*R),gain=e*255
      const lo=Math.max(0,(u-R)>>5),hi=Math.min(active.length-1,(u+R)>>5)
      const mask=((2<<hi)-1)&~((1<<lo)-1)
      for(let row=Math.max(0,(v-R)>>5);row<=(stop>>5);row++)active[row]|=mask
      for(let j=Math.max(1,Math.ceil(v-R));j<=stop;j++){
        const d=1-(j-v)*(j-v)*inv
        if(d<=0)continue
        const run=R*Math.sqrt(d),end=Math.min(size-1,u+run)
        for(let i=Math.max(1,Math.ceil(u-run));i<=end;i++){
          const falloff=d-(i-u)*(i-u)*inv
          const l=4*(j*size+i),f=Math.min(255,(gain*falloff*falloff+.5)|0)
          if(f>data[l+ch]){
            if(f>Math.max(data[l],data[l+1]))data[l+2]=255*a
            data[l+ch]=f
          }
        }
      }
    }
    const tiles=lightTiles(active)
    // The previous tile footprint must be uploaded too. Otherwise an
    // emitter leaving a bay would leave stale pixels behind.
    const dirty=reuse?lightTiles(active.map((b,i)=>b|cache.active[i])):tiles
    return cache={size,data,tiles,dirty,active,box:[left,near,1/span,1],version:(cache?.version||0)+1,revision,settings:s}
  }
  return {sync,reset,begin,move,frame,forget(id){last.delete(id);if(id===s.bioSource)anchor=null},
    touch(x,z,p){if(s.bioTouch&&p>0)emit(x,z,Math.min(5,.55+p),p,0,0,0,3)},
    get anchor(){return anchor},get marks(){return marks},
    restore(v){reset();if(v)marks=readLight(v)}}
}
export function sailCourse(s,t){
  if(!s.bioEnabled||!s.bioDemo)return null
  const tank=s.area==='tank',cove=s.scene==='cove'&&!tank
  const rx=tank?s.width*.28:cove?15:5,rz=tank?s.length*.28:cove?10:4
  const a=t*(tank?.88:cove?.25:.5)
  const x=(tank?s.centerX:cove?-4:0)+rx*Math.cos(a),z=(tank?s.centerZ:cove?45:9)+rz*Math.sin(a)
  const heading=Math.atan2(-rz*Math.cos(a),rx*Math.sin(a))
  return {x,z,a:heading,r:tank?Math.max(.1,Math.min(rx,rz)*.15):cove?1.15:.7}
}
export function glowTime(s,night){
  if(s.bioLight==='always')return 1
  if(s.bioLight==='night')return night*night
  if(s.bioLight==='schedule'){
    if(s.bioOn===s.bioOff)return 1
    const elapsed=((s.hour-s.bioOn)%24+24)%24,span=(s.bioOff-s.bioOn+24)%24
    return clamp(Math.min(elapsed,span-elapsed)*2)
  }
  return (.018+.982*night**1.4)*(1-.15*s.storm)
}
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255)
export function hasFinish(s){return !!(s.bioEnabled||s.regions?.some(visibleField)||s.finishLayers?.length)}
export function finishFeatures(s){
  if(!hasFinish(s))return 0
  // Spatial effects and glow do not need two material evaluation loops.
  return 512|(s.finishLayers?.length?4096:0)
}
export function lightUniforms(s,field,night,quality,bind){
  const bloom=field.trails?.light,anchor=bloom?.anchor
  const gain=s.bioEnabled?s.bioGain*glowTime(s,night):0
  const mask=paintAtlas(s.regions)
  const trail=gain>0&&bloom?.frame(quality)
  const style=s.bioStyle==='auto'?s.style:s.bioStyle
  const shape=style==='game'?s.gamePixel?4:s.gameFacets?5:s.gameCells>.85?6:s.gameCells>.45?7:1:['natural','game','fantasy','anime'].indexOf(style)
  return {
    fieldPaint:bind('paint',mask),lightHistory:bind('light',trail||null),
    paintBounds:mask?.box||[0,0,0,0],glowBounds:trail?.box||[0,0,0,0],
    bioAnchor:[anchor?.[0]||0,anchor?.[1]||0,anchor?s.bioRadius:0,s.bioArea==='follow'?2:s.bioArea==='paint'?1:0],
    bioTone:rgb(s.bioColor),bioOld:rgb(s.bioGradient?s.bioTail:s.bioColor),
    bioPower:[gain,s.bioSensitivity,s.bioLimit,shape],
    bioReaction:[s.bioCrest?s.bioEdge:0,s.bioRain?1:0,s.bioContinuous?s.bioFloor:0,s.bioContain?1:0],
    bioCells:[s.bioDensity,s.bioScale,s.bioNoise,s.bioSeed],bioGrade:[s.bioCurve,s.bioSteps,s.bioSoft,s.bioPixel],
    bioDive:[s.bioBubbles,s.bioDepth,s.bioTempo,s.bioSwell&&s.bioBoat?1:0]
  }
}

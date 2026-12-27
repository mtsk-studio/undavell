// World-space, periodic wind waves. One inverse transform carries two real
// fields, height and the convergence of the would-be orbital displacement.
// Frequencies use rad/m and rad/s. Time is absolute so seeking is reversible.
const tau=2*Math.PI

// The generators below write both axes in bit-reversed order. Stages grow
// adjacent pairs into rows and then columns, with a positive phase rotation.
// Coefficients are already in metres, so synthesis has no 1/N scaling.
function plan(n){
  const reverse=new Uint16Array(n),turn=new Float64Array(n)
  for(let i=0;i<n;i++)reverse[i]=(reverse[i>>1]>>1)|((i&1)*(n>>1))
  for(let i=0;i<n/2;i++){
    turn[2*i]=Math.cos(tau*i/n)
    turn[2*i+1]=Math.sin(tau*i/n)
  }
  const pair=new Float32Array(2*n*n)
  // Complete a row while its samples are hot. In the vertical transform
  // adjacent columns share a rotation, so walk the two rows in lockstep.
  // The arithmetic order inside each butterfly is unchanged.
  const width=n*2
  function inverse(data=pair){
    for(let row=0;row<data.length;row+=width){
      for(let half=2;half<width;half*=2){
        const step=width/half
        for(let start=row;start<row+width;start+=half*2){
          for(let a=start,k=0;a<start+half;a+=2,k+=step){
            const b=a+half,c=turn[k],s=turn[k+1]
            const u=data[b]*c-data[b+1]*s
            const v=data[b]*s+data[b+1]*c
            data[b]=data[a]-u
            data[b+1]=data[a+1]-v
            data[a]+=u
            data[a+1]+=v
          }
        }
      }
    }
    for(let half=1;half<n;half*=2){
      const span=half*width,step=n/half
      for(let start=0;start<data.length;start+=2*span){
        for(let row=start,k=0;row<start+span;row+=width,k+=step){
          const c=turn[k],s=turn[k+1]
          for(let a=row;a<row+width;a+=2){
            const b=a+span
            const u=data[b]*c-data[b+1]*s
            const v=data[b]*s+data[b+1]*c
            data[b]=data[a]-u
            data[b+1]=data[a+1]-v
            data[a]+=u
            data[a+1]+=v
          }
        }
      }
    }
  }
  return {
    pair,
    index:(x,z)=>2*(n*reverse[z&(n-1)]+reverse[x&(n-1)]),
    // Bit reversal is its own inverse. Recover signed spatial frequencies
    // only when a hull requests the underlying travelling waves.
    frequency:i=>((reverse[i]+n/2)&(n-1))-n/2,
    inverse
  }
}

// Short crests travel through a moving wave packet. In its frame most of
// the phase is already accounted for. Cache only the slow residual rotation
// in a periodic volume shared by all spans. One frame per carrier cycle.
export function phaseRemainder(x,z){
  const radius=Math.hypot(x,z)
  return Math.round(32*(Math.sqrt(radius/17)-.5*(1+z/17)))
}

export function rippleFrames(modes){
  const n=128,slices=32,fft=plan(n)
  const pixels=new Uint8Array(n*n*4*slices)
  const terms=modes.map(({x,z,weight,phase})=>{
    const steps=phaseRemainder(x,z)
    // Compensate the average power lost to linear time interpolation.
    const gain=weight/Math.sqrt((2+Math.cos(tau*steps/slices))/3)
    return {i:fft.index(x,z),x:x*gain,z:z*gain,phase,rate:tau*steps/slices}
  })
  const pair=fft.pair
  for(let frame=0;frame<slices;frame++){
    for(let axis=0;axis<2;axis++){
      pair.fill(0)
      for(const mode of terms){
        const a=mode.phase-frame*mode.rate,w=axis?mode.z:mode.x
        pair[mode.i]+=w*Math.cos(a)
        pair[mode.i+1]+=w*Math.sin(a)
      }
      fft.inverse()
      // XY and ZW carry the cosine and sine slopes respectively.
      let p=frame*n*n*4+axis
      for(let i=0;i<pair.length;i+=2,p+=4){
        pixels[p]=Math.max(0,Math.min(255,Math.round(127.5+255*pair[i])))
        pixels[p+2]=Math.max(0,Math.min(255,Math.round(127.5+255*pair[i+1])))
      }
    }
  }
  return pixels
}

// Key random draws to physical modes, so higher resolution keeps the same
// long waves. Each wind direction has its own positive-frequency half-plane.
function randomMode(x,z,seed){
  let v=Math.imul(x,1597334677)^Math.imul(z,3812015801)^Math.imul(seed,2246822519)
  v=Math.imul(v^(v>>>16),2146121005)
  v=Math.imul(v^(v>>>15),2221713035)
  return ((v^(v>>>16))>>>0)/4294967296
}

// Editable wave spectrum. Crossfade adjacent gains in log wavelength,
// before energy scaling. This keeps quiet bands quiet when others rise.
export function waveGain(s,length){
  if(length>=32)return s.oceanBand??1
  if(length<=.5)return s.rippleBand??1
  let a,b,lo,hi
  if(length>=12){a=s.rollerBand;b=s.oceanBand;lo=12;hi=32}
  else if(length>=4){a=s.windBandGain;b=s.rollerBand;lo=4;hi=12}
  else if(length>=1.5){a=s.chopBand;b=s.windBandGain;lo=1.5;hi=4}
  else{a=s.rippleBand;b=s.chopBand;lo=.5;hi=1.5}
  if(a===b)return a??1
  const t=Math.log(length/lo)/Math.log(hi/lo)
  return (a??1)+((b??1)-(a??1))*t*t*(3-2*t)
}

function windBand(s,band,n,length,fft){
  const heading=(s.wind+(band?0:s.swellTurn||0))*Math.PI/180,wx=Math.sin(heading),wz=Math.cos(heading)
  const flow=(s.wind+(s.currentTurn||0))*Math.PI/180,fx=Math.sin(flow),fz=Math.cos(flow)
  const spread=Math.max(.12,(.18+.85*(s.fftSpread??.58))*s.crossSwell)
  const seed=s.waveSeed+band*1024
  const peak=(band?5.25:5.7)/(s.windPeak??1),limit=n*.49
  const align=s.windAlignment??0,L=length/(tau*peak)
  const entries=[]
  let energy=0,gradient=0
  for(let z=1-n/2;z<n/2;z++)for(let x=1-n/2;x<n/2;x++){
    const along=x*wx+z*wz,radius=Math.hypot(x,z)
    if(along<=0||radius>=limit)continue
    const ratio=radius/peak,k=radius*tau/length
    // A gravity-wave tail per unit area of wave-number space, enhanced
    // around the wind peak. Shorter waves have a wider directional fan.
    const spreadPower=(band?1.55:2.6)/(spread*spread*Math.max(.6,ratio))
    // Phillips energy per unit k-area. L is derived from the selected
    // dominant wave number, with the same finite-depth dispersion below.
    // Preserve an angular fan for crossing seas rather than rotating the
    // spectrum as the wind picks up. Long waves use the swell heading.
    const mu=along/radius
    const direction=mu**spreadPower
    const phillips=mu*mu
    const fan=direction+(phillips-direction)*align
    if(fan<.0001)continue
    const width=ratio<1?.077:.096
    const lobe=Math.exp(-.5*((Math.sqrt(ratio)-1)/width)**2)
    const taper=Math.min(1,5*(1-radius/limit))
    const sea=direction*Math.exp(-1.25/(ratio*ratio))*(s.peakShape??2.8)**lobe
    const windSea=align?phillips*Math.exp(-1/(k*L)**2):0
    const power=(sea+(windSea-sea)*align)/ratio**4
    const gain=taper*Math.exp(-.5*(radius/(band?22:18))**4)
    const a=gain*Math.sqrt(-Math.log(1-randomMode(x,z,seed+1))*power)
    if(a<1e-7)continue
    const omega=Math.sqrt(s.gravity*k*Math.tanh(k*s.bedDepth))+s.current*(x*fx+z*fz)*tau/length
    // Frequency response of the four-point slope stencil in writeTile.
    const dx=(8*Math.sin(tau*x/n)-Math.sin(2*tau*x/n))*n/(6*length)
    const dz=(8*Math.sin(tau*z/n)-Math.sin(2*tau*z/n))*n/(6*length)
    energy+=a*a
    const shaped=a*waveGain(s,length/radius)
    gradient+=shaped*shaped*(dx*dx+dz*dz)
    entries.push(fft.index(x,z),fft.index(-x,-z),shaped,k,omega,randomMode(x,z,seed+4097)*tau)
  }
  const coefficients=new Float64Array(entries)
  const normalization=1/Math.sqrt(2*energy)
  for(let j=2;j<coefficients.length;j+=6)coefficients[j]*=normalization
  return {coefficients,gradient:Math.sqrt(gradient/energy)}
}

function synthesize(fft,coefficients,t,height,chop,orbit){
  const {pair}=fft
  pair.fill(0)
  if(orbit)orbit.pair.fill(0)
  for(let j=0;j<coefficients.length;j+=6){
    const p=coefficients[j],q=coefficients[j+1],a=coefficients[j+2]*height
    const fold=coefficients[j+3]*chop
    const angle=coefficients[j+5]-t*coefficients[j+4]
    const re=a*Math.cos(angle),im=a*Math.sin(angle)
    // Pack H + i*C, where C(k) = chop * |k| * H(k). The negative
    // frequency must conjugate each real field separately before packing.
    pair[p]=re-fold*im
    pair[p+1]=im+fold*re
    pair[q]=re+fold*im
    pair[q+1]=fold*re-im
    if(orbit){
      // Displace toward peaks. For H=A*cos(phase) the horizontal
      // displacement is -A*sin(phase)*unit(k). Pack X+iZ in one IFFT.
      const x=orbit.dir[j/3]*chop,z=orbit.dir[j/3+1]*chop,d=orbit.pair
      d[p]=-x*im-z*re
      d[p+1]=x*re-z*im
      d[q]=-x*im+z*re
      d[q+1]=-x*re-z*im
    }
  }
  fft.inverse()
}

function orbitPlan(fft,coefficients,n){
  const dir=new Float32Array(coefficients.length/3)
  for(let j=0;j<coefficients.length;j+=6){
    const p=coefficients[j]/2
    const x=fft.frequency(p%n),z=fft.frequency(Math.floor(p/n))
    const k=Math.hypot(x,z)
    dir[j/3]=x/k
    dir[j/3+1]=z/k
  }
  return {dir,pair:new Float32Array(n*n*2)}
}

// Reuse the existing transform. Store horizontal offset and the traceless
// part of its symmetric derivative. The negative trace is already in H.a.
function writeOrbit(fft,orbit,n,length,data,start){
  // The next synthesis clears the orbital pair. Transform it in place
  // instead of copying both horizontal channels into the height buffer.
  const d=orbit.pair,mask=n-1,scale=n/(4*length)
  fft.inverse(d)
  for(let z=0;z<n;z++){
    const up=2*n*((z+1)&mask),down=2*n*((z-1)&mask),row=2*n*z
    for(let x=0;x<n;x++){
      const l=row+2*((x-1)&mask),r=row+2*((x+1)&mask),i=2*x
      data[start++]=d[row+i]
      data[start++]=d[row+i+1]
      data[start++]=(d[r]-d[l]-d[up+i+1]+d[down+i+1])*scale
      data[start++]=(d[r+1]-d[l+1]+d[up+i]-d[down+i])*scale
    }
  }
}

// A bounded second-order correction to the dominant displacement band.
// Reinforce the shoulders where swells converge and widen the troughs.
// Remove the exact DC shift before taking derivatives. Both the renderers
// and the CPU sampler then read the same height and slope at every texel.
function focusCrests(pair,rms,gain){
  // A soft knee above mean sea level gives more gain to crests
  // than troughs, with a bounded slope even at maximum focus.
  const offset=.66*rms,knee=(.53*rms)**2
  let sum=0
  for(let i=0;i<pair.length;i+=2){
    const h=pair[i],lift=gain*(.65*h+Math.sqrt((h-offset)**2+knee))
    pair[i]=h+lift
    sum+=lift
  }
  const mean=2*sum/pair.length
  for(let i=0;i<pair.length;i+=2)pair[i]-=mean
}

function writeTile(pair,n,length,data,start){
  const edge=n-1,stride=2*n,d=n/(12*length)
  for(let z=0;z<n;z++){
    const row=z*stride,back=((z-1)&edge)*stride,next=((z+1)&edge)*stride
    const back2=((z-2)&edge)*stride,next2=((z+2)&edge)*stride
    for(let x=0;x<n;x++){
      const h=row+2*x
      data[start++]=pair[h]
      const dx=pair[row+2*((x+1)&edge)]-pair[row+2*((x-1)&edge)]
      const dz=pair[next+2*x]-pair[back+2*x]
      data[start++]=(8*dx-pair[row+2*((x+2)&edge)]+pair[row+2*((x-2)&edge)])*d
      data[start++]=(8*dz-pair[next2+2*x]+pair[back2+2*x])*d
      data[start++]=pair[h+1]
    }
  }
}

function bilinear(data,a,b,c,d,u,v){
  return (data[a]*(1-u)+data[b]*u)*(1-v)+(data[c]*(1-u)+data[d]*u)*v
}

// Estimate compression one, two and three steps back on the path of a
// drifting bubble. For each mode the old signal is k*cos(phase + shift).
// Height and squeeze carry cos(phase), slopes carry -sin(phase). Orthogonal
// Fourier modes reduce the least-squares fit to two real 2x2 systems shared
// by the three ages. The live chop multiplier is applied outside the fit.
function foamFit(fft,c,n,length,settings,storm,out,offset){
  const spacing=tau/length,step=settings.foamLife/3
  const wind=settings.wind*Math.PI/180,flow=wind+(settings.currentTurn||0)*Math.PI/180
  const drift=.13+.23*storm
  const vx=settings.current*Math.sin(flow)+drift*Math.sin(wind)
  const vz=settings.current*Math.cos(flow)+drift*Math.cos(wind)
  // Match writeTile's derivative stencil, including its high-frequency rolloff.
  const slope=new Float64Array(n)
  for(let i=0;i<n;i++){
    const a=tau*fft.frequency(i)/n
    slope[i]=(8*Math.sin(a)-Math.sin(2*a))*n/(6*length)
  }
  let hh=0,hk=0,kk=0,xx=0,xz=0,zz=0
  for(let j=0;j<c.length;j+=6){
    const p=c[j]/2,ix=p%n,iz=Math.floor(p/n),dx=slope[ix],dz=slope[iz]
    const k=c[j+3],energy=c[j+2]**2,w=energy*k
    // omega already includes the Doppler shift of the ambient current.
    const angle=(c[j+4]-spacing*(vx*fft.frequency(ix)+vz*fft.frequency(iz)))*step
    hh+=energy;hk+=w;kk+=w*k
    xx+=energy*dx*dx;xz+=energy*dx*dz;zz+=energy*dz*dz
    let cos=Math.cos(angle),sin=Math.sin(angle),lastCos=1,lastSin=0
    const twice=2*cos
    for(let i=offset;i<offset+12;i+=4){
      out[i]+=w*cos
      out[i+1]+=w*dx*sin
      out[i+2]+=w*dz*sin
      out[i+3]+=w*k*cos
      const nextCos=twice*cos-lastCos,nextSin=twice*sin-lastSin
      lastCos=cos;lastSin=sin;cos=nextCos;sin=nextSin
    }
  }
  if(!hh)return
  // Small relative ridge for narrow beams or an isolated spectral line.
  hh*=1.00001;kk*=1.00001
  const ridge=.00001*(xx+zz)
  xx+=ridge;zz+=ridge
  const even=hh*kk-hk*hk,odd=xx*zz-xz*xz
  for(let i=offset;i<offset+12;i+=4){
    const h=out[i],x=out[i+1],z=out[i+2],s=out[i+3]
    out[i]=(h*kk-s*hk)/even
    out[i+1]=(x*zz-z*xz)/odd
    out[i+2]=(z*xx-x*xz)/odd
    out[i+3]=(s*hh-h*hk)/even
  }
}

// Two vertically stacked RGBA tiles. Texel (i,j) represents the point
// (i,j) * length/N, and stores metres, two slopes and dimensionless squeeze.
export function fourier(settings,fit){
  return new WindField(settings,fit)
}
class WindField {
  #fft
  #bands
  #orbits
  #modes
  #foam
  #stamp
  #open
  ridge=new Float32Array(4)
  #windX=0
  #windZ=0
  constructor(settings,fit){
    const tank=settings.area==='tank'
    this.#open=settings.scene==='ocean'&&!tank&&!fit?.tile
    // Shorter fetch in small basins. Limit the dominant wavelength to
    // approximately half the long tank edge at the default wave scale.
    let fetch=1
    if(tank)fetch=Math.min(.68,Math.max(.19,Math.max(settings.width,settings.length)/27))
    else if(settings.scene&&settings.scene!=='ocean')fetch=.64
    // High and Ultra share the same wind field to keep trajectories stable
    // when adding spatial supersampling for a closer look at the crests.
    const size=this.size=settings.quality==='high'||settings.quality==='ultra'?128:settings.quality==='low'?32:64
    this.lengths=[76*settings.scale*fetch,17*settings.scale*fetch]
    if(fit)this.lengths=this.lengths.map(fit.lengthFor)
    if(settings.scene==='ocean'&&!tank&&settings.orbitalChop>0)this.#orbits=[]
    this.data=new Float32Array((this.#orbits?16:8)*size*size)
    this.#fft=plan(size)
    this.#bands=this.lengths.map((length,i)=>windBand(settings,i,size,length,this.#fft))
    // Only the offline map baker supplies a fit. The live renderer keeps its
    // unmodified dispersion, and never shares a plan with a fitted export.
    if(fit)this.#bands.forEach(({coefficients},i)=>fit.prepare(coefficients,this.lengths[i],i,size))
    this.version=0
    this.amplitude=[0,0]
    this.retune(settings)
  }
  // A displacement hull filters out most short wavelengths. Limit its
  // pressure integral to the strongest modes in each band, independent of
  // heading, speed and clock. Keep live envelope changes outside the cache.
  hullModes(){
    return this.#modes??=this.#bands.map(({coefficients:c},band)=>{
      const order=[]
      for(let j=0;j<c.length;j+=6)if(c[j+2])order.push(j)
      order.sort((a,b)=>c[b+2]-c[a+2])
      const count=Math.min(order.length,band?40:160),spacing=tau/this.lengths[band]
      const waves=new Float64Array(count*4),phase=new Float64Array(count*2)
      for(let i=0;i<count;i++){
        const j=order[i],p=c[j]/2,k=c[j+3]
        const x=this.#fft.frequency(p%this.size),z=this.#fft.frequency(Math.floor(p/this.size))
        // The real FFT pair produces 2 A cos(k.x + phase - omega t).
        // Convert to the same sine convention as the long-wave solver.
        waves.set([x*spacing/k,z*spacing/k,k,2*c[j+2]],4*i)
        phase.set([c[j+4],c[j+5]+Math.PI/2],2*i)
      }
      return {waves,phase}
    })
  }
  // Interpolate between cached wind-drift speeds as weather changes.
  // Each FFT plan owns at most nine fits for the current foam lifetime.
  // Publish fresh snapshots when controls change so prior frames stay valid.
  foamHistory(settings){
    const {foamLife,storm,chop}=settings
    if(this.#foam?.life!==foamLife)this.#foam={life:foamLife,rows:[]}
    const cache=this.#foam
    if(cache.storm===storm&&cache.chop===chop)return cache.weights
    const weights=new Float32Array(24)
    if(foamLife>0&&chop>0){
      const at=index=>{
        if(!cache.rows[index]){
          const row=new Float64Array(24)
          this.#bands.forEach(({coefficients},i)=>
            foamFit(this.#fft,coefficients,this.size,this.lengths[i],settings,index/8,row,i*12))
          cache.rows[index]=row
        }
        return cache.rows[index]
      }
      const u=storm*8,lo=Math.floor(u),a=at(lo),b=at(Math.ceil(u))
      for(let i=0;i<24;i++){
        // Compression is already scaled by chop in the FFT texture.
        weights[i]=(a[i]+(b[i]-a[i])*(u-lo))*(i%4===3?1:chop)
      }
    }
    cache.storm=storm;cache.chop=chop;cache.weights=weights
    return weights
  }
  // Reuse the transform plan and seed during a continuous weather change.
  retune(live){
    this.variation=this.#open?(live.fftVariation??0):0
    const gain=live.height*(live.fftEnergy??1)
    const swell=.45*gain*(.7+.3*live.swellBalance)
    const chopSea=.082*gain*live.shortWaves*(1+.12*live.storm)
    const focus=live.scene==='ocean'&&live.area!=='tank'?.91*(live.crestFocus??0)*live.chop:0
    // Long swell can still converge in calm air. Keep a controllable
    // fraction of the fold without adding wind energy or moving its phase.
    const turn=live.storm+(1-live.storm)*(live.calmCrests??0)
    // A lower wind speed already reduces amplitude and chop. Preserve a
    // narrow ridge on the remaining swell without increasing its period.
    const shape=1.99+.61*(1-live.storm)*(live.calmCrests??0)
    const strength=this.#orbits?shape*focus*focus*turn*live.orbitalChop:0
    if(this.ridgeGain!==strength||this.focus!==focus||swell!==this.amplitude[0]||chopSea!==this.amplitude[1]||this.chop!==live.chop||this.amount!==live.orbitalChop){
      this.ridgeGain=strength
      this.focus=focus
      this.amplitude[0]=swell
      this.amplitude[1]=chopSea
      this.chop=live.chop
      this.rmsSlope=Math.hypot(swell*this.#bands[0].gradient,chopSea*this.#bands[1].gradient)
      this.amount=live.orbitalChop
      this.orbit=this.#orbits?this.amount*Math.min(1,.09/Math.max(1e-6,this.rmsSlope*live.chop)):0
      if(strength>0&&this.orbit){
        const theta=(live.wind+live.swellTurn)*Math.PI/180
        this.#windX=Math.sin(live.wind*Math.PI/180)
        this.#windZ=Math.cos(live.wind*Math.PI/180)
        this.ridge.set([Math.sin(theta)/this.orbit,Math.cos(theta)/this.orbit,strength,Math.max(.002,.027*swell)])
      }else this.ridge.fill(0)
      this.#stamp=undefined
    }
    return this
  }
  update(seconds){
    const {size,data,amplitude,lengths}=this
    if(seconds===this.#stamp)return data
    const count=4*size*size
    for(let i=0;i<2;i++){
      if(!amplitude[i]){
        data.fill(0,i*count,(i+1)*count)
        if(this.#orbits)data.fill(0,(i+2)*count,(i+3)*count)
      }
      else{
        const c=this.#bands[i].coefficients
        const horizontal=this.#orbits&&(this.#orbits[i]??=orbitPlan(this.#fft,c,size))
        synthesize(this.#fft,c,seconds,amplitude[i],this.chop,horizontal)
        if(!i&&this.focus)focusCrests(this.#fft.pair,amplitude[i],this.focus*(1-.36*this.ridgeGain))
        writeTile(this.#fft.pair,size,lengths[i],data,i*count)
        if(horizontal)writeOrbit(this.#fft,horizontal,size,lengths[i],data,(i+2)*count)
      }
    }
    this.#stamp=seconds
    this.version++
    return data
  }
  // Smooth, world-anchored phase shifts over several wavelengths. Both
  // cascades follow the same coordinates. The Jacobian maps spectral
  // gradients back to metres and also supplies the local hull wave vectors.
  // Keep in sync with spectralPoint in optics.js.
  domain(x,z){
    const length=this.lengths[0],f=this.variation
    const u=x/length,v=z/length
    const a=1.82*u+1.23*v+.5,b=-3.07*u+2.71*v+1.34
    const c=-1.95*u+1.73*v+2.2,d=2.79*u+3.71*v-2.1
    const A=f*.052*Math.cos(a),B=f*.035*Math.cos(b)
    const C=f*.057*Math.cos(c),D=f*.031*Math.cos(d)
    return {
      x:x+length*f*(.052*Math.sin(a)+.035*Math.sin(b)),
      z:z+length*f*(.057*Math.sin(c)+.031*Math.sin(d)),
      xx:1+1.82*A-3.07*B,xz:1.23*A+2.71*B,
      zx:-1.95*C+2.79*D,zz:1+1.73*C+3.71*D
    }
  }
  sample(x,z){
    const {size,data,lengths}=this,mask=size-1,count=4*size*size
    const m=this.variation?this.domain(x,z):null
    if(m){x=m.x;z=m.z}
    let height=0,dx=0,dz=0,compression=0,ox=0,oz=0,axis=0,shear=0
    let longH=0,longX=0,longZ=0,longQ=0,longQx=0,longQz=0
    for(let i=0;i<2;i++){
      const u=x*size/lengths[i],v=z*size/lengths[i]
      const ix=Math.floor(u),iz=Math.floor(v),r=u-ix,s=v-iz
      const row=count*i+(iz&mask)*size*4,next=count*i+((iz+1)&mask)*size*4
      const left=(ix&mask)*4,right=((ix+1)&mask)*4
      const a=row+left,b=row+right,c=next+left,d=next+right
      height+=bilinear(data,a,b,c,d,r,s)
      dx+=bilinear(data,a+1,b+1,c+1,d+1,r,s)
      dz+=bilinear(data,a+2,b+2,c+2,d+2,r,s)
      const localCompression=bilinear(data,a+3,b+3,c+3,d+3,r,s)
      compression+=localCompression
      let windQ=0,windQx=0,windQz=0
      if(this.orbit){
        const start=a+2*count,j=b+2*count,k=c+2*count,l=d+2*count
        const u=bilinear(data,start,j,k,l,r,s),v=bilinear(data,start+1,j+1,k+1,l+1,r,s)
        const diff=bilinear(data,start+2,j+2,k+2,l+2,r,s),skew=bilinear(data,start+3,j+3,k+3,l+3,r,s)
        ox+=u;oz+=v;axis+=diff;shear+=skew
        if(i&&this.ridge[2]>0){
          // Project the chop onto the local wind, even in a cross sea.
          const wx=this.#windX,wz=this.#windZ
          const convergence=.5*localCompression
          windQ=wx*u+wz*v+.14*(height-longH)
          windQx=wx*(diff-convergence)+wz*skew+.14*(dx-longX)
          windQz=wz*(-diff-convergence)+wx*skew+.14*(dz-longZ)
        }
      }
      if(this.ridge[2]>0){
        const [wx,wz,gain,radius]=this.ridge,f=this.orbit
        // The fast wind waves should cut their own edges even when
        // riding the shoulder of a large swell. Keep a little crossing
        // motion in the long boundary so the lip can tear and reconnect.
        const q=f*(wx*ox+wz*oz)+.14*height
        const qx=f*(wx*(axis-.5*compression)+wz*shear)+.14*dx
        const qz=f*(wz*(-axis-.5*compression)+wx*shear)+.14*dz
        if(!i){
          longH=height;longX=dx;longZ=dz;longQ=q;longQx=qx;longQz=qz
          continue
        }
        const h=height,hx=dx,hz=dz
        for(let band=0;band<2;band++){
          const main=band===0
          const a=main?.42:.58,b=main?.58:-.58
          const level=a*h+b*longH
          if(level<=0)continue
          const u=main?a*q+b*longQ:a*windQ,e=radius*(main?1:.19)
          const d=Math.sqrt(u*u+e*e),cap=Math.sqrt(level*level+e*e),r=Math.sqrt(level*level+d*d)
          const strength=gain*(main?1:1.52)
          const dh=strength*level*(1/r-.59/cap),du=strength*u*(1/r-1/d)
          height+=strength*(r-d-.59*(cap-e))
          dx+=dh*(a*hx+b*longX)+du*(main?a*qx+b*longQx:a*windQx)
          dz+=dh*(a*hz+b*longZ)+du*(main?a*qz+b*longQz:a*windQz)
        }
      }
    }
    if(m){
      const a=dx,b=dz
      dx=a*m.xx+b*m.zx
      dz=a*m.xz+b*m.zz
    }
    if(this.orbit){
      const f=this.orbit
      if(m){
        const a=f*(axis-.5*compression),b=f*shear,c=f*(-axis-.5*compression)
        return {height,dx,dz,compression:compression*(1-f),ox:f*ox,oz:f*oz,
          xx:a*m.xx+b*m.zx,xz:a*m.xz+b*m.zz,zx:b*m.xx+c*m.zx,zz:b*m.xz+c*m.zz}
      }
      return {height,dx,dz,compression:compression*(1-f),ox:f*ox,oz:f*oz,
        xx:f*(axis-.5*compression),zz:f*(-axis-.5*compression),xz:f*shear}
    }
    return {height,dx,dz,compression}
  }
}

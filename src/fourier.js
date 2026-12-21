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
  function axis(stride,jump){
    for(let half=1;half<n;half*=2){
      const far=half*stride,step=n/half
      for(let row=0;row<n;row++){
        const limit=row*jump+stride*n
        for(let start=row*jump;start<limit;start+=far*2){
          for(let a=start,k=0;a<start+far;a+=stride,k+=step){
            const b=a+far
            const u=pair[b]*turn[k]-pair[b+1]*turn[k+1]
            const v=pair[b]*turn[k+1]+pair[b+1]*turn[k]
            pair[b]=pair[a]-u
            pair[b+1]=pair[a+1]-v
            pair[a]+=u
            pair[a+1]+=v
          }
        }
      }
    }
  }
  return {
    pair,
    index:(x,z)=>2*(n*reverse[z&(n-1)]+reverse[x&(n-1)]),
    inverse(){axis(2,2*n);axis(2*n,2)}
  }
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
  const entries=[]
  let energy=0,gradient=0
  for(let z=1-n/2;z<n/2;z++)for(let x=1-n/2;x<n/2;x++){
    const along=x*wx+z*wz,radius=Math.hypot(x,z)
    if(along<=0||radius>=limit)continue
    const ratio=radius/peak,k=radius*tau/length
    // A gravity-wave tail per unit area of wave-number space, enhanced
    // around the wind peak. Shorter waves have a wider directional fan.
    const spreadPower=(band?1.55:2.6)/(spread*spread*Math.max(.6,ratio))
    const direction=(along/radius)**spreadPower
    if(direction<.0001)continue
    const width=ratio<1?.077:.096
    const lobe=Math.exp(-.5*((Math.sqrt(ratio)-1)/width)**2)
    const taper=Math.min(1,5*(1-radius/limit))
    const power=direction*Math.exp(-1.25/(ratio*ratio))*(s.peakShape??2.8)**lobe/ratio**4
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

function synthesize(fft,coefficients,t,height,chop){
  const {pair}=fft
  pair.fill(0)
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
  }
  fft.inverse()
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

// Two vertically stacked RGBA tiles. Texel (i,j) represents the point
// (i,j) * length/N, and stores metres, two slopes and dimensionless squeeze.
export function fourier(settings,fit){
  return new WindField(settings,fit)
}
class WindField {
  #fft
  #bands
  #stamp
  constructor(settings,fit){
    const tank=settings.area==='tank'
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
    this.data=new Float32Array(8*size*size)
    this.#fft=plan(size)
    this.#bands=this.lengths.map((length,i)=>windBand(settings,i,size,length,this.#fft))
    // Only the offline map baker supplies a fit. The live renderer keeps its
    // unmodified dispersion, and never shares a plan with a fitted export.
    if(fit)this.#bands.forEach(({coefficients},i)=>fit.prepare(coefficients,this.lengths[i],i,size))
    this.version=0
    this.amplitude=[0,0]
    this.retune(settings)
  }
  // Reuse the transform plan and seed during a continuous weather change.
  retune(live){
    const gain=live.height*(live.fftEnergy??1)
    const swell=.45*gain*(.7+.3*live.swellBalance)
    const chopSea=.082*gain*live.shortWaves*(1+.12*live.storm)
    if(swell!==this.amplitude[0]||chopSea!==this.amplitude[1]||this.chop!==live.chop){
      this.amplitude[0]=swell
      this.amplitude[1]=chopSea
      this.chop=live.chop
      this.rmsSlope=Math.hypot(swell*this.#bands[0].gradient,chopSea*this.#bands[1].gradient)
      this.#stamp=undefined
    }
    return this
  }
  update(seconds){
    const {size,data,amplitude,lengths}=this
    if(seconds===this.#stamp)return data
    const count=4*size*size
    for(let i=0;i<2;i++){
      if(!amplitude[i])data.fill(0,i*count,(i+1)*count)
      else{
        synthesize(this.#fft,this.#bands[i].coefficients,seconds,amplitude[i],this.chop)
        writeTile(this.#fft.pair,size,lengths[i],data,i*count)
      }
    }
    this.#stamp=seconds
    this.version++
    return data
  }
  sample(x,z){
    const {size,data,lengths}=this,mask=size-1,count=4*size*size
    let height=0,dx=0,dz=0,compression=0
    for(let i=0;i<2;i++){
      const u=x*size/lengths[i],v=z*size/lengths[i]
      const ix=Math.floor(u),iz=Math.floor(v),r=u-ix,s=v-iz
      const row=count*i+(iz&mask)*size*4,next=count*i+((iz+1)&mask)*size*4
      const left=(ix&mask)*4,right=((ix+1)&mask)*4
      const a=row+left,b=row+right,c=next+left,d=next+right
      height+=bilinear(data,a,b,c,d,r,s)
      dx+=bilinear(data,a+1,b+1,c+1,d+1,r,s)
      dz+=bilinear(data,a+2,b+2,c+2,d+2,r,s)
      compression+=bilinear(data,a+3,b+3,c+3,d+3,r,s)
    }
    return {height,dx,dz,compression}
  }
}

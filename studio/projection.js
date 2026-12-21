// Work on the mean water plane. Wave crests, an existing dry hole and a
// moving reflection must never change which seabed sample the brush edits.
export function planeCoordinates(camera,u,v){
  const {eye,forward,rightAxis,upAxis,lens}=camera
  const a=(2*u-1)*lens[0],b=(1-2*v)*lens[1]
  const down=forward[1]+a*rightAxis[1]+b*upAxis[1]
  if(down>-.01||eye[1]<=0)return null
  const distance=-eye[1]/down
  return [eye[0]+distance*(forward[0]+a*rightAxis[0]+b*upAxis[0]),
    eye[2]+distance*(forward[2]+a*rightAxis[2]+b*upAxis[2])]
}

export function mapProjection(camera,width,height){
  const {eye,forward,rightAxis,upAxis,lens}=camera
  function column(x,y,z){
    const dot=v=>v[0]*x+v[1]*y+v[2]*z
    const d=dot(forward)
    return [width*.5*(d+dot(rightAxis)/lens[0]),height*.5*(d-dot(upAxis)/lens[1]),0,d]
  }
  function point(x,z){
    const [u,v,,w]=column(x-eye[0],-eye[1],z-eye[2])
    if(w<=.02)return null
    return [u/w,v/w]
  }
  // Homogeneous coordinates for a CSS plane. Let the compositor warp the
  // live depth raster without resampling every grid cell on each mouse move.
  function matrix([x,z,right,far],size){
    return [...column((right-x)/size,0,0),...column(0,0,(z-far)/size),0,0,1,0,
      ...column(x-eye[0],-eye[1],far-eye[2])]
  }
  return {point,matrix}
}

// Fit the four map corners into the unobscured part of the screen. In an
// oblique view the near edge is wider. A simple aspect ratio crop clips it.
export function fitDepthMap(basis,bounds,rect){
  const [x,z,right,far]=bounds
  const [left,top,end,bottom]=rect
  const unit={...basis,eye:[0,1,0]}
  const [cx,cz]=planeCoordinates(unit,(left+end)/2,(top+bottom)/2)
  const at=y=>[(x+right)/2-cx*y,y,(z+far)/2-cz*y]
  const fits=y=>{
    const {point}=mapProjection({...unit,eye:at(y)},1,1)
    for(const a of [x,right])for(const b of [z,far]){
      const p=point(a,b)
      if(!p||p[0]<left||p[1]<top||p[0]>end||p[1]>bottom)return false
    }
    return true
  }
  let lo=1,hi=320
  for(let i=0;i<17;i++){
    const y=(lo+hi)/2
    if(fits(y))hi=y
    else lo=y
  }
  return at(hi)
}

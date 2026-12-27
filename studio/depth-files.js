import {normalizePaint,paintGrid,depthAt} from '../src/bathymetry.js'

export function resizeDepth(map,size){
  if(!Number.isInteger(size)||size<2||size>256)throw RangeError('Choose up to 256 samples per axis')
  const [x,z,right,far]=map.bounds
  const w=right-x,h=far-z
  const width=Math.max(2,Math.round((size-1)*w/Math.max(w,h))+1)
  const height=Math.max(2,Math.round((size-1)*h/Math.max(w,h))+1)
  const data=new Float32Array(width*height)
  const base={depth:0}
  for(let j=0;j<height;j++)for(let i=0;i<width;i++)
    data[i+j*width]=depthAt(base,map,x+w*i/(width-1),z+h*j/(height-1))
  return {bounds:[...map.bounds],width,height,data}
}

// In map files +Z points up. The water grid runs from near to far instead.
export function depthImage(grid,meters,invert=false){
  const {width,height,data}=grid
  const bytes=new Uint8ClampedArray(width*height*4)
  for(let i=0;i<data.length;i++){
    const j=4*((height-1-Math.floor(i/width))*width+i%width)
    const code=data[i]===0?0:Math.min(255,Math.max(1,Math.round(data[i]*255/meters)))
    bytes[j]=bytes[j+1]=bytes[j+2]=invert?255-code:code
    bytes[j+3]=255
  }
  return bytes
}
export function imageDepth({width,height,data},bounds,meters,invert=false){
  const depths=new Float32Array(width*height)
  for(let i=0;i<depths.length;i++){
    const j=4*((height-1-Math.floor(i/width))*width+i%width)
    const value=(54*data[j]+183*data[j+1]+19*data[j+2])/256
    depths[i]=meters*data[j+3]*(invert?255-value:value)/(255*255)
  }
  return {bounds:[...bounds],width,height,data:depths}
}

// Check the encoded dimensions before asking the browser to allocate a
// decoded image. A compressed byte limit alone cannot bound that allocation.
export function checkDepthImage(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const n=bytes.length
  const size=(w,h)=>{
    if(!w||!h||w>16384||h>16384||w*h>33554432)
      throw RangeError('Choose a depth image up to 32 megapixels and 16384 pixels per side.')
    return {width:w,height:h}
  }
  if(n>=33&&v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a&&
    v.getUint32(8)===13&&v.getUint32(12)===0x49484452)return size(v.getUint32(16),v.getUint32(20))
  if(n>=25&&v.getUint32(0)===0x52494646&&v.getUint32(8)===0x57454250){
    const tag=v.getUint32(12)
    if(n>=30&&tag===0x56503858)return size(1+(v.getUint32(24,true)&0xffffff),1+(v.getUint32(26,true)>>>8))
    if(tag===0x5650384c&&bytes[20]===47){
      const packed=v.getUint32(21,true)
      return size(1+(packed&16383),1+((packed>>>14)&16383))
    }
    if(n>=30&&tag===0x56503820&&bytes[23]===157&&bytes[24]===1&&bytes[25]===42)
      return size(v.getUint16(26,true)&16383,v.getUint16(28,true)&16383)
  }
  if(n>4&&v.getUint16(0)===0xffd8){
    let i=2
    while(i+4<n&&bytes[i]===255){
      while(bytes[i]===255)i++
      if(i+3>n)break
      const marker=bytes[i++],length=v.getUint16(i)
      if(length<2||i+length>n||marker===0xda||marker===0xd9)break
      if(length>=8&&[0xc0,0xc1,0xc2].includes(marker))
        return size(v.getUint16(i+5),v.getUint16(i+3))
      i+=length
    }
  }
  throw TypeError('Choose a valid PNG, WebP or JPEG depth image.')
}

export function depthFiles(root,{current,commit,add,button}){
  const group=add('details',root)
  const title=add('summary',group,'Map files & resolution')
  const res=add('div',group,'','brush-row')
  const scale=add('select',res)
  scale.setAttribute('aria-label','Longest map side')
  for(const n of [48,96,128,192,256])add('option',scale,n+' samples').value=n
  scale.value='128'
  button(res,'Resample',()=>commit(resizeDepth(current(),Number(scale.value))))
  const row=add('div',group,'','brush-row')
  const file=add('input',group)
  file.type='file'
  file.accept='.json,.png,.webp,.jpg,.jpeg'
  file.hidden=true
  button(row,'Import map',()=>file.click())
  const download=(blob,filename)=>{
    const url=URL.createObjectURL(blob)
    const link=document.createElement('a')
    link.href=url
    link.download=filename
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),5000)
  }
  button(row,'Save JSON',()=>{
    download(new Blob([JSON.stringify(normalizePaint(current()))],{type:'application/json'}),'undavell-depth.json')
  })
  const png=button(row,'Save PNG',()=>{
    const d=maximum()
    if(!d)return
    const grid=current(),canvas=document.createElement('canvas')
    canvas.width=grid.width
    canvas.height=grid.height
    const bytes=depthImage(grid,d,invert.checked)
    const label='undavell-depth-'+d+'m'+(invert.checked?'-inverted':'')+'.png'
    canvas.getContext('2d').putImageData(new ImageData(bytes,grid.width,grid.height),0,0)
    canvas.toBlob(blob=>{
      if(blob)download(blob,label)
      status.textContent=blob?'Saved 8-bit depth. Values beyond '+d+' m are clipped.':'Could not create a PNG.'
    })
  })
  png.title='8-bit grayscale. Use JSON for exact metres and coordinates.'
  const units=add('div',group,'','brush-row brush-units')
  const cap=add('input',add('label',units,'Maximum (m)'))
  Object.assign(cap,{type:'number',min:.01,max:100000,step:'any',value:24})
  cap.setAttribute('aria-label','Image maximum depth in metres')
  const invert=add('input',add('label',units,'Invert'))
  invert.type='checkbox'
  add('small',group,'JSON keeps metres and bounds. Images use these bounds and +Z up. Black is dry and white is deepest. Invert for height maps.')
  const status=add('small',group)
  status.setAttribute('role','status')
  function maximum(){
    const d=cap.valueAsNumber
    if(Number.isFinite(d)&&d>0&&d<=100000)return d
    status.textContent='Enter an image depth between 0.01 and 100000 m.'
  }
  file.onchange=async()=>{
    const selected=file.files[0]
    file.value=''
    if(!selected)return
    const reference=current()
    try{
      if(selected.size>8*1024*1024)throw Error('Choose a file below 8 MB.')
      let map
      if(/\.json$/i.test(selected.name)){
        const data=JSON.parse(await selected.text())
        const paint=normalizePaint(data?.settings?.depthPaint??data?.depthPaint??data)
        if(!paint)throw Error('No depth map found in this file.')
        map=paintGrid(paint)
      }else{
        if(!/\.(png|webp|jpe?g)$/i.test(selected.name))throw Error('Use a JSON, PNG, JPEG or WebP file.')
        const d=maximum()
        if(!d)return
        const bytes=new Uint8Array(await selected.arrayBuffer())
        checkDepthImage(bytes)
        const bitmap=await createImageBitmap(selected)
        try{
          const canvas=document.createElement('canvas')
          const factor=Math.min(1,256/Math.max(bitmap.width,bitmap.height))
          const w=canvas.width=Math.max(2,Math.round(bitmap.width*factor))
          const h=canvas.height=Math.max(2,Math.round(bitmap.height*factor))
          const ctx=canvas.getContext('2d')
          ctx.drawImage(bitmap,0,0,w,h)
          map=imageDepth(ctx.getImageData(0,0,w,h),reference.bounds,d,invert.checked)
        }finally{bitmap.close()}
      }
      if(!root.isConnected||reference!==current())throw Error('The map changed during import. Select the file again.')
      commit(map)
      status.textContent='Imported '+map.width+' × '+map.height+' samples.'
    }catch(error){status.textContent='Map unchanged. '+error.message}
  }
  return ()=>{
    const grid=current()
    title.textContent='Map files · '+grid.width+' × '+grid.height+' samples'
  }
}

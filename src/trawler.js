// Kestrel 28. X across, Y up, +Z forward, dimensions in metres.
// The naval lines, deck fittings and wheelhouse are generated once per library.
export const halfBeam=[3.98,4.12,4.19,4.19,4.19,4.19,4.19,4.18,4.09,3.91,3.59,3.12,2.5,1.64]
export function buildVessel(film=false,reverseMarks=false){
  const v=[],f=[],paint=new Map()
  const ink='13252e',navy=film?'17405a':'12405a',iron='374954',rim='a6b3ac',oak='926344',deck='677678'
  const ivory='eee9d8',cream='c6c8b9',red=film?'9c4024':'bb4224',gold='efa642',flame='fc5a22',rubber='151f24'
  const glass='G233c4b',glow=film?'Lffb463':'Lffe3a0',white=film?'Lffe3be':'Ldef1ff',cyan='L37bcb5'
  function point(p,c){
    if(!paint.has(c)){
      const i=parseInt(c.slice(-6),16)
      paint.set(c,[(i>>16)/255+(c[0]==='L'?2:0),(i>>8&255)/255+(c[0]==='G'?2:0),(i&255)/255])
    }
    const n=v.length/6
    v.push(...p,...paint.get(c))
    return n
  }
  function quad(a,b,c,d,color){
    const i=point(a,color)
    point(b,color);point(c,color);point(d,color)
    f.push(i,i+1,i+2,i,i+2,i+3)
  }
  const plus=(a,b,s=1)=>a.map((x,i)=>x+s*b[i])
  const sub=(a,b)=>plus(a,b,-1)
  const unit=a=>a.map(x=>x/(Math.hypot(...a)||1))
  const cross=([x,y,z],[i,j,k])=>[y*k-z*j,z*i-x*k,x*j-y*i]
  function box(x,y,z,w,h,d,color){
    const i=v.length/6
    for(let n=0;n<8;n++)point([x+(n&1?.5:-.5)*w,y+(n&2?.5:-.5)*h,z+(n&4?.5:-.5)*d],color)
    for(const [a,b,c,d] of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[2,6,7,3],[0,1,5,4]])
      f.push(i+a,i+b,i+c,i+a,i+c,i+d)
  }
  // Tapered spars and pipes share their two vertex rings.
  function rod(a,b,r,col,n=7,tip=r,closed=true){
    const axis=unit(sub(b,a)),u=unit(cross(axis,Math.abs(axis[1])<.9?[0,1,0]:[1,0,0])),w=cross(axis,u)
    const base=v.length/6
    for(let j=0;j<n;j++){
      const t=2*Math.PI*j/n,m=plus(u.map(x=>x*Math.cos(t)),w,Math.sin(t))
      point(plus(a,m,r),col);point(plus(b,m,tip),col)
    }
    for(let j=0;j<n;j++){
      const k=base+2*j,l=base+2*((j+1)%n)
      f.push(k,l,l+1,k,l+1,k+1)
      if(closed&&j>0&&j<n-1)f.push(base,l,k,base+1,k+1,l+1)
    }
  }
  const post=(x,y,z,h,r,c,n=7,tip=r)=>rod([x,y,z],[x,y+h,z],r,c,n,tip)
  const rail=(a,b,c=rim,r=.032)=>rod(a,b,r,c,5)
  const ring=(x,y,z,r,t,c,axis=0,n=20)=>{
    let p
    for(let j=0;j<=n;j++){
      const a=j*Math.PI*2/n,b=r*Math.cos(a),d=r*Math.sin(a)
      const q=axis===0?[x+b,y+d,z]:axis===1?[x,y+d,z+b]:[x+b,y,z+d]
      if(p)rod(p,q,t,typeof c==='string'?c:c(j),5)
      p=q
    }
  }
  const sides=[-1,1]
  const lines=[[-14.25,3.59],...halfBeam.map((w,i)=>[i*2-13,w]),[13.7,.97],[14.25,.04]]
  function section(z,w,s){
    const bow=Math.max(z,0)/14.25,stern=Math.max(0,-z-9)/5.25
    const rise=.64*bow**2+.16*stern**2+(film?.3*stern:0)
    const flare=Math.min(1,w)*(.11+.51*bow*bow)
    const breadth=w+flare+(film?.11*stern**2:0)
    // The stem rakes forward above the waterline. Keep the underwater
    // section locations fixed for both spray and displacement.
    const p=(x,y)=>[s*x,y,z+(Math.max(0,y-1.05)*.255)*bow**4]
    return [p(0,-1.64+.68*stern+.86*bow),p(w*.62,-1.36+.56*stern),p(.91*w,-.5),
      p(w,1.05),p(w+.14*flare,1.38),p(w+.21*flare,1.49),p(breadth,3.17+rise),p(breadth+.08,3.24+rise),
      p(breadth+.08,3.4+rise),p(breadth,3.43+rise),p(breadth,3.93+rise),p(breadth-.16,3.93+rise),
      p(breadth-.16,3.46+rise),p(0,3.46+rise)]
  }
  const colors=film?['321e1c','452320','67342a','66362b','86553a',navy,iron,rubber,'927d65',navy,'839192',cream,deck]:
    ['5e2923','75362b','913b2b','8e3929','d9bb78',navy,iron,rubber,iron,navy,ivory,cream,deck]
  function join(a,b){for(let j=0;j<colors.length;j++)quad(a[j],b[j],b[j+1],a[j+1],colors[j])}
  for(const s of sides){
    let prev
    for(const [z,w] of lines){
      const cur=section(z,w,s)
      if(prev){
        join(prev,cur)
        if(z>7||z<=-5){
          const last=prev[11],base=cur[11]
          for(const h of [.31,.65])rail(plus(last,[0,h,0]),plus(base,[0,h,0]))
          if(z===9||z===-5)rail(last,plus(last,[0,.65,0]))
          rail(base,plus(base,[0,.65,0]))
        }
      }
      prev=cur
    }
  }
  for(const i of [0,lines.length-1]){
    const [z,w]=lines[i]
    const a=section(z,w,-1),b=section(z,w,1)
    if(!film)join(a,b)
    else{
      // Stop at the outside lip. Continuing down the inside wall
      // would draw a second, coplanar transom over the paint.
      const k=point(a[0],colors[0])
      point(b[1],colors[0]);point(a[1],colors[0])
      f.push(k,k+1,k+2)
      for(let j=1;j<10;j++)quad(a[j],b[j],b[j+1],a[j+1],colors[j])
    }
  }
  // Transom roller, side fenders, bollards and the anchor windlass.
  if(!film)rod([-2.68,3.9,-14.26],[2.68,3.9,-14.26],.21,iron,14)
  for(const s of sides){
    if(!film)for(const z of [-11,-5,1,5]){
      const x=s*(z===5?4.21:4.36)
      rod([x,1.95,z],[x,3.32,z],.205,rubber,9)
      rail([x,3.25,z],[x-s*.11,4.14,z],cream,.028)
    }
    for(const [x,z] of [[3.44,-11.1],[3.6,-4],[2.09,11.8]]){
      post(x*s,3.46+(z>0?.48:0),z,.73,.129,iron,10)
      post(x*s,4.19+(z>0?.48:0),z,.08,.182,ink,10)
    }
  }
  box(0,4.02,11.7,1.26,.47,.82,navy)
  rod([-.79,4.42,11.7],[.79,4.42,11.7],.32,iron,12)
  rail([0,4.43,11.7],[0,4.54,14.22],iron,.068)
  // Wheelhouse with flared glazing, open interior and a walk-around deck.
  box(0,4.52,3.94,5.81,2.09,7.06,cream)
  box(0,5.54,4.02,7.08,.22,8.61,ivory)
  box(0,5.88,4.12,6.18,.56,6.72,ivory)
  box(0,6.29,4.12,6.27,.45,6.87,cream)
  box(0,6.52,4.12,6.36,.08,6.95,iron)
  box(0,8.42,4.12,6.98,.24,8.2,ivory)
  box(0,8.58,4.12,7.03,.13,8.25,film?cream:red)
  for(const s of sides){
    const z=s>0?7.55:.69,top=z+.33*s
    // A clear central windscreen keeps the helmsman's sightline open.
    const aftBank=film&&s<0
    const uprights=aftBank?[-3.14,-2.18,-1.25,-.18,.7,1.84,2.62,3.14]:[-3.14,-1.91,-.93,.93,1.91,3.14]
    for(const x of uprights)rail([x,6.49,z],[x,8.34,top],ivory,aftBank?.087:.06)
    quad([-3.12,6.54,z],[3.12,6.54,z],[3.12,8.32,top],[-3.12,8.32,top],glass)
    const x=s*3.14
    quad([x,6.54,.69],[x,6.54,7.55],[x,8.32,7.88],[x,8.32,.36],glass)
    for(let i=1;i<=4;i++)post(x,6.52,.69+1.38*i,1.82,.055,ivory)
    for(let i=0;i<4;i++){
      box(2.92*s,4.75,1.7+1.43*i,.09,.64,.95,iron)
      box(2.99*s,4.75,1.7+1.43*i,.035,.51,.82,glass)
    }
    for(const h of [6,6.35]){
      rail([3.46*s,h,-.17],[3.46*s,h,8.27])
      for(const z of [-.17,8.27])rail([0,h,z],[3.46*s,h,z])
    }
    for(let i=0;i<6;i++)rail([3.46*s,5.6,-.17+1.68*i],[3.46*s,6.35,-.17+1.68*i])
    if(film){
      box(s*3.22,8.68,5.82,.31,.18,.57,iron)
      post(s*3.22,8.77,5.82,.15,.105,s>0?'Lff2612':'L1eff93',10)
      post(s*3.22,8.92,5.82,.04,.117,ink)
    }else post(s*3.37,8.61,6.53,.28,.14,s>0?'Lff3018':'L1eff93')
    // Aft access and service hatches.
    box(s*1.61,4.54,.38,1.16,1.91,.11,iron)
    box(s*1.61,4.55,.31,1.03,1.76,.12,ivory)
    box(s*1.61,4.93,.24,.67,.54,.03,glass)
    box(s*1.94,4.43,.19,.17,.042,.084,ink)
  }
  // Tapered radar mast and navigation lamps.
  post(0,8.63,4.15,4.5,.16,film?iron:ivory,10,.066)
  post(0,13.03,4.15,.21,film?.105:.12,white)
  box(0,11.83,4.15,2.83,.107,.162,iron)
  for(const s of sides){
    rail([s*1.32,8.63,4.15],[0,11.8,4.15],ivory,.065)
    rail([s*1.29,11.81,4.15],[s*1.29,13.88,4.15],ink,.02)
    rail([s*1.39,11.8,4.15],[s*1.49,8.6,1.03],ink,.013)
    post(s*2.09,8.62,3.12,2.9,film?.069:.113,film?iron:red,7,.047)
    post(s*2.09,11.48,3.12,.86,.018,ink)
  }
  post(0,8.61,.28,1.66,.077,iron)
  post(0,10.21,.19,.21,film?.064:.132,white)
  post(0,8.6,8.12,.14,.116,glow)
  post(0,8.6,5.81,.38,.19,iron)
  post(0,8.97,5.81,film?.17:.55,film?.35:.58,ivory,16,film?.31:.52)
  // Aft gallows and working deck.
  if(film){
    // Welded portal over the stern roller. Keep lamp origins aligned
    // with the optical sockets and the downlight on the cable bed.
    box(0,8.44,-12.93,5.96,.44,.38,red)
    for(const h of [8.22,8.68])box(0,h,-12.93,6.08,.057,.46,'723b29')
    for(const s of sides){
      const x=s*2.8
      rod([s*3.03,3.62,-12.96],[x,8.37,-12.93],.157,red,8)
      rod([s*3.39,3.61,-8.11],[x,8.26,-12.95],.146,red,8)
      box(s*3.04,4.18,-12.97,.45,.77,.46,'713726')
      rail([x,8.37,-12.93],[s*3.71,4.39,-14.21],ink,.035)
      rail([x,8.42,-12.93],[s*1.33,9.53,.26],ink,.018)
      post(s*1.33,8.61,.26,1.06,.056,iron)
      box(s*2.32,8.05,-13.04,.62,.39,.31,iron)
      box(s*2.32,8.04,-13.212,.49,.22,.054,glow)
      box(s*2.32,8.23,-13.165,.65,.066,.33,ink)
      for(const u of [-.09,.09])box(s*2.32+u,8.04,-13.247,.014,.24,.018,'825435')
      rail([s*2.19,8.17,-12.87],[s*.97,5.93,-5.54],rubber,.033)
      box(s*2.62,4.31,-5.78,.41,1.69,1.51,'763c2c')
      box(s*3.24,4.03,-2.3,.85,1.16,2.41,red)
    }
    rod([-2.75,4.94,-5.8],[2.75,4.94,-5.8],1.14,'695640',24)
    box(0,4.12,-14.26,5.53,.46,.13,navy)
    rod([-2.86,4.33,-14.28],[2.86,4.33,-14.28],.079,iron,10)
  }else{
    for(const s of sides){
      rod([s*3.38,3.64,-11.7],[s*2.8,7.92,-12.93],.178,red,8)
      rod([s*3.4,3.55,-8.2],[s*2.8,7.72,-12.93],.138,red,7)
      box(s*2.34,7.66,-12.93,.47,.31,.31,glow)
      rail([s*2.8,7.8,-12.92],[s*1.32,9.61,.27],ink,.023)
      post(s*1.32,8.61,.27,1.1,.058,iron)
      box(s*3.26,4.11,-2.11,.81,1.29,2.62,red)
    }
    box(0,8.03,-12.93,5.97,.42,.37,red)
    box(0,8.26,-12.93,6.11,.08,.47,gold)
    rod([-2.58,4.77,-5.97],[2.58,4.77,-5.97],1.16,'4e615e',20)
    for(const s of sides)box(s*2.74,4.12,-5.97,.41,1.64,1.66,red)
  }
  // Helm, raised compass and recessed console panels.
  box(0,6.34,7.02,4.82,.56,.89,ink)
  box(0,6.65,7.04,4.86,.083,.94,oak)
  for(const s of sides){
    box(s*.77,6.817,6.98,.74,.39,.16,ink)
    box(s*.77,6.824,6.892,.67,.318,.022,'123443')
  }
  rod([0,6.57,6.26],[0,6.57,6.78],.07,rim)
  ring(0,6.57,6.31,.333,.037,rubber,0,24)
  for(let i=0;i<6;i++){
    const a=Math.PI*i/3
    rail([0,6.57,6.31],[.32*Math.sin(a),6.57+.32*Math.cos(a),6.31],rim,.017)
  }
  post(0,6.7,7.19,.19,.14,iron,14,.105)
  /* Detailed fittings */
  if(film){
    // Rounded steel gunwale over the transom plates and chafing strips.
    for(const s of sides){
      for(const x of [1.87,3.48]){
        box(s*x,2.68,-14.262,.028,1.91,.026,'373e3b')
        for(const y of [1.94,3.37])box(s*x,y,-14.29,.048,.057,.043,'886844')
      }
      for(const x of [.26,1.39,2.48,3.55]){
        box(s*x,3.95,-14.282,.13,.18,.076,iron)
        box(s*x,3.97,-14.332,.047,.057,.036,rim)
      }
      // Hinges and reflective backs of the hooded work lamps.
      for(const x of [2.04,2.61])post(s*x,7.88,-13.14,.36,.037,'9c7953',6)
      box(s*2.32,7.88,-13.13,.58,.048,.36,iron)
    }
    rod([-3.78,3.91,-14.264],[3.78,3.91,-14.264],.043,rim,7)
    box(0,2.09,-14.257,7.18,.021,.025,'3b3932')
    // Keep the roller open. The safety rail is set back from the edge.
    for(const h of [4.44,4.77])rail([-3.72,h,-11.7],[3.72,h,-11.7],rim,.024)
    for(const x of [-2.12,-.92,.31,1.52,2.75])post(x,3.63,-11.7,1.14,.034,iron,6)
    // Two slightly crowned beds of wound trawl wire.
    // Split the radius at each wrap. The inner drum closes the ends.
    const wire=['8d8169','736449','594f41','8f806d','5a5346']
    for(const s of sides){
      for(let i=0;i<21;i++){
        const x=s*(.15+i*.108),r=1.208+.038*Math.sin(i*.58)+.016*Math.cos(3.8*i+s)
        const color=wire[(i*3+(s+1))%wire.length]
        const end=[x+s*.048,4.94,-5.8]
        rod([x,4.94,-5.8],end,r,color,18,r+.036,false)
        rod(end,[x+s*.108,4.94,-5.8],r+.036,color,18,r,false)
      }
      for(const x of [.08,2.49]){
        rod([s*(x-.057),4.94,-5.8],[s*(x+.057),4.94,-5.8],1.321,'413e38',32)
        rod([s*(x-.018),4.94,-5.8],[s*(x+.018),4.94,-5.8],1.35,'826045',32)
      }
      rod([s*2.58,4.94,-5.8],[s*2.94,4.94,-5.8],.51,iron,14)
      for(let i=0;i<8;i++){
        const a=i*Math.PI*.25
        const y=4.94+.36*Math.sin(a),z=-5.8+.36*Math.cos(a)
        rod([s*2.94,y,z],[s*3,y,z],.052,rim,6)
      }
      // Tackle, links, folded flange plates and the access rail.
      rod([s*2.06,8.01,-12.96],[s*2.28,8.01,-12.96],.196,ink,12)
      for(const x of [1.97,2.51,2.86]){
        box(x*s,8.46,-13.135,.063,.39,.035,'643527')
        for(const h of [8.32,8.58])box(x*s,h,-13.165,.046,.043,.042,rim)
      }
      rail([s*3.64,4.2,-14.1],[s*3.64,5.02,-14.1],iron)
      for(const h of [4.58,4.98]){
        rail([s*3.64,h,-14.1],[s*2.94,h,-14.1],iron)
        rail([s*3.64,h,-14.1],[s*4.03,h,-13.04],iron)
        rail([s*2.94,h,-14.1],[s*2.94,h,-12.97],iron)
      }
      for(const x of [2.66,3.12]){
        rod([s*x,2.76,-14.411],[s*x,2.76,-14.448],.052,'725a40',8)
        post(s*x,4.19,-13.51,.38,.09,iron)
        post(s*x,4.57,-13.51,.05,.126,rim)
      }
      for(const x of [.21,1.69,3.53]){
        box(s*x,3.28,-14.28,.059,.083,.045,'a38f69')
        box(s*x,1.67,-14.26,.048,.067,.044,'846141')
      }
      // Suspended rubber fenders. Each eye has a recess, a rounded lip
      // and two lashings that disappear behind the gunwale.
      for(const z of [-11.55,-8.08,-4.65,-1.22,2.32,5.55]){
        const x=s*(z<-11?4.23:z>5?4.24:4.4)
        const y=2.38+.048*Math.sin(z)
        for(const side of [-1,1]){
          const end=z+.33*side
          rod([x,y-.26,end],[x,y+.26,end],.137,rubber,8)
          const top=[x+s*.08,3.41,end+.117*side]
          rail([x+s*.12,y+.37,end],top,oak,.026)
          rail(top,[x-s*.16,4.04,end+.117*side],oak,.026)
        }
        for(const dir of [-1,1]){
          let p
          for(let j=0;j<=8;j++){
            const a=j*Math.PI/8
            const next=[x,y+dir*(.26+.33*Math.sin(a)),z+.33*Math.cos(a)]
            if(p)rod(p,next,.14,rubber,7,.14,false)
            p=next
          }
        }
      }
      // Guide runs from the winch to the lower blocks and a paired
      // bridle disappears through the transom fairlead.
      rod([s*2.39,3.73,-6.69],[s*2.39,4.91,-5.86],.081,iron)
      rail([s*.88,5.96,-6.48],[s*2.02,8.1,-12.93],rubber,.021)
      rail([s*.88,5.93,-6.48],[s*2.02,8.03,-12.93],oak,.012)
      for(const y of [3.22,3.32,3.42]){
        box(s*3.12,y,-14.272,.47,.029,.059,cream)
        box(s*2.72,y,-14.272,.067,.039,.059,iron)
      }
      box(s*1.68,3.18,-14.291,.13,.17,.077,iron)
      box(s*1.68,3.18,-14.344,.066,.086,.049,ivory)
      for(const z of [-12.24,-8.72,-5.36,-1.94,1.61]){
        const x=s*(z<-11?4.18:4.32)
        box(x,3.08,z,.078,.17,.33,iron)
        box(x+s*.05,3.08,z,.038,.081,.166,rim)
      }
      box(s*2.58,6.07,.69,.55,.18,.087,iron)
      box(s*2.58,6.07,.63,.46,.107,.06,'b94620')
      for(const z of [1.82,3.22,4.57,6.05])box(s*3.09,6.05,z,.08,.21,.29,iron)
      // Roof visor, window seals, wipers, comms aerials and stays.
      const face=s>0?7.55:.69,cap=face+.33*s
      for(const [h,z] of [[6.59,face],[8.26,cap]])box(0,h,z+.02*s,6.28,.052,.046,ink)
      box(0,8.35,s>0?8.24:.01,7.14,.058,.154,iron)
      for(const x of (s>0?[-2.53,-1.43,.68,1.44,2.53]:[-2.62,-1.71,-.73,.22,1.21,2.24])){
        const point=(dx,h)=>[x+dx,h,face+s*(.044+.185*(h-6.54))]
        rail(point(.16,8.24),point(-.1,7.25),iron,.014)
        rail(point(-.1,6.86),point(-.1,7.81),ink,.019)
        box(...point(.16,8.24),.096,.11,.12,iron)
      }
      for(const z of [.39,7.76])post(s*3.17,6.39,z,1.96,.076,cream)
      post(s*.88,11.85,4.15,.38,.033,ink)
      post(s*.51,11.85,4.15,.26,.024,ink)
      post(s*2.08,12.16,3.12,.62,.013,iron)
      rail([s*2.12,8.73,4.27],[s*.05,11.08,4.15],ink,.018)
      rail([s*1.36,11.83,4.15],[s*2.63,8.65,6.18],ink,.014)
      rail([s*.72,11.85,4.15],[0,11.24,4.15],iron,.039)
      post(s*2.69,8.65,1.27,.18,.095,iron)
      box(s*2.14,8.63,2.5,.76,.28,1.2,cream)
    }
    // Anchor windlass end plates, axle caps, shaft guard and deck hatch.
    for(const s of sides){
      rod([s*.66,4.42,11.7],[s*.72,4.42,11.7],.394,iron,14)
      rod([s*.79,4.42,11.7],[s*.858,4.42,11.7],.203,'815a3c',12)
      rod([s*.858,4.42,11.7],[s*.898,4.42,11.7],.071,rim)
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3
        box(s*.87,4.42+.134*Math.cos(a),11.7+.134*Math.sin(a),.041,.034,.034,rim)
      }
      box(s*2.09,4.01,11.8,.53,.091,.55,iron)
      post(s*2.09,4.36,11.8,.046,.146,'826948')
      for(const z of [10.37,10.95])box(s*.55,3.96,z,.13,.067,.16,rim)
    }
    box(0,3.84,10.6,1.29,.142,1.08,iron)
    box(0,3.92,10.6,1.17,.073,.97,deck)
    rail([-.22,4.,10.47],[.22,4.,10.47],rim,.029)
    for(const x of [-.22,.22])post(x,3.94,10.47,.061,.027,rim)
    for(const h of [10.93,11.61,12.18,12.91])post(0,h,4.15,.057,.156,iron,10)
    post(0,13.24,4.15,.042,.125,iron)
    rail([0,13.26,4.15],[0,15.25,4.15],iron,.012)
    rail([-.86,8.7,.24],[0,9.97,.28],iron,.027)
    post(0,3.46,5.04,2.21,.12,ink)
    box(0,6.21,5.12,.63,.19,.72,rubber)
    box(0,6.62,4.86,.63,1.04,.18,rubber)
  }
  // Recessed transom fittings, aft towing bridle and painted vessel name.
  for(const s of sides){
    const x=s*2.89
    box(x,2.76,-14.33,.95,.37,.092,film?navy:iron)
    box(x,2.76,-14.402,.72,.18,.044,ink)
    if(!film)for(let j=0;j<3;j++)box(x,2.7+j*.059,-14.432,.59,.018,.015,rim)
    if(!film){
      for(let j=0;j<4;j++)box(s*3.24,3.23+j*.22,-14.336,.57,.05,.17,rim)
      rail([s*2.77,7.74,-12.93],[s*3.59,3.96,-14.21],rubber,.034)
      rail([s*3.06,3.81,-14.17],[s*2.27,4.77,-6.04],iron,.034)
      for(let j=0;j<4;j++){
        box(s*(1.51+.271*j),8.026,-13.122,.122,.34,.039,ivory)
      }
    }
    // Recessed hawse, stockless anchor and chain just below each bow rail.
    const face=(u,y,d)=>[s*(2.95-.52*u+.92*d),y,11.03+u+.45*d]
    rod(face(0,2.96,-.45),face(0,2.96,.074),.286,iron,14)
    rod(face(0,2.96,.075),face(0,2.96,.099),.21,rubber,14)
    const crown=face(-.26,2.06,.1)
    rod(crown,face(0,2.96,.19),.078,iron,8,.056)
    for(const edge of sides){
      const end=face(-.26+edge*.46,2.35,.18)
      rod(crown,end,.104,iron,8,.063)
      rod(end,face(-.26+edge*.37,2.63,.19),.121,ink,5,.026)
    }
    // Corrosion guards, sill returns and a ladder complete the side rails.
    for(const z of [1,2.43,3.86,5.29]){
      box(2.97*s,5.112,z,.26,.083,1.02,ivory)
      box(2.97*s,4.418,z,.19,.054,.99,iron)
    }
    for(const z of [.65,1.93,3.28,4.65,6.15,7.55])
      rail([s*3.13,8.281,z],[s*3.13,8.24,z+.23],iron,.042)
    for(let j=0;j<6;j++){
      const z=1.24+j*1.28
      rod([s*3.45,5.52,z],[s*3.03,5.12,z],.051,cream,5)
    }
    // Access ladder, freeing ports and alternating deck cleats.
    for(let j=0;j<6;j++){
      box(s*4.305,3.632,-9.7+1.75*j,.05,.184,.63,ink)
      box(s*4.304,3.91,-9.7+1.75*j,.065,.077,.91,iron)
    }
    for(let j=0;j<3;j++)box(s*3.81,3.64,-13.4+j*.34,.22,.34,.22,iron)
  }
  const stencil=[
    [[0,0,0,1],[0,.48,.64,1],[0,.48,.68,0]],
    [[0,0,0,1],[0,1,.65,1],[0,.51,.51,.51],[0,0,.65,0]],
    [[.65,1,0,1],[0,1,0,.52],[0,.52,.65,.52],[.65,.52,.65,0],[.65,0,0,0]],
    [[0,1,.68,1],[.34,1,.34,0]],
    [[0,0,0,1],[0,1,.64,1],[.64,1,.64,.5],[.64,.5,0,.5],[.25,.5,.7,0]]
  ]
  stencil.push(stencil[1],[[0,1,0,0],[0,0,.64,0]])
  const markStart=v.length,markIndex=f.length
  stencil.forEach((glyph,i)=>{
    const p=(x,y)=>[(i-3)*.39+.34*(x-.33),film?2.51+.51*y:2.59+.39*y,-14.277]
    for(const [x,y,u,h] of glyph)rail(p(x,y),p(u,h),ivory,film?.031:.026)
  })
  // Three's camera sees local -X to screen right when looking along
  // the +Z keel. Reverse only the stencil and its triangle winding.
  if(reverseMarks){
    for(let i=markStart;i<v.length;i+=6)v[i]=-v[i]
    for(let i=markIndex;i<f.length;i+=3)[f[i],f[i+1]]=[f[i+1],f[i]]
  }
  for(const x of [-2.06,2.06]){
    box(x,2.11,-14.273,.164,.99,.113,rubber)
    box(x,2.59,-14.334,.184,.077,.046,rim)
  }
  // Raised chart contours, annunciators, brass knobs and an echo trace.
  for(const s of sides){
    const cx=s*.77
    for(let i=0;i<8;i++){
      box(cx-.28+i*.078,6.807,6.878,.002,.26,.004,'2d6071')
      post(cx-.29+.08*i,6.68,6.643,.046,.017,i===4?flame:iron)
    }
    for(let i=0;i<5;i++)box(cx,6.71+.05*i,6.878,.61,.003,.004,'2d6071')
    for(let i=0;i<3;i++)box(cx-.208+.1*i,6.954,6.869,.077,.018,.004,i===1?glow:cyan)
    if(s>0){
      ring(cx,6.8,6.863,.104,.003,cyan,0,18)
      rail([cx,6.8,6.858],[cx+.075,6.883,6.858],cyan,.005)
      for(let j=0;j<5;j++)box(cx+.137*Math.cos(j*8),6.823+.08*Math.sin(j*7.4),6.855,.015,.008,.007,glow)
    }else{
      let p=[cx-.29,6.762,6.86]
      for(let j=1;j<22;j++){
        const q=[cx-.29+j*.027,6.765+.028*Math.sin(j*.67)+.09*Math.exp(-.18*(j-9)**2),6.86]
        rail(p,q,cyan,.005)
        p=q
      }
    }
    for(let i=0;i<4;i++){
      const x=s*(1.32+i*.26)
      rod([x,6.42,6.58],[x,6.42,6.538],.115,iron,14)
      rod([x,6.42,6.534],[x,6.42,6.525],.093,ivory,14)
      rail([x,6.42,6.52],[x+.067*Math.sin(i*8),6.42+.067*Math.cos(i*8),6.52],ink,.008)
    }
    // Hoist cable, sheaves, fishing net and rolled canvas.
    if(!film){
      const x=s*1.8
      rail([x,7.99,-12.93],[x,7.34,-12.93],iron,.056)
      rod([x-.11,7.21,-12.93],[x+.11,7.21,-12.93],.23,iron,10)
      rail([x,7.34,-12.93],[x,5.75,-6.46],rubber,.026)
      rail([x,7.16,-13.13],[x,4.05,-14.13],rubber,.023)
      rail([x,3.82,-5.26],[x,3.84,-12.81],oak,.052)
      for(let j=0;j<3;j++){
        const xx=s*(.22+1.07*j)
        rod([xx-.074,4.77,-5.97],[xx+.074,4.77,-5.97],1.31,iron,20)
        rod([xx-.094,4.77,-5.97],[xx+.094,4.77,-5.97],1.23,red,20)
      }
      for(let j=0;j<10;j++){
        const xx=s*(.35+.2*j)
        rod([xx,4.77,-5.97],[xx+.096*s,4.77,-5.97],1.173+.02*Math.sin(j),j%3?'81724c':'67603e',16)
      }
    }
    for(let j=0;j<4;j++)post(s*3.26,4.75,-3.11+j*.55,.154,.18,iron,9)
    ring(s*2.57,4.58,.11,.39,.084,j=>j%5<=1?ivory:flame)
    ring(s*3.47,5.94,.97,.368,.083,j=>j%5<=1?ivory:flame,1)
    for(let j=0;j<3;j++){
      const z=-8.21-j*.7
      box(s*3.03,3.91,z,.78,.84,.62,j===2?navy:gold)
      box(s*3.03,4.33,z,.83,.081,.67,iron)
    }
    // Each tyre hangs from a pair of short lashings passing over the
    // rubbing strake. Keep the bight outside the tyre, clear of the paint.
    if(!film)for(let j=0;j<3;j++){
      const z=3.63-j*5.91
      ring(s*4.36,2.51,z,.495,.15,rubber,1,16)
      for(const hand of [-1,1]){
        const bight=[s*4.5,2.85,z+.23*hand],top=[s*4.43,3.43,z+.37*hand]
        rail([s*4.25,2.8,bight[2]],bight,oak,.033)
        rail(bight,top,oak,.033)
        rail(top,[s*4.31,3.95,z+.41*hand],oak,.033)
        rail([s*4.31,3.95,z+.41*hand],[s*4.08,3.92,z+.41*hand],oak,.033)
      }
    }
    // Window seals, handholds and rain gutter. The raised bridge has a
    // clear sightline from the helm between the existing stanchions.
    for(const h of [6.58,8.25])box(s*3.15,h,4.12,.038,.066,h>7?7.52:6.86,ink)
    box(s*3.49,8.35,4.12,.08,.115,8.12,iron)
    for(let j=0;j<4;j++){
      const z=1.7+1.43*j
      box(s*3,5.13,z,.28,.058,1.06,rim)
      box(s*3,4.4,z,.14,.047,1.02,ink)
    }
    for(const z of [.88,6.97]){
      rail([s*3.05,4.19,z],[s*3.05,5.17,z],rim,.028)
      for(const h of [4.19,5.17])rail([s*2.88,h,z],[s*3.05,h,z],rim,.024)
    }
    rail([s*3.12,5.66,8.34],[s*2.98,4.06,9.18],rim,.039)
    // A diagonal bootstripe under the bow rail.
    for(let i=8;i<lines.length-1;i++){
      const [z,w]=lines[i],[z1,w1]=lines[i+1]
      const hull=(z,w,h)=>[s*(w+(.15+.51*(z/14.25)**2)*Math.min(w,1)*((h-1.05)/(2.12+.64*(z/14.25)**2))+.035),h,z]
      const h=2.3+z*.024,k=2.3+z1*.024
      quad(hull(z,w,h),hull(z1,w1,k),hull(z1,w1,k+.056),hull(z,w,h+.056),ivory)
    }
  }
  for(let j=0;j<6;j++)box(0,4.2+.29*j,-.03,.454,.049,.07,rim)
  for(const x of [-.228,.228])rail([x,3.52,-.03],[x,6.38,-.03],rim,.032)
  if(!film)for(const x of [-2.72,2.72])box(x,3.98,-14.29,.17,.47,.49,iron)
  /* End fittings */
  return {vertices:Float32Array.from(v),indices:Uint32Array.from(f)}
}

// The two boxers share a contact clock, but have separate motion tracks.
// Keys store joint positions, not snapshots of a flattened fighter.
const clamp01=x=>Math.max(0,Math.min(1,x))
const mix=(a,b,t)=>a+(b-a)*t
function ease(x){x=clamp01(x);return x*x*(3-2*x)}
function pulse(t,start,end,rise,fall){
  return ease((t-start)/rise)*ease((end-t)/fall)
}
// Monotone cubic interpolation keeps the wrists inside the authored arcs.
// Slopes vanish at reversals to give a natural weight shift.
function sample(keys,t){
  let k=1
  while(k<keys.length-1&&t>keys[k][0])k++
  const a=keys[k-1],b=keys[k],p=keys[k-2]||a,q=keys[k+1]||b
  const d=b[0]-a[0],u=clamp01((t-a[0])/d),u2=u*u
  const slope=(x,y)=>x*y>0?2*x*y/(x+y):0
  return a.slice(1).map((v,j)=>{
    const i=j+1,delta=b[i]-v
    const before=d*(v-p[i])/((a[0]-p[0])||1)
    const after=d*(q[i]-b[i])/((q[0]-b[0])||1)
    return v+delta*u2*(3-2*u)+u*(1-u)*((1-u)*slope(before,delta)-u*slope(delta,after))
  })
}

// Blaze's striking hand. The first column runs from rest (0), through
// full load (1) to contact (2), then back to boxing stance (3).
// glove x/y, elbow x/y, foreshortening, weight shift, load, shoulder pitch
const READY=[118,219,184,374,1,0,0,0]
const BLAZE_KEYS={
  jab:[
    [0,...READY],[.44,115,191,166,344,1,5,2,.012],
    [1,113,158,152,300,1.08,13,4,.024],
    [1.32,96,154,143,271,1.22,7,0,.012],
    [1.68,62,155,128,233,1.69,-5,-4,-.022],
    [2,31,157,116,203,2.39,-18,-7,-.048],
    [2.08,30,157,115,202,2.41,-19,-7,-.05],
    [2.35,68,160,138,245,1.58,-9,-3,-.017],
    [2.67,108,183,166,329,1.07,2,3,.005],[3,...READY]
  ],
  hook:[
    [0,...READY],[.5,158,211,270,264,1.03,36,14,.067],
    [1,178,143,310,175,1.18,48,20,.095],
    [1.45,163,133,324,150,1.41,30,7,.02],
    [1.78,106,143,270,160,1.73,-4,-5,-.085],
    [2,3,166,212,175,1.98,-41,-3,-.16],
    [2.21,-96,187,139,211,1.80,-75,13,-.18],
    [2.52,-24,271,134,328,1.26,-31,17,-.07],[3,...READY]
  ],
  uppercut:[
    [0,...READY],[.44,127,273,160,409,1.04,24,19,.034],
    [1,97,314,119,451,1.12,44,49,.068],
    [1.43,64,287,84,446,1.36,27,34,.028],
    [1.75,39,238,60,422,1.69,4,11,-.021],
    [2,27,172,49,392,1.91,-13,-10,-.055],
    [2.21,24,92,55,310,1.82,-19,-22,-.065],
    [2.52,66,142,106,341,1.42,-7,-6,-.02],
    [2.78,107,206,162,370,1.08,2,3,.012],[3,...READY]
  ]
}

function attackPhase(a,t){
  if(t<a.release)return (t-a.start)/(a.release-a.start)
  if(t<a.impact)return 1+(t-a.release)/(a.impact-a.release)
  return 2+clamp01((t-a.impact)/(a.end-a.impact))
}

// Render each rigid part in its own local coordinates. Crops come from the
// original arcade character atlas. Arms are jointed between these parts.
function spritePart(sheet,x,y,w,h,path){
  const image=document.createElement('canvas')
  image.width=w;image.height=h
  const c=image.getContext('2d')
  c.translate(-x,-y)
  if(path)c.clip(new Path2D(path))
  c.drawImage(sheet,0,0)
  return image
}
function bodyParts(sheet){
  return {
    bicep:spritePart(sheet,1162,680,190,220,
      'M1167 701L1200 688L1257 678L1305 733L1325 785L1327 828L1310 860L1298 875L1273 882L1243 846L1221 805L1204 793L1182 744L1167 738Z'),
    forearm:spritePart(sheet,451,771,110,188,
      'M453 789L483 784L513 773L523 799L541 821L548 861L552 900L543 935L532 946L518 954L499 951L481 940L477 921L462 893L461 848L463 831Z'),
    head:spritePart(sheet,297,0,173,207,
      'M297 0H470V137H434L429 151L417 169L408 181L397 193L389 199H375L364 192L342 166L334 140H297Z'),
    body:spritePart(sheet,908,676,345,348,
      'M1050 676L1140 704L1189 697L1222 746L1209 793L1222 832L1188 900L1197 930L1208 934L1202 962L1250 1024H912L946 963L945 938L960 934L961 914L936 872L952 824L945 780L973 721L1033 701Z'),
    strike:spritePart(sheet,803,126,292,280,
      'M803 126H962L1017 148L1057 177L1083 213L1086 248L1073 290L1042 340L1005 373L975 392L921 402H803Z')
  }
}

// Pixel clusters in head-local coordinates. The same marks follow the head
// through dodges and impacts and recede when health is restored.
function faceWear(c,hp){
  if(hp>80)return
  c.save()
  c.translate(-383,-104)
  const pixels=(color,rects)=>{
    c.fillStyle=color
    for(const rect of rects)c.fillRect(...rect)
  }
  pixels('#b1473b',[[344,126,7,5],[348,130,12,6],[357,128,10,5],[361,132,5,3]])
  pixels('#782639',[[346,129,6,4],[352,132,7,3],[351,139,4,5],[355,136,3,4]])
  pixels('#ffcb9d',[[345,137,5,2],[350,135,4,2]])
  if(hp<=60){
    pixels('#912944',[[398,125,20,5],[406,128,14,7],[395,129,10,4],[407,135,7,3]])
    pixels('#54203d',[[406,124,11,4],[403,128,10,3],[415,120,6,5]])
    pixels('#b94042',[[399,133,9,4],[411,138,6,3],[381,147,11,5]])
    pixels('#ffe1bf',[[400,133,6,2],[417,132,3,3]])
    pixels('#83202a',[[370,166,11,5],[362,164,9,3],[370,170,5,5]])
  }
  if(hp<=40){
    pixels('#692039',[[342,121,14,6],[350,125,20,6],[357,130,11,5],[341,129,7,5]])
    pixels('#a9454c',[[347,119,17,5],[360,121,8,5],[353,128,9,4]])
    pixels('#481532',[[346,117,8,3],[352,119,18,3],[358,124,9,3]])
    pixels('#7f1e27',[[411,88,6,6],[406,94,6,8],[402,100,6,5]])
    pixels('#e46858',[[414,88,3,6],[409,94,3,6],[386,146,5,3]])
    pixels('#ae2d31',[[375,149,8,6],[382,153,5,6],[390,165,8,5],[394,169,5,6]])
  }
  if(hp<=20){
    pixels('#492139',[[395,117,23,7],[401,113,15,4],[405,121,15,9],[411,130,6,6]])
    pixels('#81314c',[[394,120,14,7],[404,124,10,6],[411,120,9,4]])
    pixels('#210f23',[[394,119,12,4],[405,116,10,4],[414,113,7,4]])
    pixels('#ffbc94',[[402,125,8,2],[346,123,6,2]])
    pixels('#782532',[[353,90,6,9],[359,97,4,9],[379,154,5,7],[390,171,8,6]])
    pixels('#b73834',[[350,89,4,8],[354,96,5,3],[394,176,4,5]])
  }
  c.restore()
}

// Shaded tapered limbs follow their two joints. Local x runs across the arm.
function limb(c,x0,y0,x1,y1,r0,r1,side){
  const len=Math.hypot(x1-x0,y1-y0)
  if(len<4)return
  c.save()
  c.translate(x0,y0);c.rotate(Math.atan2(y1-y0,x1-x0)-Math.PI/2)
  c.scale(side,1)
  c.lineWidth=9
  c.strokeStyle='#100d28'
  c.fillStyle='#702e23'
  c.beginPath()
  c.moveTo(-r0,0)
  c.bezierCurveTo(-r0*1.2,len*.4,-r1,len*.79,-r1,len)
  c.bezierCurveTo(-r1,len+r1*1.25,r1,len+r1*1.25,r1,len)
  c.bezierCurveTo(r1,len*.77,r0*1.2,len*.45,r0,0)
  c.bezierCurveTo(r0,-r0*1.27,-r0,-r0*1.27,-r0,0)
  c.stroke();c.fill();c.clip()
  for(const [shade,a,b] of [['#a34528',-.94,.86],['#cb602e',-.88,.61],['#eb813e',-.80,.32],['#ffad64',-.65,-.14],['#ffcb86',-.55,-.34]]){
    c.fillStyle=shade
    c.beginPath()
    c.moveTo(a*r0,-r0)
    c.quadraticCurveTo((a-.25)*r0,len*.46,a*r1,len+r1*.53)
    c.lineTo(b*r1,len+r1*.2)
    c.quadraticCurveTo((b+.23)*r0,len*.36,b*r0,-r0)
    c.fill()
  }
  c.fillStyle='#b6552b'
  c.beginPath();c.moveTo(r0*.62,len*.05);c.lineTo(-r1*.47,len*.67);c.lineTo(r0*.42,len*.39);c.fill()
  // Cel-shaded muscle and cool arena rim light.
  c.fillStyle='#953520'
  c.beginPath();c.moveTo(r0*.84,len*.16);c.lineTo(r1*.19,len*.78)
  c.lineTo(r1*.36,len*.52);c.lineTo(r1*.74,len*.69);c.fill()
  c.fillStyle='#ffba78'
  c.beginPath();c.moveTo(-r0*.41,len*.31);c.lineTo(-r1*.83,len*.82)
  c.lineTo(-r1*.12,len*.62);c.fill()
  c.strokeStyle='#a2c0ff';c.lineWidth=7
  c.beginPath();c.moveTo(-r0*.97,0)
  c.bezierCurveTo(-r0*1.16,len*.4,-r1*.97,len*.79,-r1*.97,len);c.stroke()
  c.restore()
}
// The wrist is on the glove's local axis. Pitching a jab toward the lens
// hides the cuff behind the knuckles instead of bending the wrist sideways.
function blazePose({x,y,elbowX,elbowY,side,depth,phase,move,block}){
  const dx=side*(elbowX-x),dy=elbowY-y
  const slope=Math.atan2(dx,dy)
  const hook=move==='hook'?pulse(phase,.08,3,.95,.59):0
  const upper=move==='uppercut'?pulse(phase,0,3,.34,.36):0
  const jab=move==='jab'?pulse(phase,.28,3,.96,.52):0
  const forward=move==='jab'?pulse(phase,1.09,2.68,.83,.53):0
  const edge=mix(90,180,block)
  // A rising fist faces its owner. Only the back is visible to the player.
  const roll=mix(edge,0,Math.max(upper,jab,hook))
  const natural=Math.max(-.25,Math.min(.42,slope))
  const tilt=mix(mix(natural,Math.PI/2,hook),slope,Math.max(upper,jab))
  const height=169*depth
  const cuff=height*(.48-.42*forward)
  const wristX=x+side*Math.sin(tilt)*cuff,wristY=y+Math.cos(tilt)*cuff
  return {roll,tilt,forward,height,wristX,wristY}
}
function redHand(c,parts,hand){
  const {x,y,elbowX,elbowY,side}=hand
  const {roll,tilt,forward,height,wristX,wristY}=blazePose(hand)
  const dx=elbowX-wristX,dy=elbowY-wristY
  const len=Math.hypot(dx,dy)
  // Use only skin from the atlas. The wrist tape belongs to the glove.
  c.save()
  c.translate(elbowX,elbowY)
  c.rotate(Math.atan2(-dx,dy))
  c.scale(side,Math.max(.38,len/75))
  c.rotate(.214)
  c.drawImage(parts.forearm,0,63,110,125,-63,-76,110,125)
  c.restore()
  c.save()
  c.translate(x,y)
  c.scale(-side,1)
  c.rotate(tilt)
  // As the fist comes straight out, its rounded striking surface rolls
  // over the back. Both faces share a center and the same elbow direction.
  if(forward<1){
    c.save()
    c.scale(1,1-.66*forward)
    parts.red.draw(c,roll,height)
    c.restore()
  }
  if(forward>0){
    c.globalAlpha*=ease(forward*1.5)
    c.rotate(-2.07)
    c.scale(-1,1)
    const width=height*(.59+.27*forward)
    c.drawImage(parts.strike,-.5*width,-.48*width,width,.96*width)
  }
  c.restore()
}
function drawBlaze(c,parts,m,now,mid,sway){
  const t=m.time,a=m.attack
  const phase=a?attackPhase(a,t):0
  const track=a?sample(BLAZE_KEYS[a.type],phase):READY
  const [gx,gy,ex,ey,depth,shift,dip,roll]=track
  const sign=a?.side||0
  const wind=a?pulse(phase,0,3,.9,.75):0
  const slip=pulse(t,m.evadeStart,m.evadeUntil,.125,.27)
  const dodge=slip*(m.evadeSide||0)
  const block=m.guardUntil>0?pulse(t,m.guardFrom-.09,m.guardUntil+.16,.12,.16):0
  const hurt=pulse(t,m.lastHit,m.hurtUntil,.042,.165)
  const kick=hurt*(m.lastSide===0?1:-1)
  const bounce=Math.sin(now*5.7)*5+Math.sin(now*11.4)*2
  const bob=Math.sin(now*2.9)*9
  const upper=m.technique[m.lastSide]==='uppercut'
  const shiftX=shift*sign+dodge*154+kick*20+bob
  const bodyY=dip+bounce+block*18-hurt*(upper?32:8)
  const angle=roll*sign+.135*dodge+kick*.066+Math.sin(now*2.9)*.012
  c.save()
  const tracking=m.lean?ease((t-m.slipStart-m.style.slip+.12)/.24):0
  c.translate(mid-sway*112*(1-tracking*wind)+shiftX,734+bodyY)
  c.rotate(angle)
  const scale=1.155+wind*.033-hurt*.026
  c.scale(scale,scale);c.translate(0,-506)
  const hands=[]
  for(const side of [-1,1]){
    const active=side===sign
    const raise=Math.max(block,active?0:wind*.84)
    const lift=active?wind:0
    const shoulderX=side*(141-lift*16)
    const shoulderY=241-raise*13-lift*(a?.type==='uppercut'?0:30)
    const drift=Math.sin(now*4.7+side)*6*(1-raise)*(1-lift)
    const hand={
      side,shoulderX,shoulderY,
      x:side*mix(active?gx:READY[0],block?68:97,raise)+drift,
      y:mix(active?gy:READY[1],block?157:179,raise)+drift+hurt*22,
      elbowX:side*mix(active?ex:READY[2],block?111:146,raise),
      elbowY:mix(active?ey:READY[3],block?312:314,raise)+drift,
      depth:active?depth:1,phase:active?phase:0,move:active?a.type:null,block
    }
    hands.push(hand)
    const ax=hand.elbowX-shoulderX,ay=hand.elbowY-shoulderY
    c.save()
    c.translate(shoulderX,shoulderY)
    c.rotate(Math.atan2(-ax,ay))
    c.scale(side,Math.max(.53,Math.min(1.1,Math.hypot(ax,ay)/144)))
    c.rotate(.594)
    c.drawImage(parts.bicep,-69,-67,190,220)
    c.restore()
  }
  c.drawImage(parts.body,-174,158,345,348)
  // The head tracks the opponent's hips with extra rotation on recoil.
  c.save()
  c.translate(kick*36+Math.sin(now*3)*4-sign*wind*12,104+bounce*.34+block*8-hurt*9)
  c.rotate(kick*(upper ? .19 : .29)-angle*.55)
  c.drawImage(parts.head,-86,-104)
  faceWear(c,m.enemy)
  c.restore()
  hands.sort((l,r)=>l.depth-r.depth)
  for(const hand of hands)redHand(c,parts,hand)
  c.restore()
}
// Player coordinates are in cm, with +x toward the outside of either arm,
// +y down, +z toward Blaze. Project only after solving the joints.
const Arm = {
  add:(a,b)=>a.map((x,i)=>x+b[i]),
  sub:(a,b)=>a.map((x,i)=>x-b[i]),
  mul:(a,n)=>a.map(x=>x*n),
  dot:(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),
  unit:a=>Arm.mul(a,1/Math.max(.0001,Math.hypot(...a)))
}

// Clamped cubic splines keep position, velocity and acceleration continuous
// across the turn, impact and recovery. Only the two endpoints start at rest.
function pathThrough(keys){
  const n=keys.length-1,dt=keys.slice(1).map((v,k)=>v[0]-keys[k][0])
  const slopes=keys[0].slice(1).map((_,j)=>{
    const y=keys.map(row=>row[j+1]),v=Array(n+1).fill(0),r=[0]
    for(let i=1;i<n;i++){
      const a=dt[i-1],b=dt[i],den=2*(a+b)-b*r[i-1]
      r[i]=a/den
      v[i]=(3*(b*(y[i]-y[i-1])/a+a*(y[i+1]-y[i])/b)-b*v[i-1])/den
    }
    for(let i=n-1;i>0;i--)v[i]-=r[i]*v[i+1]
    return v
  })
  return time=>{
    let i=0
    while(i<n-1&&time>keys[i+1][0])i++
    const u=clamp01((time-keys[i][0])/dt[i]),s=ease(u)
    return slopes.map((v,j)=>mix(keys[i][j+1],keys[i+1][j+1],s)+
      dt[i]*u*(1-u)*((1-u)*v[i]-u*v[i+1]))
  }
}

// Time from onset in ms, knuckle center xyz, shoulder xyz, elbow plane
// angle, forearm rotation and torso turn. The elbow leads the hook. On
// the uppercut the elbow stays inside while the shoulder drives up.
const STANCE=[21.6,8.5,20, 20,22,-4, 16,90,0]
const PUNCH_PATH={
  jab:pathThrough([
    [0,...STANCE],
    [45,19.8,5.1,27, 19,20,-1, 20,68,.22],
    [94,8,-3,56, 16,16,3, 24,8,.83],
    [123,3,-6.5,65, 15,15,5, 25,0,1],
    [152,3,-6.3,64, 15,15.5,5, 22,2,.94],
    [236,14,.4,34, 19,19,0, 18,52,.26],
    [305,21.3,8,20.6, 20,22,-4, 16,88,-.05],
    [355,...STANCE]
  ]),
  hook:pathThrough([
    [0,...STANCE],
    [51,24,7,19.4, 22,20,-5, 39,84,-.18],
    [107,28,-.6,24, 23,16,-2, 71,61,-.24],
    [164,23,-5.8,34, 21,13,4, 94,28,.21],
    [208,10,-6.3,39, 17,12,8, 100,9,.78],
    [238,-.6,-5.6,40, 14,12,10, 102,4,1],
    [275,-7,-3.4,38.6, 12,13,10, 97,9,1.06],
    [342,-1,1.8,33.3, 14,16,7, 71,37,.71],
    [424,14.6,6.1,24.2, 18,20,0, 31,76,.19],
    [505,22.1,8.8,19.9, 20,22,-4, 15,92,-.04],
    [550,...STANCE]
  ]),
  uppercut:pathThrough([
    [0,...STANCE],
    [52,20.8,12,20.4, 20,24,-5, 11,22,-.1],
    [88,17.2,15.1,21, 20,26,-6, 6,0,-.22],
    [144,9,14.9,26, 19,25,-3, 2,61,-.09],
    [197,3.9,7.2,33, 17,21,0, 1,149,.48],
    [253,1.1,-5.5,37.5, 15,15,1, 5,180,1],
    [297,1,-10.8,37, 15,13,1.6, 9,179,1.08],
    [361,4.4,-8.1,32.4, 16,15,-1, 16,159,.84],
    [450,14,1.5,24.3, 19,20,-3, 24,108,.26],
    [538,21.9,8.9,19.7, 20,22,-4, 17,89,-.04],
    [590,...STANCE]
  ])
}

function solveArm(shoulder,fist,plane){
  const {add,sub,unit,mul,dot}=Arm
  const upper=32,lower=37.5
  const axis=sub(fist,shoulder),n=unit(axis)
  const len=Math.max(lower-upper+.01,Math.min(upper+lower-.01,Math.hypot(...axis)))
  const along=(upper*upper-lower*lower+len*len)/(2*len)
  const radius=Math.sqrt(Math.max(0,upper*upper-along*along))
  const pole=[Math.sin(plane),Math.cos(plane),.07]
  const bend=unit(sub(pole,mul(n,dot(pole,n))))
  const elbow=add(shoulder,add(mul(n,along),mul(bend,radius)))
  return {elbow,fist:add(shoulder,mul(n,len))}
}
function playerPose(m,now,w,sway,cover,wrists){
  const mid=w/2,fit=Math.min(1,w/1400),size=Math.max(.74,fit)
  const tracks=m.gloves.map((start,i)=>{
    const type=m.technique[i],elapsed=m.time-start,move=MOVES[type]
    const capture=m.capture[i],entry=capture?.entry||0
    const extra=m.windup[i]+entry
    const u=clamp01(elapsed/(move.contact+m.windup[i]))
    let age=entry+elapsed-extra*u*(1.5-.5*u*u)
    // Once the opposite shoulder starts forward, take the shorter route
    // out to guard. Blend both ends so a new punch can't snap the old arm.
    const next=m.gloves[1-i]
    const recovery=move.total-move.contact
    const clearing=next>start?ease((m.time-next)/.092)*
      pulse(age-move.contact,0,recovery,.132,recovery-.132):0
    age+=clearing*.047
    const active=elapsed>=0&&age<move.total
    const path=active?PUNCH_PATH[type](age*1000):STANCE
    if(active&&capture){
      // Join the live pose to the swing after the wind-up the camera saw.
      const blend=ease(u/.76)
      for(let j=0;j<path.length;j++)path[j]=mix(STANCE[j],path[j],blend)
    }
    const drive=active?pulse(age,entry,move.total,(move.contact-entry)*.75,(move.total-move.contact)*.79):0
    return {type,age,move,path,drive,active,clearing,capture}
  })
  return tracks.map(({type,age,move,path,drive,active,clearing,capture},i)=>{
    const side=i*2-1,other=tracks[1-i].path[8]*(1-drive)
    const loose=(1-drive)*(1-cover),guard=(1-drive)*cover
    const phase=now*4.3+side*.85
    const [x,y,z,sx,sy,sz,plane,roll,turn]=path
    const hand=wrists[i]
    const extension=loose*(hand.z||0)
    const flare=loose*(hand.flare||0)
    const lateral=loose*(hand.x*11+.42*Math.sin(phase))
    const lift=loose*(hand.y*12+.51*Math.sin(phase*1.32))
    // Retain a little of the actual punch's height and line through contact.
    const aimX=capture&&type==='jab'?drive*capture.x*4:0
    const aimY=capture&&type!=='uppercut'?drive*capture.y*4:0
    const delta=age-move.contact
    // A caught punch brakes and springs back. An evaded punch carries
    // farther, with the same position and velocity at first contact.
    const response=m.results[i]==='miss'?1:m.results[i]==='block'?-1.4:-.66
    const recoil=active&&delta>0?response*pulse(delta,0,move.total-move.contact,.055,.19):0
    const shoulder=[sx+other*1.6,sy+other*1.2,sz-other*2]
    const target=[x+lateral+aimX-5.2*guard-other*1.45+clearing*2.9-(type==='hook'?recoil*3.4:0),
      y+lift+aimY-3.4*guard-other*3.8-(type==='uppercut'?recoil*3.2:0),
      z+extension*21+guard*5-other*1.1+recoil*1.4]
    const {elbow,fist}=solveArm(shoulder,target,(plane+flare*34)*Math.PI/180)
    // Offset the camera as weight transfers, keeping both arms in one frame.
    const eyeX=sway*43+side*12*(turn-other)
    const eyeY=Math.sin(now*4.3)*3+Math.abs(sway)*12
    const project=([a,b,d])=>{
      const zoom=770/(18+d)
      return {x:mid+eyeX+side*a*zoom*fit,y:360+b*zoom+eyeY,zoom}
    }
    const knuckle=project(fist),joint=project(elbow),pivot=project(shoulder)
    const angle=Math.atan2(side*(joint.x-knuckle.x),joint.y-knuckle.y)
    const pitch=type==='jab' ? .46 : type==='hook' ? 1.55 : .035
    const align=drive*(type==='jab' ? .5 : .33)
    const tilt=mix(angle,pitch,align)
    const twist=Math.max(0,Math.min(180,roll+90*ease(guard)))
    const height=22*knuckle.zoom*size
    const wrist={x:knuckle.x+side*Math.sin(tilt)*height*.51,y:knuckle.y+Math.cos(tilt)*height*.51}
    return {i,side,type,active,age,knuckle,joint,pivot,wrist,tilt,twist,height,drive,turn}
  })
}
function drawPlayer(c,glove,m,now,w,sway,cover,wrists){
  const hands=playerPose(m,now,w,sway,cover,wrists)
  // Paint upper arms behind both forearms. Each cuff stays on the end
  // of its own forearm, ordered by distance from the player's eyes.
  hands.sort((a,b)=>a.knuckle.zoom-b.knuckle.zoom)
  for(const h of hands){
    const {joint:e,pivot:s,side}=h
    h.radius=Math.min(114,Math.max(66,e.zoom*5.3))
    if(e.y<850)limb(c,e.x,e.y,s.x,s.y,h.radius,170,side)
  }
  for(const h of hands){
    const {side,knuckle:k,joint:e,wrist:r,height,tilt,twist}=h
    const cuffRadius=height*(.133+.04*Math.abs(Math.cos(twist*Math.PI/180)))
    limb(c,r.x,r.y,e.x,e.y,cuffRadius,h.radius,side)
    c.save()
    c.translate(k.x,k.y)
    c.scale(-side,1)
    c.rotate(tilt)
    glove.draw(c,twist,height)
    c.restore()
  }
}

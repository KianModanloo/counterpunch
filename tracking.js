// Read the four long fingers. A straight finger has a long base-to-tip
// chord and projects beyond the middle joint, even with fingers together.
function openPalm(hand,ratio){
  if(!hand?.[20])return false
  const dist=(a,b)=>Math.hypot(hand[a].x-hand[b].x,(hand[a].y-hand[b].y)*ratio,
    (hand[a].z??0)-(hand[b].z??0))
  let straight=0
  for(const tip of [8,12,16,20]){
    const length=dist(tip-3,tip-2)+dist(tip-2,tip-1)+dist(tip-1,tip)
    if(dist(tip,tip-3)>.87*length&&dist(tip,0)>1.13*dist(tip-2,0))straight++
  }
  return straight>=3
}

class PalmGuard {
  constructor(){this.until=-Infinity}
  read(hands,ratio,now){
    const count=hands.filter(h=>openPalm(h,ratio)).length
    // Release on visible fists. Brief occlusion of a hand shouldn't drop a block.
    if(count===2)this.until=now+240
    else if(hands.length>count)this.until=-Infinity
    return this.active(now)
  }
  active(t){return t<this.until}
}

// Learn a standing guard in camera coordinates. The preview is mirrored by default.
// Use shoulder units instead of pixel thresholds so distance from the camera can vary.
class BoxerMotion {
  constructor(){
    this.swap=false
    this.reset()
  }
  reset(){
    this.ref=null
    this.leftIndex=0
    this.clearMovement()
  }
  clearMovement(){
    this.lastSeen=-Infinity
    this.guardFrames=[]
    this.lean=0
    this.dx=0
    this.arms=[{},{}]
    this.lastShot=-Infinity
    this.lastDefense=null
  }
  side(i){return Number(i!==this.leftIndex)^Number(this.swap)}
  calibrate(f,raised){
    const frames=this.guardFrames
    if(!raised){frames.length=0;return false}
    const first=frames[0],prev=frames.at(-1)
    if(prev&&(f.t-prev.t>650||Math.abs(f.x-first.x)>.22*f.w||
        Math.abs(f.y-first.y)>.21*f.w||f.left!==first.left))frames.length=0
    frames.push(f)
    if(f.t-frames[0].t<750||frames.length<4)return false
    const median=k=>{
      const values=frames.map(v=>v[k]).filter(Number.isFinite).sort((a,b)=>a-b)
      return values[Math.floor(values.length/2)]
    }
    this.ref={}
    for(const key of Object.keys(f))this.ref[key]=median(key)
    this.leftIndex=this.ref.left
    this.arms=[{},{}]
    return true
  }
  defense(f){
    const r=this.ref,w=r.w
    // A lean can come from slipping at the waist or stepping with the whole body.
    const head=(r.x-f.x)/w,chest=(r.cx-f.cx)/w
    const hip=Number.isFinite(r.hip)&&Number.isFinite(f.hip)?(r.hip-f.hip)/w:chest
    const lateral=(.76*head+.19*chest+.05*hip)*(this.swap?-1:1)
    const blend=1-Math.exp(-Math.max(15,f.t-this.lastSeen)/38)
    this.dx+=(lateral-this.dx)*blend
    // Separate entry / exit thresholds prevent flicker at the edge of a dodge.
    const enter=this.lean===Math.sign(this.dx) ? .145 : .245
    this.lean=Math.abs(this.dx)>=enter?Math.sign(this.dx):0
    // Follow very slow drift only within the neutral dead zone.
    if(Math.abs(this.dx)<.09){
      for(const k of ['x','cx'])r[k]+=(f[k]-r[k])*.008
    }
  }
  read(p,ratio,t,calibrating,world,palms){
    const ok=i=>p?.[i]&&(p[i].visibility??1)>.43&&p[i].x>.005&&p[i].x<.995&&p[i].y>.005&&p[i].y<.995
    if(!ok(0)||!ok(11)||!ok(12)||Math.abs(p[11].x-p[12].x)<.093){
      this.guardFrames=[]
      if(t-this.lastSeen>165){this.arms=[{},{}];this.lastDefense=null}
      return {seen:false,shots:[],lean:0,guard:false,...this.lastDefense}
    }
    const nose=p[0],cx=(p[11].x+p[12].x)/2,cy=(p[11].y+p[12].y)/2
    const span=Math.abs(p[11].x-p[12].x)
    const w=this.ref?.w||span
    const f={t,x:nose.x,y:nose.y,cx,cy,w:span,left:p[11].x>p[12].x?0:1,
      hip:ok(23)&&ok(24)&&(p[23].y+p[24].y)/2>cy+.44*span/ratio?(p[23].x+p[24].x)/2:NaN}
    const high=[0,1].map(i=>{
      const h=p[15+i]
      f['guardX'+i]=Math.abs(h.x-cx)/w
      f['guardY'+i]=(h.y-cy)*ratio/w
      f['guardZ'+i]=(p[11+i].z-h.z)/w
      return ok(15+i)&&Math.abs(h.x-nose.x)<w*.85&&
        Math.abs(h.y-nose.y)*ratio<w*.56&&h.y<cy+.08*w/ratio
    })
    const guard=high.every(Boolean)
    // Keep the close-guard control available if the finger model fails.
    const fallback=guard&&Math.abs(p[15].x-p[16].x)<w*.50&&
      Math.abs((p[15].x+p[16].x)/2-nose.x)<w*.2&&
      [0,1].every(i=>f['guardZ'+i]<(this.ref?.['guardZ'+i]??0)+.23)
    const block=!calibrating&&(palms??fallback)
    const wrists=[null,null]
    let ready=false,shots=[]
    if(!calibrating&&this.ref&&f.left!==this.leftIndex){
      // Reject left/right landmark flips during occlusion rather than punching with the other glove.
      this.arms=[{},{}]
      return {seen:false,shots:[],lean:0,guard:false}
    }
    if(calibrating){
      this.leftIndex=f.left
      ready=this.calibrate(f,guard&&!palms)
    }else if(this.ref){
      this.defense(f)
      if(block)this.arms=[{},{}]
      const candidates=[]
      for(let i=0;i<2;i++){
        if(!ok(15+i)){
          // Preserve the wind-up through a single missed frame.
          if(t-(this.arms[i].path?.at(-1)?.t??-Infinity)>160)this.arms[i]={}
          continue
        }
        const h=p[15+i],s=p[11+i],e=p[13+i]
        // Positive x is out from the torso for either hand. Do not reassign a
        // wrist when it crosses the midline during a hook.
        const dir=i===this.leftIndex?1:-1
        const points=world?.[16]?world:p
        const scale=points===p?ratio:1
        const dist=(a,b)=>Math.hypot(a.x-b.x,(a.y-b.y)*scale,(a.z-b.z))
        const [a,b,c]=[points[11+i],points[13+i],points[15+i]]
        const reach=ok(13+i)?dist(a,c)/Math.max(.001,dist(a,b)+dist(b,c)):0
        const point={t,x:(h.x-cx)*dir/w,y:(h.y-cy)*ratio/w,z:(s.z-h.z)/w,
          elbow:ok(13+i)?(e.y-cy)*ratio/w:null,reach}
        wrists[this.side(i)]={
          x:Math.max(-.42,Math.min(.42,point.x-this.ref['guardX'+i])),
          y:Math.max(-.43,Math.min(.67,point.y-this.ref['guardY'+i]))
        }
        const punch=!block&&this.classify(i,point)
        if(punch)candidates.push(punch)
      }
      // Both arms returning to guard together or being raised to defend
      // must not become a punch while finger tracking catches up.
      const together=this.arms.every(a=>a.rise>.24)||this.arms.every(a=>a.push>.21)||
        this.arms.every(a=>a.sweep>.16)
      if(!together&&candidates.length&&t-this.lastShot>175){
        const best=candidates.sort((a,b)=>b.score-a.score)[0]
        shots=[{side:this.side(best.i),type:best.type}]
        this.lastShot=t
      }
    }
    this.lastSeen=t
    this.lastDefense={lean:this.lean,guard,block}
    return {seen:true,ready,shots,wrists,...this.lastDefense}
  }
  classify(i,q){
    const arm=this.arms[i],now=q.t,prev=arm.path?.at(-1)
    if(!prev||now-prev.t>420){
      this.arms[i]={path:[q]}
      return
    }
    arm.rise=arm.push=arm.sweep=0
    if(arm.tip){
      const tip=arm.tip
      // Wait for retraction before accepting another swing on this side.
      const back=tip.z-q.z>.18||q.x-tip.x>.19||q.y-tip.y>.22
      if(now-tip.t>190&&(back||now-tip.t>700))arm.tip=null
      arm.path=[q]
      return
    }
    const gx=this.ref['guardX'+i],gy=this.ref['guardY'+i],gz=this.ref['guardZ'+i]
    arm.path=arm.path.filter(pt=>now-pt.t<=440)
    // Start each measurement at a local turning point. Measuring from the
    // initial guard would subtract the wind-up from the actual swing.
    let low=prev,wide=prev,near=prev
    for(const pt of arm.path){
      if(pt.y>=low.y)low=pt
      if(pt.x>=wide.x)wide=pt
      if(pt.z<=near.z)near=pt
    }
    const raise=p=>p.elbow==null||q.elbow==null?0:p.elbow-q.elbow
    const up=arm.rise=low.y-q.y,inward=arm.sweep=wide.x-q.x,depth=arm.push=q.z-near.z
    const speed=(distance,p)=>distance*1000/Math.max(75,now-p.t)
    const riseRate=speed(up,low),sweepRate=speed(inward,wide)
    const fromBelow=low.y>gy+.18&&low.y>-.24
    const fromSide=wide.x>Math.max(.43,gx+.09)
    const vertical=up>Math.abs(low.x-q.x)*.94
    const horizontal=inward>Math.abs(wide.y-q.y)*.94
    const lifting=fromBelow&&vertical&&up>.11&&riseRate>.81
    const sweeping=fromSide&&horizontal&&inward>.11&&sweepRate>.81
    let best
    // A fast rise from chest/waist height can finish below the chin.
    // Elbow movement and forward travel support short, tight uppercuts.
    const driving=raise(low)>.08||q.z-low.z>.105
    const risingFinish=q.y<gy-.045||driving||up>.47&&riseRate>1.55
    if(lifting&&up>.34&&riseRate>1.02&&q.y<.10&&risingFinish&&q.y<=prev.y+.035){
      best={i,type:'uppercut',score:up+.12*riseRate}
    }
    // A hook sweeps inward from outside the shoulder on either side.
    // A short arc from guard also counts if it crosses the center line.
    const across=wide.x>.285&&q.x<.045&&inward>.34&&inward>depth*.82
    const hookEnd=q.x<Math.max(.35,gx+.035)||inward>.47&&q.x<.52
    if((fromSide||across)&&horizontal&&hookEnd&&inward>.32&&sweepRate>1.04&&
       q.y<.24&&q.x<=prev.x+.04&&q.z-wide.z>-.51){
      const score=inward+.12*sweepRate
      if(!best||score>best.score)best={i,type:'hook',score}
    }
    // A jab moves out toward the camera. A little depth change during
    // a sideways swing or a low chamber must not steal a hook or uppercut.
    const extending=q.reach>.93&&q.reach-near.reach>.065
    const winding=q.x>gx+.14||q.y>Math.max(.04,gy+.27)
    const direct=depth>.30&&q.z>gz+.12||depth>.14&&extending&&raise(near)>.09
    const arcing=lifting||sweeping||winding||up>.23&&vertical||
      inward>.24&&horizontal&&!extending&&inward>depth*.82
    if(!best&&!arcing&&direct&&q.y<.17&&q.x<.74&&speed(depth,near)>.85){
      arm.pending??={at:now,score:depth}
      if(now-arm.pending.at>=65||extending&&depth>.4&&inward<.18&&up<.16)
        best={i,type:'jab',score:Math.max(depth,arm.pending.score)}
    }else if(arcing||q.z<gz+.07)arm.pending=null
    else if(!best&&arm.pending&&now-arm.pending.at>=65)
      best={i,type:'jab',score:arm.pending.score}
    arm.path.push(q)
    if(best){
      arm.pending=null
      arm.tip=q
      return best
    }
  }
}
class Camera {
  constructor(){
    this.motion=new BoxerMotion()
    this.palms=new PalmGuard()
    this.video=document.querySelector('video')
    this.preview=document.querySelector('.preview')
    this.pen=document.querySelector('#trace').getContext('2d')
    this.token=0
  }
  stop(){
    ++this.token
    this.stream?.getTracks().forEach(track=>track.stop())
    this.stream=null
    this.video.srcObject=null
    this.preview.hidden=true
    this.motion.clearMovement()
    this.palms=new PalmGuard()
    this.handReady=false
    this.pen.clearRect(0,0,320,240)
  }
  blocking(t){
    return this.handFailed?undefined:this.palms.active(t)
  }
  // Pose and Hands share a loader. Start Hands only after the first pose
  // frame, then sample independently so finger scans never queue pose frames.
  async scanHands(id,now){
    if(this.handBusy||this.handFailed||now<this.nextScan)return
    this.handBusy=true
    this.nextScan=now+72
    try{
      if(!this.fingers){
        this.fingers=new Hands({locateFile:file=>'hands/'+file})
        this.fingers.setOptions({maxNumHands:2,modelComplexity:0,
          minDetectionConfidence:.48,minTrackingConfidence:.47})
      }
      this.fingers.onResults(r=>{
        if(id!==this.token)return
        this.handReady=true
        const ratio=this.video.videoHeight/this.video.videoWidth
        if(this.palms.read(r.multiHandLandmarks||[],ratio,performance.now()))
          this.motion.arms=[{},{}]
      })
      await this.fingers.send({image:this.video})
    }catch(error){
      this.fingers=null
      if(id===this.token){
        this.handFailed=true
        console.warn('Finger tracking unavailable. Using close guard.',error)
      }
    }finally{this.handBusy=false}
  }
  async open(onframe,fail){
    this.stop()
    const id=this.token
    this.handFailed=false
    this.nextScan=0
    try{
      const stream=await navigator.mediaDevices.getUserMedia({
        video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false})
      if(id!==this.token){stream.getTracks().forEach(track=>track.stop());return}
      this.stream=stream
      stream.getVideoTracks()[0].onended=()=>{if(id===this.token)fail(new Error('Disconnected'))}
      this.video.srcObject=stream
      await this.video.play()
      if(id!==this.token)return
      this.preview.hidden=false
      if(!this.model){
        this.model=new Pose({locateFile:file=>'pose/'+file})
        this.full=true
        this.delays=[]
        this.model.setOptions({modelComplexity:1,smoothLandmarks:true,minDetectionConfidence:.52,
          minTrackingConfidence:.52,enableSegmentation:false})
      }
      this.model.onResults(r=>{
        if(id!==this.token)return
        let p=r.poseLandmarks
        onframe(p,this.video.videoHeight/this.video.videoWidth,r.poseWorldLandmarks)
        this.draw(p)
      })
      let last=-1
      const frame=async()=>{
        if(id!==this.token)return
        if(!document.hidden&&this.video.readyState>=2&&this.video.currentTime!==last){
          last=this.video.currentTime
          try{
            const start=performance.now()
            await this.model.send({image:this.video})
            if(id!==this.token)return
            this.scanHands(id,performance.now())
            if(this.full&&id===this.token){
              this.delays.push(performance.now()-start)
              if(this.delays.length>=18){
                // Prefer the more accurate full model unless it costs too much reaction time.
                if(this.delays.filter(n=>n>115).length>=13){
                  this.full=false
                  this.model.setOptions({modelComplexity:0})
                  this.motion.arms=[{},{}]
                }
                this.delays=[]
              }
            }
          }
          catch(e){if(id===this.token){this.model=null;fail(e)}return}
        }
        requestAnimationFrame(frame)
      }
      frame()
    }catch(e){if(id===this.token)fail(e)}
  }
  draw(p){
    const c=this.pen
    c.clearRect(0,0,320,240)
    if(!p)return
    const mirrored=!this.motion.swap
    for(const i of [0,11,12,13,14,15,16,23,24]){
      const a=p[i]
      if(a.visibility<.44)continue
      if(i>=13&&p[i-(i>=23?12:2)].visibility>.44){
        const b=p[i-(i>=23?12:2)]
        c.beginPath();c.moveTo(a.x*320,a.y*240);c.lineTo(b.x*320,b.y*240)
        c.strokeStyle='#59f6ffb8';c.lineWidth=2;c.stroke()
      }
      const wrist=i===15||i===16
      const right=wrist&&this.motion.side(i-15)
      c.fillStyle=wrist?(right?'#ffdf42':'#60e7ff'):'#6efaff'
      c.beginPath();c.arc(a.x*320,a.y*240,wrist?15:3,0,2*Math.PI);c.fill()
      if(wrist){
        c.save()
        c.translate(a.x*320,a.y*240)
        if(mirrored)c.scale(-1,1)
        c.fillStyle='#12172a';c.font='bold 20px Arial';c.textAlign='center'
        c.fillText(right?'R':'L',0,7)
        c.restore()
      }
    }
  }
}

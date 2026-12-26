class Ring {
  constructor(canvas){
    this.canvas=canvas
    this.c=canvas.getContext('2d')
    this.images=['arena','fighter','glove','roll','redroll'].map(s=>{let a=new Image();a.src='art/'+s+'.png';return a})
    this.warmup=0
    this.flashes=Array.from({length:34},()=>[Math.random(),.415+.24*Math.random(),1.75+Math.random()*3,Math.random()*6])
    this.clear()
    this.dust=Array.from({length:35},()=>[Math.random(),Math.random(),Math.random()+.3])
    new ResizeObserver(()=>{
      canvas.width=Math.round(720*canvas.clientWidth/canvas.clientHeight)
      canvas.height=720
      this.c.imageSmoothingEnabled=false
    }).observe(canvas)
  }
  // Prepare one wrist rotation per frame during setup. The first fast
  // combination can then reuse the same frames as every subsequent one.
  prepare(){
    if(!this.images.every(a=>a.complete&&a.naturalWidth))return
    const [,fighter,glove,blue,red]=this.images
    this.parts??={...bodyParts(fighter),...gloveModels(glove,blue,red)}
    if(this.warmup<70){
      const i=this.warmup++
      const model=i%2?this.parts.red:this.parts.blue
      model.frame((1+Math.floor(i/2))*5)
    }
  }
  clear(){
    this.sparks=[]
    this.feedback=null
    this.shake=0
    this.flash=0
    this.sway=0
    this.cover=0
    this.hands=[{x:0,y:0,z:0,flare:0},{x:0,y:0,z:0,flare:0}]
  }
  effect(kind,i,damage,time){
    const words={miss:'BLAZE DODGED',hit:'HIT',counter:'COUNTER',guard:'BLOCK',dodge:'DODGED',damage:'OUCH',blocked:'GUARDED'}
    if(!words[kind])return
    const side=(kind==='hit'||kind==='counter'||kind==='blocked'||kind==='miss')?i*2-1:i
    const color=({guard:'#70dfff',damage:'#ff6366',dodge:'#53ffce',blocked:'#e4e2ff'})[kind]||'#ffde36'
    this.feedback={text:words[kind]+(damage?'  −'+damage:''),side,color,time}
    this.shake=kind==='damage'?20:kind==='counter'?14:kind==='hit'?7:2
    if(kind==='damage')this.flash=.65
    if(['guard','hit','counter','blocked'].includes(kind)){
      for(let j=0;j<22;j++){
        const a=Math.random()*Math.PI*2,v=110+Math.random()*490
        this.sparks.push({x:side*75,y:kind==='guard'?420:kind==='blocked'?340:306,
          dx:Math.cos(a)*v,dy:Math.sin(a)*v-115,life:.16+Math.random()*.3,color:j%2?color:'#fff'})
      }
    }
  }
  draw(m,now,dt){
    const [arena]=this.images
    if(!this.images.every(a=>a.complete&&a.naturalWidth))return
    const c=this.c,w=this.canvas.width,H=720,mid=w/2,t=m.time
    this.sway+=(m.lean-this.sway)*(1-Math.exp(-dt*18))
    this.cover+=((m.block?1:0)-this.cover)*(1-Math.exp(-dt*16))
    for(let i=0;i<2;i++){
      const target=m.wrists?.[i]
      const joint=this.hands[i]
      for(const axis of ['x','y','z','flare']){
        const delta=(target?.[axis]||0)-joint[axis]
        // Smooth the tremor of a static hand without trailing a fast swing.
        const rate=target?12+25*Math.min(1,Math.abs(delta)*5):9
        joint[axis]+=delta*(1-Math.exp(-dt*rate))
      }
    }
    this.shake*=Math.exp(-14*dt)
    this.flash*=Math.exp(-8*dt)
    const shake=this.shake
    c.save()
    c.translate(Math.round((Math.random()-.5)*shake),Math.round((Math.random()-.5)*shake))
    c.drawImage(arena,(w-1650)/2-this.sway*23,-39,1650,793)
    for(let [x,y,s,o] of this.flashes){
      const z=Math.max(0,Math.sin(now*s+o)*20-18)
      if(z<=0)continue
      c.fillStyle='rgba(255,255,255,'+z/2+')'
      const px=x*w-this.sway*23,py=y*H
      c.fillRect(px-1,py-5*z,3,10*z);c.fillRect(px-5*z,py-1,10*z,3)
    }
    for(const [x,y,v] of this.dust){
      c.fillStyle='#bddaff59'
      c.fillRect((x*w+now*v*11)%w,H-((y*H+now*17*v)%H),v*3,v*3)
    }
    if(!this.parts)this.prepare()
    drawBlaze(c,this.parts,m,now,mid,this.sway)
    drawPlayer(c,this.parts.blue,m,now,w,this.sway,this.cover,this.hands)
    for(const a of this.sparks){
      a.x+=a.dx*dt;a.y+=a.dy*dt;a.dy+=890*dt;a.life-=dt
      c.fillStyle=a.color;c.fillRect(mid+a.x,a.y,Math.max(3,25*a.life),Math.max(3,22*a.life))
    }
    this.sparks=this.sparks.filter(a=>a.life>0)
    if(this.flash>.015){
      const g=c.createRadialGradient(mid,355,80,mid,355,w*.53)
      g.addColorStop(0,'#ff000000');g.addColorStop(1,'rgba(255,18,24,'+this.flash+')')
      c.fillStyle=g;c.fillRect(-10,-10,w+20,H+20)
    }
    function label(str,x,y,color,fontSize,angle){
      c.save();c.translate(x,y);c.rotate(angle)
      c.font='italic 900 '+fontSize+'px Barlow'
      c.textAlign='center';c.lineJoin='round';c.lineWidth=11
      c.strokeStyle='#090b20';c.strokeText(str,0,0)
      c.fillStyle=color;c.fillText(str,0,0);c.restore()
    }
    if(this.feedback){
      const {text,side,color,time}=this.feedback,age=t-time
      if(age<.65)label(text,mid+side*w*.28,297-60*age,color,Math.min(53,w*.05),side*.09)
    }
    if(m.combo>1)label(m.combo+'× COMBO',w*.16,215,'#ffdc35',Math.min(46,w*.048),-.05)
    c.restore()
  }
}

// Short synthesized sound effects. No recordings or downloads.
class Effects {
  enabled=true
  unlock(){
    if(!this.enabled||!window.AudioContext)return
    if(!this.ctx){
      const a=this.ctx=new AudioContext()
      this.buffer=a.createBuffer(1,a.sampleRate*.3,a.sampleRate)
      const data=this.buffer.getChannelData(0)
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    }
    this.ctx.resume().catch(()=>{})
  }
  sound(kind){
    if(!this.ctx||!this.enabled)return
    const a=this.ctx,t=a.currentTime
    function burst(hz,end,volume,dur,noise=false){
      const g=a.createGain(),src=noise?a.createBufferSource():a.createOscillator()
      let band=src
      if(noise){
        src.buffer=this.buffer
        band=a.createBiquadFilter();band.type='bandpass';src.connect(band)
      }
      band.frequency.setValueAtTime(hz,t)
      band.frequency.exponentialRampToValueAtTime(end,t+dur)
      g.gain.setValueAtTime(.0001,t)
      g.gain.exponentialRampToValueAtTime(volume,t+.007)
      g.gain.exponentialRampToValueAtTime(.0001,t+dur)
      band.connect(g).connect(a.destination);src.start(t);src.stop(t+dur)
    }
    const play=burst.bind(this)
    if(kind==='bell'){
      for(const hz of [788,1289,1750,2470])play(hz,hz*.998,.095,1.3)
    }else if(kind==='swing'||kind==='dodge'||kind==='miss')play(560,1800,.33,.24,true)
    else if(kind==='tick')play(950,900,.07,.09)
    else if(kind==='guard'||kind==='blocked')play(900,190,.73,.18,true)
    else if(['hit','damage','counter'].includes(kind)){
      play(185,39,.42,.23);play(1400,80,.85,.25,true)
    }
  }
}

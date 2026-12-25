// Durations are in seconds of match time. Rendering and contact share the same clock.
const MOVES = {
  jab:      {contact:.123, total:.355, load:.56, flight:.20, recover:.32, power:4, cost:9},
  hook:     {contact:.238, total:.55, load:.69, flight:.25, recover:.43, power:6, cost:13},
  uppercut: {contact:.253, total:.59,  load:.73, flight:.23, recover:.45, power:7, cost:15}
}

class Match {
  constructor(difficulty,emit,random=Math.random){
    this.level=difficulty
    this.emit=emit
    this.random=random
    this.time=0
    this.round=1
    this.hp=this.enemy=100
    this.stats={hits:0,defenses:0,best:0,misses:0}
    this.resetRound()
  }
  resetRound(){
    this.remaining=60
    this.streak=this.combo=this.sinceBlock=this.repeats=0
    this.lastSide=this.lastType=null
    this.lastPunch=this.lastHit=-10
    this.lastContact=-10
    this.gloves=[-10,-10]
    this.windup=[0,0]
    this.technique=['jab','jab']
    this.results=[null,null]
    this.pending=[]
    this.guardFrom=this.guardUntil=this.counterUntil=this.hurtUntil=0
    this.evadeStart=this.evadeUntil=this.exposedUntil=0
    this.evadeReady=this.time+.85
    this.nextAttack=this.time+(this.round===1?1.75:1.3)
    this.attack=null
    this.deck=[]
    this.resetDefense()
  }
  resetDefense(){
    this.lastLean=-10
    this.lean=0
    this.block=false
  }
  next(){
    this.round++
    this.hp=Math.min(100,this.hp+15)
    this.enemy=Math.min(100,this.enemy+15)
    this.resetRound()
  }
  get guarding(){return this.time>=this.guardFrom&&this.time<this.guardUntil}
  get counter(){return this.time<this.counterUntil}
  get evading(){return this.time<this.evadeUntil}
  get exposed(){return !this.evading&&this.time<this.exposedUntil}
  punch(i,type='jab'){
    const t=this.time,move=MOVES[type]
    if(this.finished||t-this.lastPunch<.18||t-this.gloves[i]<MOVES[this.technique[i]].total+this.windup[i])return
    this.block=false
    this.repeats=type===this.lastType&&t-this.lastPunch<2.5?this.repeats+1:0
    this.lastType=type
    this.lastPunch=this.gloves[i]=t
    this.technique[i]=type
    // Even the fastest combination needs room to clear the center line.
    // Start the new arm immediately, stretching just its approach if needed.
    this.windup[i]=Math.max(0,this.lastContact+.16-(t+move.contact))
    this.lastContact=t+move.contact+this.windup[i]
    this.results[i]=null
    this.emit('swing',i)
    // Decide whether to move before contact, allowing room for the slip itself.
    const risk=[.11,.21,.31][this.level]+.15*Math.min(this.repeats,3)+(i===this.lastSide ? .08 : 0)
    if(!this.attack&&!this.counter&&!this.guarding&&t>=this.hurtUntil&&
       t>=this.evadeReady&&this.nextAttack-t>.52&&this.random()<risk){
      this.evadeStart=t
      this.evadeUntil=t+move.contact+.29
      this.exposedUntil=this.evadeUntil+.55
      this.evadeReady=t+3.5-this.level*.6
      this.evadeSide=i===0?1:-1
      this.guardUntil=0
      this.streak=this.sinceBlock=this.repeats=0
    }
    this.pending.push({i,type,at:this.lastContact})
  }
  connect({i,type}){
    const t=this.time
    if(this.evading){
      this.results[i]='miss'
      this.stats.misses++
      this.combo=0
      this.emit('miss',i)
      return
    }
    if(this.guarding){
      this.results[i]='block'
      this.emit('blocked',i)
      this.combo=0
      return
    }
    // A committed attacking glove can trade with the player's punch.
    this.results[i]='hit'
    const alternating=this.lastSide!==i
    this.streak=alternating?1:this.streak+1
    this.combo=t-this.lastHit<1.45&&alternating?this.combo+1:1
    const damage=MOVES[type].power+(this.counter?6:this.exposed?2:0)+(this.combo>=3?2:0)+(this.level===0?1:0)
    this.enemy=Math.max(0,this.enemy-damage)
    this.stats.hits++
    this.stats.best=Math.max(this.combo,this.stats.best)
    this.lastSide=i
    this.lastHit=t
    this.hurtUntil=t+.205
    this.emit(this.counter?'counter':'hit',i,damage)
    this.counterUntil=this.exposedUntil=0
    this.sinceBlock++
    if(!this.attack&&(this.streak>=2||this.sinceBlock>=4-this.level)){
      this.sinceBlock=this.streak=0
      this.guardFrom=t+.09
      this.guardUntil=t+.80+.13*this.level
    }
    if(this.enemy<=0)this.end('KO')
  }
  beginAttack(){
    // Shuffle a set of three so every match has all three techniques.
    if(!this.deck.length)this.deck=['jab','hook','uppercut']
    const type=this.deck.splice(Math.floor(this.random()*this.deck.length),1)[0]
    const move=MOVES[type]
    const load=move.load*([1.27,1,.81][this.level]-.045*(this.round-1))
    const impact=this.time+load+move.flight
    this.attack={type,side:this.random()<.5?-1:1,start:this.time,impact,
      release:this.time+load,end:impact+move.recover,landed:false}
    this.guardUntil=this.exposedUntil=0
  }
  resolveAttack(a){
    a.landed=true
    const {side,type}=a,t=this.time
    this.combo=this.sinceBlock=0
    // Allow a short return-to-center buffer for either lateral slip.
    const avoided=t-this.lastLean<=.21
    if(avoided){
      this.counterUntil=t+1.38
      this.emit('dodge',side)
    }else{
      const base=MOVES[type].cost+this.level*2+this.round-1
      const loss=this.block?Math.ceil(base*.18):base
      this.hp=Math.max(0,this.hp-loss)
      this.emit(this.block?'guard':'damage',side,loss)
    }
    if(this.block||avoided)this.stats.defenses++
    const gap=1.64-.29*this.level-.12*(this.round-1)+this.random()*.8
    this.nextAttack=Math.max(t+gap,this.counterUntil+.08)
    if(this.hp<=0)this.end('KO')
  }
  tick(dt,lean,guard){
    if(this.finished)return
    this.time+=dt
    const t=this.time
    this.remaining=Math.max(0,this.remaining-dt)
    this.lean=lean
    if(lean===-1||lean===1)this.lastLean=t
    this.block=guard&&t-this.lastPunch>.31
    if(t-this.lastHit>1.45)this.combo=0
    if(!this.attack&&t>=this.nextAttack&&!this.evading)this.beginAttack()
    // Resolve in contact order even when a dropped frame spans both impacts.
    const a=this.attack
    while(this.pending.length&&this.pending[0].at<=t){
      if(a&&!a.landed&&a.impact<this.pending[0].at)this.resolveAttack(a)
      if(this.finished)return
      this.connect(this.pending.shift())
      if(this.finished)return
    }
    if(a&&!a.landed&&t>=a.impact)this.resolveAttack(a)
    if(this.finished)return
    if(a&&t>=a.end)this.attack=null
    if(this.remaining===0){
      this.attack=null
      this.pending=[]
      if(this.round===3)this.end('Decision')
      else this.emit('rest')
    }
  }
  end(reason){
    this.finished=reason
    this.emit('finish')
  }
}

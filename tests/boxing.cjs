const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const assert=require('node:assert/strict')
const {BoxerMotion,Match,MOVES,playerPose}=new Function(
  ['tracking','match','motion'].map(name=>readFileSync(join(__dirname,'..',name+'.js'),'utf8')).join('\n')+
  ';return {BoxerMotion,Match,MOVES,playerPose}')()

// Wrist and elbow offsets from the chest, in shoulder widths. Exercise
// the production calibration, hand mapping and classifier together.
const guard=[.36,-.4,.78,.6,.5,.37]
function setup(side,step,swap=false){
  const motion=new BoxerMotion(),p=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:1}))
  let t=0
  const shots=[]
  motion.swap=swap
  p[0].y=.26
  function frame(arm,cal=false,other=guard,block=false){
    for(let i=0;i<2;i++){
      const [x,y,z,ex,ey,ez]=i===side?arm:other,d=i===0?1:-1
      p[11+i]={x:.5+d*.14,y:.5,z:0}
      p[13+i]={x:.5+ex*d*.28,y:.5+ey*.28/.75,z:-ez*.28}
      p[15+i]={x:.5+x*d*.28,y:.5+y*.28/.75,z:-z*.28}
    }
    const g=motion.read(p,.75,t+=step,cal,null,block)
    shots.push(...g.shots)
    return g
  }
  for(let n=0;n<Math.ceil(1200/step);n++)frame(guard,true)
  for(let n=0;n<Math.ceil(600/step);n++)frame(guard)
  function move(from,to,ms=155){
    const count=Math.max(1,Math.round(ms/step))
    for(let n=1;n<=count;n++)frame(from.map((v,j)=>v+(to[j]-v)*n/count))
  }
  return {shots,move,frame}
}

const shortJab=[.3,-.33,.98,.43,.06,.49]
const tightHook=[.13,-.29,.91,.68,-.12,.42]
const swings=[
  ['jab','short depth with arm extension',guard,shortJab],
  ['jab','straight arm across center',guard,[-.06,-.25,1.17,.24,-.09,.6]],
  ['jab','forward with little depth estimate',guard,[.31,-.23,.87,.4,-.1,.45]],
  ['jab','foreshortened arm with flat depth',guard,[.32,-.31,.78,.4,-.12,.37]],
  ['jab','jab with noisy elbow',guard,[.32,-.38,1.10,.6,.51,.37]],
  ['hook','compact from guard, elbow out',guard,tightHook],
  ['hook','sweep ending on same side',[.65,-.2,.84,.81,.1,.4],[.39,-.27,.98,.73,-.05,.37]],
  ['hook','deep arc',[.76,-.28,1.14,.8,0,.44],[.08,-.23,1.45,.68,-.09,.68]],
  ['hook','high diagonal',[.59,-.12,.88,.76,.02,.42],[.18,-.4,1.02,.63,-.14,.51]],
  ['uppercut','rise from below',[.36,.3,.68,.47,.67,.3],[.17,-.35,.9,.44,.2,.43]]
]
let cases=0,failures=[]
for(const [type,label,start,end] of swings)for(const step of [25,50,85,130])for(const i of [0,1])for(const swap of [true,false]){
  const {shots,move}=setup(i,step,swap)
  move(guard,start)
  move(start,end)
  move(end,end,50)
  move(end,guard)
  move(guard,guard,480)
  if(shots.length!==1||shots[0].type!==type||shots[0].side!==(i^Number(swap)))failures.push([label,step,shots.map(s=>s.type).join('+')])
  cases++
}
console.log(cases,'swing cases,',failures.length,'failed',Array.from(new Set(failures.map(f=>f.join(' ')))))
assert.equal(failures.length,0)

// Held fists never repeat. Returning to guard permits the next punch.
for(const end of [shortJab,tightHook]){
  const {shots,move}=setup(0,35)
  for(let k=1;k<=3;k++){
    move(guard,end)
    move(end,end,1100)
    move(end,guard)
    move(guard,guard,120)
    assert.equal(shots.length,k)
  }
}
{
  const {frame,shots}=setup(1,35)
  for(let n=0;n<90;n++){
    const jitter=guard.map((v,k)=>v+.036*Math.sin(n*.7+k))
    frame(jitter)
  }
  for(let i=0;i<10;i++)frame(shortJab,false,shortJab)
  for(let i=0;i<10;i++)frame(tightHook,false,guard,true)
  assert.deepEqual(shots,[])
}

const target={x:-.26,y:.09,z:.32,flare:.3}
for(const type of Object.keys(MOVES)){
  const m=new Match(1,()=>{},()=>.99)
  const pose=()=>playerPose(m,0,1440,0,0,[target,target])[1]
  const start=pose().knuckle
  m.punch(1,type,target)
  assert.deepEqual(pose().knuckle,start)
  const impact=m.pending[0].at
  assert(impact<MOVES[type].contact)
  m.tick(impact-.001,0,false)
  assert.equal(m.enemy,100)
  assert(Math.abs(pose().age-MOVES[type].contact)<.002)
  m.tick(.002,0,false)
  assert.equal(m.enemy,100-MOVES[type].power)
}
for(const block of [true,false]){
  let swings=0
  const m=new Match(1,kind=>{if(kind==='swing')swings++},()=>.99)
  m.punch(0,'jab',target)
  m.tick(.245,0,false)
  m.punch(0,'jab',target)
  assert.equal(swings,1)
  m.tick(.09,0,block)
  assert.equal(swings,block?1:2)
}

for(const level of [0,1,2]){
  for(const type of Object.keys(MOVES))for(const side of [-1,1]){
    const m=new Match(level,()=>{},()=>0)
    m.deck=[type]
    m.beginAttack()
    const a=m.attack
    m.tick(a.impact-.16,0,false)
    m.tick(.161,side,false)
    assert.equal(m.hp,100)
    assert(m.counter)
    assert.equal(m.followSide,0)
    m.tick(.55,side,false)
    assert(!m.attack)
  }
  const m=new Match(level,()=>{},()=>0)
  m.tick(.01,1,false)
  m.tick(1.39,1,false)
  m.beginAttack()
  const a=m.attack
  m.tick(a.impact-m.time+.001,1,false)
  assert(m.hp<100,'holding one lean should lose to a retargeted punch')
  for(let n=1;n<=level;n++){
    const previous=m.attack
    m.tick(previous.end-m.time+.001,0,false)
    m.tick(m.nextAttack-m.time+.001,0,false)
    assert.equal(m.attack.side,-previous.side)
    assert(m.attack.release-m.attack.start>=.319)
    m.tick(m.attack.impact-m.time+.001,0,true)
  }
  assert.equal(m.followSide,0,'combination must end')
}
console.log('Guard, retraction, animation timing, follow-ups and timed slips passed')

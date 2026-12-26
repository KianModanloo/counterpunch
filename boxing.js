'use strict'
const $=selector=>document.querySelector(selector)
const camera=new Camera(),scene=new Ring($('#ring')),audio=new Effects()
const strikes={KeyJ:[0,'jab'],KeyK:[1,'jab'],KeyU:[0,'hook'],KeyI:[1,'hook'],KeyN:[0,'uppercut'],KeyM:[1,'uppercut']}
const pressed=new Set(),keys=['KeyA','KeyD','Space',...Object.keys(strikes)]
let strikeUntil=0
function flipCamera(swap){
  camera.motion.swap=swap
  $('.preview').classList.toggle('flipped',swap)
  $('#swap').setAttribute('aria-pressed',String(swap))
}
try{flipCamera(localStorage.getItem('boxingSwap')==='true')}catch{}
let mode='webcam',phase='menu',match=new Match(1,event),gesture={},count=0,rest=0
let last=performance.now(),clock=0,opened=0,received=false,pausedFrom,readyTime=0
const isCam=()=>mode==='webcam'
const live=()=>phase==='fight'||phase==='countdown'||phase==='rest'
function text(s,v){const e=$(s);if(e.textContent!==String(v))e.textContent=v}
function hud(){
  for(const [k,hp] of [['blue',match.hp],['red',match.enemy]]){
    text(k==='blue'?'#myHP':'#hisHP',hp)
    const w=hp+'%'
    if($('#'+k).style.width!==w)$('#'+k).style.width=w
  }
  text('#round','ROUND '+match.round+' / 3')
  const t=Math.ceil(match.remaining)
  text('#clock',Math.floor(t/60)+':'+String(t%60).padStart(2,'0'))
  $('#clock').style.color=t<11?'#ff6663':'white'
}
function msg(title,sub=''){
  $('#message').hidden=!title
  text('#message b',title||'')
  text('#message span',sub)
}
function resetInput(){
  pressed.clear()
  match.buffer=null
  gesture={}
  for(const b of document.querySelectorAll('#touch button'))b.classList.remove('down')
}
const setupPhase=()=>['loading','align','ready'].includes(phase)
let testUntil=0
function setMode(next){
  if(phase!=='menu'&&!setupPhase())return
  if(next===mode&&setupPhase())return
  mode=next
  $('#webcam').setAttribute('aria-pressed',isCam())
  $('#keyboard').setAttribute('aria-pressed',!isCam())
  if(isCam())openCamera()
  else menu()
}
function state(next){
  phase=next
  const setup=setupPhase(),idle=phase==='menu'||setup,overlay=phase==='paused'||phase==='finish'
  $('.preview').classList.toggle('setupView',setup)
  $('#stage').classList.toggle('setting',setup)
  $('#calibration').hidden=!setup
  $('#setup').hidden=!idle
  $('#live').hidden=idle||overlay
  $('#touch').hidden=isCam()||idle||overlay
  $('#curtain').hidden=!overlay
  $('#pauseBtn').hidden=!live()
  $('#adjust').hidden=!setup||phase==='loading'
  $('#center').hidden=phase!=='ready'
  $('#stability').hidden=phase==='ready'
  $('#checks').hidden=phase!=='ready'
  $('#start').disabled=setup&&phase!=='ready'
  text('#start span',phase==='loading'?'Connecting…':phase==='align'?'Calibrating…':
    phase==='menu'&&isCam()?'Open camera':'Start fight')
  $('#strike').hidden=true
  strikeUntil=0
  $('#error').hidden=true
  if(!live())resetInput()
  msg('')
  hud()
}
function menu(){
  camera.stop()
  scene.clear()
  match=new Match($('#difficulty').selectedIndex,event)
  state('menu')
}
function fail(e){
  console.error(e)
  menu()
  const why=({NotAllowedError:'Allow camera access in your browser, then try again.',NotFoundError:'No camera detected.',
    NotReadableError:'Camera busy. Turn off the webcam in any other tabs first.'})[e.name]||
    'Could not start tracking. Try Chrome with WebGL enabled.'
  text('#error',why+' You can also select Keyboard to play.')
  $('#error').hidden=false
}
function setupText(title,description,progress=0){
  text('#calLabel',phase==='ready'?'CAMERA READY':'CAMERA SETUP')
  text('#calTitle',title)
  text('#calHint',description)
  $('#stability div').style.width=Math.round(100*Math.min(1,progress))+'%'
}
function openCamera(){
  state('loading')
  setupText('Camera access','Allow camera access to calibrate your stance.')
  opened=performance.now();received=false
  camera.open(onPose,fail)
}
function calibrate(){
  camera.motion.reset()
  state('align')
  setupText('Set your guard','Stand back so your head, elbows and waist are visible.')
}
function ready(){
  testUntil=0
  state('ready')
  setupText('Test your moves',camera.handFailed?
    'Finger tracking is unavailable. Hold both fists together to block.':
    'Try a punch or open both palms to block. Start when you’re ready.')
  text('#testMove','Guard')
}
function begin(){
  audio.unlock()
  if(isCam()&&(phase==='menu'||!camera.motion.ref)){openCamera();return}
  scene.clear()
  match=new Match($('#difficulty').selectedIndex,event)
  if(isCam()&&!camera.stream){
    // A rematch reopens the camera with the original app calibration.
    state('reconnect')
    msg('Camera setup','Waiting for the camera')
    opened=performance.now();received=false
    camera.open(onPose,fail)
  }else if(isCam()&&performance.now()-camera.motion.lastSeen>500)waitForPlayer()
  else countdown()
}
function waitForPlayer(){
  camera.motion.clearMovement()
  match.resetDefense()
  state('return')
  msg('Hands up','Return to guard to continue')
  text('#feed','Waiting for you to return')
}
function onPose(p,ratio,world){
  if(phase==='loading'||phase==='reconnect'){
    received=true
    if(phase==='reconnect')waitForPlayer()
    else if(camera.motion.ref)ready()
    else calibrate()
  }
  if(!['align','ready','return','countdown','fight','rest'].includes(phase))return
  const now=performance.now()
  const palms=camera.blocking(now)
  gesture=camera.motion.read(p,ratio,now,phase==='align',world,palms)
  if(phase==='align'){
    const start=camera.motion.guardFrames[0]?.t??now
    if(!gesture.seen)setupText('Step into view','Stand back so your head, elbows and waist are visible.')
    else if(!gesture.guard||palms)setupText('Set your guard','Hold both fists beside your cheeks and face the camera.')
    else setupText('Hold steady','Learning your standing position and wrist height.',(now-start)/750)
    if(gesture.ready&&(camera.handReady||camera.handFailed))ready()
  }else if(phase==='ready'){
    const shot=gesture.shots[0]
    if(shot){
      text('#testMove',(shot.side?'Right ':'Left ')+shot.type)
      testUntil=now+720
    }else if(gesture.block||!gesture.seen||now>testUntil){
      text('#testMove',!gesture.seen?'Step into view':gesture.block?'Blocking':
        gesture.lean?(gesture.lean<0?'Slip left':'Slip right'):gesture.guard?'Guard':'Tracking')
      testUntil=0
    }
  }else if(phase==='return'){
    if(gesture.seen&&gesture.guard)countdown()
  }else if(phase==='fight'){
    for(const shot of gesture.shots)match.punch(shot.side,shot.type,gesture.wrists[shot.side])
  }
}
function countdown(){
  if(isCam())camera.motion.clearMovement()
  state('countdown')
  count=3
  audio.sound('tick')
  readyTime=performance.now()
  msg('3','Get ready')
  text('#feed',isCam()?'Tracking your movements':'Keyboard controls active')
}
function pause(){
  if(!live())return
  pausedFrom=phase
  state('paused')
  text('#label','ROUND '+match.round)
  text('#headline','Paused')
  text('#detail',isCam()?'Raise your fists after resuming to return to the ring.':'Resume when you’re ready.')
  text('#again','Resume')
  $('.stats').hidden=true
}
function resume(){
  audio.unlock()
  if(phase==='finish')begin()
  else if(phase==='paused'){
    if(pausedFrom==='rest')state('rest')
    else if(isCam())waitForPlayer()
    else countdown()
  }
}
function event(kind,i,damage){
  audio.sound(kind)
  scene.effect(kind,i,damage,match.time)
  if(kind==='swing'){
    strikeUntil=match.time+.88
    $('#strike').hidden=false
    $('#strike').classList.toggle('right',i===1)
    text('#strike',(i?'Right ':'Left ')+match.technique[i])
  }
  if(kind==='rest'){
    state('rest')
    audio.sound('bell')
    rest=5
    text('#feed','Both fighters recover up to 15 HP.')
  }
  if(kind==='finish'){
    audio.sound('bell')
    state('finish')
    const win=match.hp>match.enemy
    text('#label',(match.finished==='KO'?'KNOCKOUT':'DECISION')+' • ROUND '+match.round)
    text('#headline',match.hp===match.enemy?'Draw':win?'You win!':'Blaze wins')
    text('#detail',win?'You beat Blaze on '+$('#difficulty').value+'.':match.hp===match.enemy?'Even on health after three rounds.':'Blaze takes the match.')
    text('#again','Rematch')
    $('.stats').hidden=false
    text('#hits',match.stats.hits);text('#blocks',match.stats.defenses);text('#best',match.stats.best+'×')
    camera.stop()
  }
}
function update(now,dt){
  if(phase==='loading'||phase==='reconnect'){
    if(camera.stream){
      if(phase==='loading')setupText('Getting ready','Loading local camera tracking…')
      else text('#feed','Opening your camera…')
      if(!received&&now-opened>45000)fail(new Error('Tracking startup timeout'))
    }else opened=now
  }
  if(isCam()&&(phase==='fight'||phase==='countdown')&&now-Math.max(camera.motion.lastSeen,readyTime)>1000){waitForPlayer();return}
  if(phase==='countdown'){
    const prev=Math.ceil(count)
    count-=dt
    if(count<=0){
      audio.sound('bell')
      if(isCam())camera.motion.clearMovement()
      state('fight')
      if(match.time===0)msg('Fight!')
      readyTime=now
    }else if(Math.ceil(count)!==prev){
      audio.sound('tick')
      msg(Math.ceil(count),'Get ready')
    }
  }else if(phase==='rest'){
    rest-=dt
    if(rest<=0){
      match.next()
      scene.clear()
      if(isCam())waitForPlayer()
      else countdown()
    }else msg('Round '+match.round+' complete','Next round in '+Math.ceil(rest))
  }else if(phase==='fight'){
    const left=pressed.has('KeyA'),right=pressed.has('KeyD')
    const lean=isCam()?gesture.lean||0:Number(right)-Number(left)
    const guard=isCam()?(camera.blocking(now)??gesture.block):pressed.has('Space')
    match.tick(dt,lean,guard)
    if(match.time>=strikeUntil)$('#strike').hidden=true
    if(phase!=='fight')return
    if(match.time>=.45&&!$('#message').hidden)msg('')
    text('#feed',match.lean&&match.time-match.slipStart>match.style.slip?'Return to center to slip again':
      match.lean?(match.lean===1?'Leaning right':'Leaning left'):
      match.block?'Blocking':isCam()?'Camera active':'Keyboard controls active')
  }
  hud()
}
function frame(now){
  const dt=Math.max(0,Math.min(.10,(now-last)/1000))
  last=now
  update(now,dt)
  const step=phase==='paused'?0:dt
  if(phase==='fight'||phase==='countdown')match.wrists=isCam()?gesture.wrists:null
  clock+=step
  if(phase!=='fight'&&scene.warmup<70)scene.prepare()
  if(!setupPhase())scene.draw(match,clock,step)
  requestAnimationFrame(frame)
}
function key(code,down){
  if(!down){pressed.delete(code);return}
  if(!live()||isCam()||pressed.has(code))return
  pressed.add(code)
  if(phase==='fight'&&strikes[code])match.punch(...strikes[code])
}
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return
  if(e.code==='KeyP'||e.code==='Escape'){
    if(!e.repeat){
      if(phase==='paused')resume()
      else if(live())pause()
    }
  }else if(keys.includes(e.code)&&live()&&!isCam()){
    e.preventDefault()
    if(!e.repeat)key(e.code,true)
  }
})
window.addEventListener('keyup',e=>key(e.code,false))
for(const button of document.querySelectorAll('[data-key]')){
  button.onpointerdown=e=>{
    button.setPointerCapture(e.pointerId)
    button.classList.add('down')
    key(button.dataset.key,true)
  }
  button.onlostpointercapture=()=>{button.classList.remove('down');key(button.dataset.key,false)}
  button.oncontextmenu=e=>e.preventDefault()
}
$('#start').onclick=begin
$('#webcam').onclick=()=>setMode('webcam')
$('#keyboard').onclick=()=>setMode('keyboard')
$('#pauseBtn').onclick=pause
$('#center').onclick=calibrate
$('#swap').onclick=()=>{
  flipCamera(!camera.motion.swap)
  try{localStorage.setItem('boxingSwap',String(camera.motion.swap))}catch{}
  camera.motion.clearMovement()
}
$('#leave').onclick=$('#back').onclick=menu
$('#again').onclick=resume
function tool(s,icon,desc){
  $(s+' use').setAttribute('href','#'+icon)
  $(s).setAttribute('aria-label',desc)
  $(s).title=desc
}
$('#sound').onclick=()=>{
  audio.enabled=!audio.enabled
  tool('#sound',audio.enabled?'speaker':'quiet',audio.enabled?'Mute sound':'Enable sound')
  if(audio.enabled){audio.unlock();audio.sound('tick')}
}
function wide(on){
  document.body.classList.toggle('wide',on)
  tool('#full',on?'shrink':'expand',on?'Exit fullscreen':'Fullscreen')
}
$('#full').onclick=async()=>{
  if(document.fullscreenElement){await document.exitFullscreen();return}
  if(document.body.classList.contains('wide')){wide(false);return}
  try{await document.documentElement.requestFullscreen()}catch{wide(true)}
}
document.addEventListener('fullscreenchange',()=>wide(!!document.fullscreenElement))
window.addEventListener('blur',resetInput)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
window.addEventListener('pagehide',menu)
requestAnimationFrame(frame)
openCamera()

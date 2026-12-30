import { useEffect, useRef, useState } from 'react'
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'
import { ALERTS, EYES, MOUTH, OUTLINE, baseline, evaluate, freshTimers, measure } from './monitoring'
import type { Alert, Metrics, Point, Sensitivity } from './monitoring'
import { chartPath, pushSample, reportCsv } from './analytics'
import type { Sample, SessionEvent } from './analytics'

import { displayState, previewAlerts } from './driverExperience'
import type { Mode, Preview } from './driverExperience'

function DriverAvatar({tone}:{tone:string}){
 return <div className={'avatar '+tone} aria-hidden="true">
   <div className="orbit orbit-outer"/><div className="orbit orbit-inner"/><div className="orbit orbit-core"/>
   <div className="orbit-node node-top"/><div className="orbit-node node-right"/><div className="orbit-node node-bottom"/>
   <div className="avatar-person"><div className="avatar-head"><i/><i/></div><div className="avatar-shoulders"/><div className="avatar-seat"/></div>
   <div className="target-corner tl"/><div className="target-corner tr"/><div className="target-corner bl"/><div className="target-corner br"/>
 </div>
}

type Theme = 'dark'|'light'|'system'
type MenuSection = 'scenario'|'details'|'theme'
type DetailSection = 'camera'|'measurements'|'history'|'session'
const SCENARIOS: {value:Preview;label:string}[] = [
 {value:'none',label:'Standby'}, {value:'monitoring',label:'Monitoring active'}, {value:'mouth',label:'Possible drowsiness'}, {value:'eye',label:'Extended eye closure'}, {value:'head',label:'Head-position change'}, {value:'unavailable',label:'Tracking unavailable'}
]
const DETAIL_SECTIONS: {value:DetailSection;label:string}[] = [
 {value:'camera',label:'Camera & audio'}, {value:'measurements',label:'Live measurements'}, {value:'history',label:'Signal history'}, {value:'session',label:'Session summary'}
]
const THEMES: {value:Theme;label:string}[] = [{value:'dark',label:'Dark'},{value:'light',label:'Light'},{value:'system',label:'System'}]
const THEME_KEY='safedrive-theme'
function initialTheme():Theme {
 try { const value=localStorage.getItem(THEME_KEY); if(value==='dark'||value==='light'||value==='system')return value }catch{/* unavailable storage */}
 return 'dark'
}
const UI_PREVIEW = import.meta.env.VITE_UI_PREVIEW === 'true'
const MAX_EVENTS = 5000
function sessionTiming(){return {monotonic:performance.now(),utc:new Date().toISOString()}}
const formatTime = (t: number) => `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`
function Trend({samples,field,label,end,min,max,color}:{samples:Sample[];field:keyof Metrics;label:string;end:number;min:number;max:number;color:string}) {
 const d=chartPath(samples,field,end,min,max)
 return <div className="trend"><div className="trend-title"><strong>{label}</strong><small>{min} – {max}</small></div><svg viewBox="0 0 300 80" role="img" aria-label={`${label}, recent 60 seconds`}><path d="M0 5H300M0 40H300M0 75H300" stroke="currentColor" opacity=".18" fill="none"/><path d={d} stroke={color} strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke"/></svg><div className="trend-axis"><span>−60s</span><span>Now</span></div>{!d&&<small className="hint">Waiting for tracked measurements</small>}</div>
}
const initialCounts = () => ({'Eye closure':0,'Mouth opening':0,'Head deviation':0})
function draw(canvas:HTMLCanvasElement, video:HTMLVideoElement, p:Point[]) {
  canvas.width=video.videoWidth; canvas.height=video.videoHeight
  const c=canvas.getContext('2d'); if(!c)return
  c.strokeStyle='#55e6bb';c.fillStyle='#55e6bb';c.lineWidth=Math.max(1,canvas.width/420)
  for(const group of [...EYES,MOUTH,OUTLINE]) {c.beginPath();group.forEach((i,j)=>{const q=p[i];if(q){if(j===0)c.moveTo(q.x*canvas.width,q.y*canvas.height);else c.lineTo(q.x*canvas.width,q.y*canvas.height)}});c.closePath();c.stroke()}
  for(const i of [1,13,14,33,133,362,263]) {const q=p[i];if(q){c.beginPath();c.arc(q.x*canvas.width,q.y*canvas.height,2.5,0,Math.PI*2);c.fill()}}
}
export default function App(){
 const video=useRef<HTMLVideoElement>(null), canvas=useRef<HTMLCanvasElement>(null)
 const stream=useRef<MediaStream|null>(null), detector=useRef<FaceLandmarker|null>(null), frame=useRef(0), generation=useRef(0), audio=useRef<AudioContext|null>(null)
 const calibrate=useRef(true), sound=useRef(true), overlay=useRef(true)
 const sensitivityRef=useRef<Sensitivity>('standard'), volumeRef=useRef(65), panel=useRef<HTMLElement>(null), sessionStart=useRef(''), dropped=useRef(0), totalEvents=useRef(0)
 const [sensitivity,setSensitivity]=useState<Sensitivity>('standard'), [volume,setVolume]=useState(65), [devices,setDevices]=useState<MediaDeviceInfo[]>([]), [device,setDevice]=useState(''), [history,setHistory]=useState<Sample[]>([]), [audioMessage,setAudioMessage]=useState(''), [fullMessage,setFullMessage]=useState(''), [sessionId,setSessionId]=useState('')
 const [mode,setMode]=useState<Mode>('idle'), [message,setMessage]=useState(''), [metrics,setMetrics]=useState<Metrics|null>(null), [alerts,setAlerts]=useState<Alert[]>([]), [counts,setCounts]=useState(initialCounts), [events,setEvents]=useState<SessionEvent[]>([]), [progress,setProgress]=useState(0), [engine,setEngine]=useState('Not loaded'), [seconds,setSeconds]=useState(0), [soundOn,setSoundOn]=useState(true), [showOverlay,setShowOverlay]=useState(true)
 const [view,setView]=useState<'cockpit'|'demo'>('cockpit'), [preview,setPreview]=useState<Preview>(UI_PREVIEW?'monitoring':'none'), [details,setDetails]=useState<DetailSection|null>(null)
 const [menuOpen,setMenuOpen]=useState(false), [menuSection,setMenuSection]=useState<MenuSection|null>(null), [theme,setTheme]=useState<Theme>(initialTheme)
 const nav=useRef<HTMLDivElement>(null), menuButton=useRef<HTMLButtonElement>(null), detailPanel=useRef<HTMLDivElement>(null)
 const startTime=useRef(0)
 useEffect(()=>{
  const query=window.matchMedia('(prefers-color-scheme: dark)')
  const apply=()=>{document.documentElement.dataset.theme=theme==='system'?(query.matches?'dark':'light'):theme}
  apply();try{localStorage.setItem(THEME_KEY,theme)}catch{/* storage may be blocked */}
  if(theme==='system')query.addEventListener('change',apply)
  return()=>query.removeEventListener('change',apply)
 },[theme])
 useEffect(()=>{
  if(!menuOpen)return
  const outside=(e:PointerEvent)=>{if(!nav.current?.contains(e.target as Node))setMenuOpen(false)}
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setMenuOpen(false);menuButton.current?.focus()}}
  document.addEventListener('pointerdown',outside)
  document.addEventListener('keydown',escape)
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}
 },[menuOpen])
 useEffect(()=>{if(details){detailPanel.current?.scrollIntoView({block:'nearest'});detailPanel.current?.focus({preventScroll:true})}},[details])
 function closeMenu(){setMenuOpen(false);setMenuSection(null)}
 function returnCockpit(){setDetails(null);setView('cockpit');closeMenu();panel.current?.scrollIntoView({block:'start'});menuButton.current?.focus()}
 function goHome(){setPreview(UI_PREVIEW?'monitoring':'none');returnCockpit()}
 function chooseScenario(value:Preview){setPreview(value);returnCockpit()}
 function openDetails(value:DetailSection){setDetails(value);closeMenu()}
 function changeTheme(value:Theme){setTheme(value);closeMenu();menuButton.current?.focus()}
 function toggleGroup(value:MenuSection){setMenuSection(old=>old===value?null:value)}

 function cleanup(){generation.current++;cancelAnimationFrame(frame.current);stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;detector.current?.close();detector.current=null;if(video.current)video.current.srcObject=null;const c=canvas.current;c?.getContext('2d')?.clearRect(0,0,c.width,c.height);if(audio.current){void audio.current.close().catch(()=>{});audio.current=null}}
 useEffect(()=>{let mounted=true;const list=()=>{void navigator.mediaDevices?.enumerateDevices().then(ds=>{if(mounted)setDevices(ds.filter(d=>d.kind==='videoinput'))}).catch(()=>{})};list();navigator.mediaDevices?.addEventListener('devicechange',list);return()=>{mounted=false;navigator.mediaDevices?.removeEventListener('devicechange',list)}},[])
 useEffect(()=>{const hide=()=>{if(document.hidden){cleanup();setMode('idle');setAlerts([]);setMetrics(null);setMessage('Session stopped when the tab became hidden.')}};document.addEventListener('visibilitychange',hide);return()=>{document.removeEventListener('visibilitychange',hide);cleanup()}},[])
 function stop(){cleanup();setMode('idle');setAlerts([]);setMetrics(null);setProgress(0);setMessage('Camera stopped. Session summary retained.')}
 function tone(a:AudioContext){const o=a.createOscillator(),g=a.createGain();o.frequency.value=740;g.gain.setValueAtTime(Math.max(.001,.18*volumeRef.current/100),a.currentTime);g.gain.exponentialRampToValueAtTime(.0001,a.currentTime+.28);o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+.29);o.onended=()=>{o.disconnect();g.disconnect()}}
 function beep(){const a=audio.current;if(!sound.current||volumeRef.current===0||!a||a.state!=='running')return;tone(a)}
 async function testSound(){if(volumeRef.current===0){setAudioMessage('Increase volume to test audio.');return}let temporary:AudioContext|null=null;try{const a=audio.current??(temporary=new AudioContext());await a.resume();tone(a);setAudioMessage('Test tone played at the selected volume.');if(temporary){const ctx=temporary;window.setTimeout(()=>{void ctx.close().catch(()=>{})},450)}}catch{if(temporary)void temporary.close().catch(()=>{});setAudioMessage('Audio unavailable. Check browser permissions and device volume.')}}
 async function fullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else if(panel.current?.requestFullscreen)await panel.current.requestFullscreen();else{setFullMessage('Fullscreen is unavailable on this browser.');return}setFullMessage('')}catch{setFullMessage('Fullscreen is unavailable.')}}
 function download(){const csv=reportCsv([...events].reverse(),counts,seconds,sessionId,dropped.current);const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`safedrive-session-${sessionId.slice(0,10)}.csv`;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000)}
 async function start(){
  setPreview('none');setDetails(null);closeMenu();cleanup();const id=generation.current; const active=()=>generation.current===id
  setMode('loading');setMessage('Requesting camera and loading the local AI model…');setAlerts([]);setMetrics(null);setProgress(0);setEngine('Loading');setCounts(initialCounts());setEvents([]);setSeconds(0);setHistory([]);setSessionId('');totalEvents.current=0;dropped.current=0;calibrate.current=true
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera access needs HTTPS or localhost and a supported browser.')
   try{audio.current=new AudioContext();void audio.current.resume().catch(()=>{})}catch{/* visual alerts remain available */}
   const s=await navigator.mediaDevices.getUserMedia({video:{...(device?{deviceId:{exact:device}}:{facingMode:'user'}),width:{ideal:640},height:{ideal:480}},audio:false})
   if(!active()){s.getTracks().forEach(t=>t.stop());return}stream.current=s
   void navigator.mediaDevices.enumerateDevices().then(ds=>{if(active())setDevices(ds.filter(d=>d.kind==='videoinput'))}).catch(()=>{})
   const v=video.current!;v.srcObject=s;await v.play();if(!active())return
   s.getVideoTracks().forEach(t=>t.addEventListener('ended',()=>{if(active()){stop();setMessage('Camera disconnected.')}}))
   const base=import.meta.env.BASE_URL
   const files=await FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`);if(!active())return
   const options={runningMode:'VIDEO' as const,numFaces:1,minFaceDetectionConfidence:.6,minFacePresenceConfidence:.6,minTrackingConfidence:.6}
   let model:FaceLandmarker;let backend='GPU'
   try{model=await FaceLandmarker.createFromOptions(files,{...options,baseOptions:{modelAssetPath:`${base}models/face_landmarker.task`,delegate:'GPU'}})}catch{if(!active())return;backend='CPU';model=await FaceLandmarker.createFromOptions(files,{...options,baseOptions:{modelAssetPath:`${base}models/face_landmarker.task`,delegate:'CPU'}})}
   if(!active()){model.close();return}detector.current=model;setEngine(backend);const timing=sessionTiming();startTime.current=timing.monotonic;sessionStart.current=timing.utc;setSessionId(sessionStart.current);setMode('calibrating');setMessage('Look straight at the camera, eyes open, mouth relaxed.')
   let last=0,lastVideo=-1,calStart=0, samples:Metrics[]=[], ref:Metrics|null=null,timers=freshTimers(), previous:Alert[]=[], lastBeep=-Infinity, lastSample=-Infinity, priorSensitivity=sensitivityRef.current
   const tick=(now:number)=>{
    if(!active())return
    frame.current=requestAnimationFrame(tick)
    if(now-last<80||v.readyState<2||v.currentTime===lastVideo)return
    if(now-last>450){timers=freshTimers();previous=[];if(!ref){samples=[];calStart=0}}
    last=now;lastVideo=v.currentTime;setSeconds(Math.floor((now-startTime.current)/1000))
    try{
     if(calibrate.current){ref=null;samples=[];calStart=0;timers=freshTimers();previous=[];calibrate.current=false;setProgress(0)}
     const points=model.detectForVideo(v,now).faceLandmarks[0]
     const m=points?measure(points,v.videoWidth,v.videoHeight):null
     const c=canvas.current!;if(points&&m&&overlay.current)draw(c,v,points);else c.getContext('2d')?.clearRect(0,0,c.width,c.height)
     setMetrics(m)
     if(now-lastSample>=500){lastSample=now;const sample={t:(now-startTime.current)/1000,metrics:m};setHistory(old=>pushSample(old,sample))}
     if(!m){setMode('no-face');setMessage('Face not tracked. No monitoring decision available.');setAlerts([]);timers=freshTimers();previous=[];if(!ref){samples=[];calStart=0;setProgress(0)}return}
     if(!ref){setMode('calibrating');setAlerts([]);setMessage('Look straight ahead with eyes open and mouth relaxed.');if(!calStart)calStart=now;samples.push(m);setProgress(Math.min(100,Math.round((now-calStart)/3000*100)));if(now-calStart>=3000){ref=baseline(samples);if(!ref){samples=[];calStart=0;setProgress(0);setMessage('Calibration needs open eyes and a relaxed mouth. Retrying.')}}return}
     if(priorSensitivity!==sensitivityRef.current){timers=freshTimers();priorSensitivity=sensitivityRef.current}
     const result=evaluate(m,ref,timers,now,sensitivityRef.current);timers=result.timers;setAlerts(result.alerts);setMode('monitoring');setMessage(result.alerts.length?'Sustained indicator detected.': 'Face tracked. No sustained indicator detected.')
     const added=result.alerts.filter(a=>!previous.includes(a));previous=result.alerts
     if(added.length){setMenuOpen(false);setMenuSection(null);setDetails(null);panel.current?.scrollIntoView({block:'start'});setCounts(old=>{const n={...old};added.forEach(a=>n[a]++);return n});const entries=added.map(name=>({time:new Date().toISOString(),elapsed:Math.floor((now-startTime.current)/1000),name,sensitivity:sensitivityRef.current}));totalEvents.current+=entries.length;dropped.current=Math.max(0,totalEvents.current-MAX_EVENTS);setEvents(old=>[...entries,...old].slice(0,MAX_EVENTS))}
     if(result.alerts.length&&now-lastBeep>1500){beep();lastBeep=now}
    }catch(e){cleanup();setMode('error');setAlerts([]);setMetrics(null);setMessage(e instanceof Error?e.message:'Detection failed. Try restarting.')}
   };frame.current=requestAnimationFrame(tick)
  }catch(e){if(!active())return;cleanup();setEngine('Unavailable');setMode('error');setMessage(e instanceof Error?e.message:'Unable to start the camera or model.')}
 }

 const running=mode!=='idle'&&mode!=='error'
 const simulated=!running&&preview!=='none'
 const previewAlert=previewAlerts[preview]
 const displayMode:Mode=simulated?(preview==='unavailable'?'no-face':'monitoring'):mode
 const displayAlerts:Alert[]=simulated?(previewAlert?[previewAlert]:[]):alerts
 const state=displayState(displayMode,displayAlerts)
 return <main className="shell">
 <section className="console" ref={panel}>
  <header className="console-header">
   <div className="brand"><div className="navigation" ref={nav}>
    <button className="nav-toggle" ref={menuButton} aria-label={menuOpen?'Close navigation':'Open navigation'} title="Navigation" aria-expanded={menuOpen} aria-controls={menuOpen?'navigation-menu':undefined} onClick={()=>{if(menuOpen)closeMenu();else{setMenuSection(null);setMenuOpen(true)}}}><span className="brand-symbol" aria-hidden="true"><i/><i/><i/></span></button>
    {menuOpen&&<nav id="navigation-menu" className="navigation-menu" aria-label="SafeDrive navigation">
     <div className="nav-heading"><strong>Navigation</strong><button className="nav-close" aria-label="Close menu" onClick={()=>{closeMenu();menuButton.current?.focus()}}>×</button></div>
     <button className="nav-row" onClick={goHome}><span>Home</span><span aria-hidden="true">›</span></button>
     <button className="nav-row" aria-expanded={menuSection==='scenario'} aria-controls={menuSection==='scenario'?'scenario-options':undefined} onClick={()=>toggleGroup('scenario')}><span>Preview a scenario</span><span className="nav-chevron" aria-hidden="true">{menuSection==='scenario'?'−':'+'}</span></button>
     {menuSection==='scenario'&&<div id="scenario-options" className="nav-options">{running?<p className="nav-note">Stop the camera test before previewing scenarios.</p>:SCENARIOS.map(item=><button key={item.value} aria-pressed={preview===item.value} onClick={()=>chooseScenario(item.value)}><span>{item.label}</span>{preview===item.value&&<span aria-hidden="true">✓</span>}</button>)}</div>}
     <button className="nav-row" aria-expanded={menuSection==='details'} aria-controls={menuSection==='details'?'detail-options':undefined} onClick={()=>toggleGroup('details')}><span>Details</span><span className="nav-chevron" aria-hidden="true">{menuSection==='details'?'−':'+'}</span></button>
     {menuSection==='details'&&<div className="nav-options" id="detail-options">{DETAIL_SECTIONS.map(item=><button key={item.value} aria-pressed={details===item.value} onClick={()=>openDetails(item.value)}><span>{item.label}</span>{details===item.value&&<span aria-hidden="true">✓</span>}</button>)}</div>}
     <button className="nav-row" aria-expanded={menuSection==='theme'} aria-controls={menuSection==='theme'?'theme-options':undefined} onClick={()=>toggleGroup('theme')}><span>Theme</span><span className="nav-value">{THEMES.find(item=>item.value===theme)?.label}<span aria-hidden="true">{menuSection==='theme'?'−':'+'}</span></span></button>
     {menuSection==='theme'&&<div className="nav-options" id="theme-options">{THEMES.map(item=><button key={item.value} aria-pressed={theme===item.value} onClick={()=>changeTheme(item.value)}><span>{item.label}</span>{theme===item.value&&<span aria-hidden="true">✓</span>}</button>)}</div>}
     <a className="nav-row" href="https://github.com/wanipranav/Safe-Drive/issues/new" target="_blank" rel="noopener noreferrer" onClick={closeMenu}><span>Feedback</span><span aria-hidden="true">↗</span></a>
     <a className="nav-row" href="https://github.com/wanipranav/Safe-Drive" target="_blank" rel="noopener noreferrer" onClick={closeMenu}><span>Source code</span><span aria-hidden="true">↗</span></a>
    </nav>}
   </div><div><strong>SafeDrive<span> AI</span></strong><small>DRIVER ASSIST CONCEPT</small></div></div>
   <div className="view-switch" aria-label="Display mode"><button aria-pressed={view==='cockpit'} onClick={()=>{setView('cockpit');setDetails(null)}}>Cockpit</button><button aria-pressed={view==='demo'} onClick={()=>{setView('demo');setDetails(null)}}>Camera demo</button></div>
   <div className="header-right"><span className="privacy"><i/> On-device</span><button className="icon-button" onClick={()=>void fullscreen()} aria-label="Toggle fullscreen" title="Toggle fullscreen">⛶</button></div>
  </header>
  <div className={'cockpit-stage '+state.tone+(view==='demo'?' camera-mode':'')}>
   <div className="stage-top"><span className="eyebrow">DRIVER MONITORING</span><span className="state-indicator"><i/>{simulated?'SIMULATED':running?'LIVE SESSION':'STANDBY'}</span></div>
   <div className="stage-body">
    <div className="driver-visual">
     <DriverAvatar tone={state.tone}/>
     <div className={'viewport '+(view==='demo'?'visible':'concealed')} aria-hidden={view!=='demo'}>
      <video ref={video} muted playsInline autoPlay/><canvas ref={canvas}/>
      {!running&&<div className="placeholder"><span className="camera-glyph" aria-hidden="true"/><strong>Camera off</strong><small>{UI_PREVIEW?'Camera demo layout':'Start a stationary test to see your feed.'}</small></div>}
      {mode==='loading'&&<div className="placeholder"><strong>Connecting camera…</strong></div>}
     </div>
     <span className="sensor-label"><i/>{view==='demo'?'CAMERA PREVIEW': 'DRIVER PRESENCE'}</span>
    </div>
    <div className="driver-status" role="status" aria-live="polite">
     <div className="status-kicker"><i/> {displayMode==='monitoring'?'VISION ENGINE':displayMode==='no-face'?'SENSOR STATUS':'SYSTEM STATUS'}</div>
     <h1>{state.title}</h1><p>{UI_PREVIEW&&displayMode==='idle'?'Choose a scenario from the navigation menu.':state.description}</p>
     {displayMode==='calibrating'&&<progress max={100} value={progress} aria-label="Calibration progress"/>}
     {mode==='error'&&!simulated&&<p className="error-detail">{message}</p>}
     {mode==='idle'&&!simulated&&message&&<p className="hint">{message}</p>}
     <div className="micro-status"><span><i className={displayMode==='monitoring'?'dot-on':''}/> {simulated?'Preview only':mode==='monitoring'?'Face tracked':mode==='no-face'?'Face not tracked':mode==='calibrating'?'Finding baseline':mode==='loading'?'Initializing':'Camera inactive'}</span><span><i/> {view==='cockpit'?'Feed hidden':'Feed visible'}</span></div>
    </div>
   </div>
   {state.warning&&<div className={'alert-veil '+state.tone}>
    <div className="alert-pop" role="alert">
     <div className="alert-icon" aria-hidden="true">!</div><div className="alert-label">{simulated?'SIMULATED WARNING':state.tone==='red'?'ATTENTION REQUIRED':'ATTENTION ADVISORY'}</div>
     <h2>{state.title}</h2><p>{state.description}</p>
     <div className="alert-indicators">{displayAlerts.join(' · ')}</div>
    </div>
   </div>}
   <div className="stage-bottom"><span><i className={running?'dot-on':''}/>{mode==='loading'?'Connecting camera':running?'Camera connected': 'Camera off'}</span><span className="session-time">{simulated?'SIMULATION':formatTime(seconds)}</span><span>Prototype · Stationary use</span></div>
  </div>
  {!UI_PREVIEW&&<div className="console-controls">
   <div className="session-buttons"><button className="primary" disabled={running} onClick={()=>void start()}><span aria-hidden="true">▶</span> Start camera test</button>{running&&<button onClick={stop}>Stop camera</button>}{running&&<button disabled={mode==='loading'} onClick={()=>{calibrate.current=true}}>Recalibrate</button>}</div>
  </div>}
  {fullMessage&&<p className="hint" role="status">{fullMessage}</p>}
 <div id="details" hidden={!details} className="detail-area" ref={detailPanel} tabIndex={-1}>
  <header className="detail-heading"><div><h2>Session details</h2></div><button onClick={returnCockpit}>Back to cockpit</button></header>
  <div className="detail-content">
   <section className="panel" hidden={details!=='camera'}><div className="panelhead"><h2>Camera &amp; audio</h2><span className="chip">{engine}</span></div>
    <div className="toggles"><label><input type="checkbox" checked={soundOn} onChange={e=>{sound.current=e.target.checked;setSoundOn(e.target.checked)}}/> Audio alerts</label><label><input type="checkbox" checked={showOverlay} onChange={e=>{overlay.current=e.target.checked;setShowOverlay(e.target.checked)}}/> Landmark overlay</label></div>
    <div className="settings-grid"><label>Camera<select value={device} disabled={running} onChange={e=>setDevice(e.target.value)}><option value="">Default camera</option>{devices.filter(d=>d.deviceId).map((d,i)=><option key={d.deviceId} value={d.deviceId}>{d.label||`Camera ${i+1}`}</option>)}</select></label><label>Volume · {volume}%<input type="range" min="0" max="100" value={volume} onChange={e=>{const v=Number(e.target.value);volumeRef.current=v;setVolume(v)}}/></label></div>
    <div className="controls"><button onClick={()=>void testSound()}>Test audio</button></div>{audioMessage&&<p className="hint" role="status">{audioMessage}</p>}
    <div className="sensitivity"><label>Detection sensitivity<select value={sensitivity} onChange={e=>{const v=e.target.value as Sensitivity;sensitivityRef.current=v;setSensitivity(v)}}><option value="low">Low · fewer triggers</option><option value="standard">Standard · default</option><option value="high">High · easier triggers</option></select></label><p className="hint">Experimental presets alter thresholds and durations, not model accuracy.</p></div>
   </section>
   <section className="panel" hidden={details!=='measurements'}><div className="panelhead"><h2>Live measurements</h2><span className="chip">{formatTime(seconds)}</span></div>
    <div className="metricgrid">{[['Eye aspect ratio',metrics?.ear],['Mouth aspect ratio',metrics?.mar],['Head lateral proxy',metrics?.yaw],['Head vertical proxy',metrics?.pitch]].map(([name,val])=><div key={name} className="metric"><small>{name}</small><strong>{typeof val==='number'?val.toFixed(3):'—'}</strong></div>)}</div>
    <p className="hint">Head measurements are relative landmark proxies, not gaze or measured angles. Preview scenarios do not modify telemetry.</p>
   </section>
  <section className="panel" hidden={details!=='history'}><div className="panelhead"><h2>Signal history</h2><span className="chip">Last 60 seconds</span></div><div className="trendgrid"><Trend samples={history} field="ear" label="Eye aspect ratio" min={0} max={1} end={history.at(-1)?.t??0} color="#8fe7ff"/><Trend samples={history} field="mar" label="Mouth aspect ratio" min={0} max={2} end={history.at(-1)?.t??0} color="#ffbe73"/><Trend samples={history} field="yaw" label="Lateral head proxy" min={-.5} max={.5} end={history.at(-1)?.t??0} color="#8bbcff"/><Trend samples={history} field="pitch" label="Vertical head proxy" min={0} max={1} end={history.at(-1)?.t??0} color="#d6a6ff"/></div><p className="hint">Sampled twice per second; gaps indicate missing or interrupted tracking. History stays on this device.</p></section>
  <section className="panel summary" hidden={details!=='session'}><div className="panelhead"><h2>Session summary</h2><span className="chip">Memory only · {formatTime(seconds)}</span></div><div className="controls export"><button disabled={!sessionId} onClick={download}>Download session CSV ↓</button></div><div className="countgrid">{ALERTS.map(a=><div className="metric" key={a}><small>{a}</small><strong>{counts[a]}</strong></div>)}</div><h3>Recent events</h3>{events.length?<ul>{events.slice(0,12).map((e,i)=><li key={`${e.time}-${e.name}-${i}`}><span>{e.name}</span><time>{formatTime(e.elapsed)} · {new Date(e.time).toLocaleTimeString()}</time></li>)}</ul>:<p className="hint">No events recorded in this session.</p>}<p className="hint">CSV includes totals and up to {MAX_EVENTS.toLocaleString()} events; older omitted events: {Math.max(0,Object.values(counts).reduce((a,b)=>a+b,0)-MAX_EVENTS)}. No video or facial landmarks are exported.</p></section>
 </div>
 </div>
 </section>
 </main>
}

import { useEffect, useRef, useState } from 'react'
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'
import { ALERTS, EYES, MOUTH, OUTLINE, baseline, evaluate, freshTimers, measure } from './monitoring'
import type { Alert, Metrics, Point } from './monitoring'

type Mode = 'idle'|'loading'|'calibrating'|'monitoring'|'no-face'|'error'
type Event = { time:string; name:Alert }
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
 const [mode,setMode]=useState<Mode>('idle'), [message,setMessage]=useState(''), [metrics,setMetrics]=useState<Metrics|null>(null), [alerts,setAlerts]=useState<Alert[]>([]), [counts,setCounts]=useState(initialCounts), [events,setEvents]=useState<Event[]>([]), [progress,setProgress]=useState(0), [engine,setEngine]=useState('Not loaded'), [seconds,setSeconds]=useState(0), [soundOn,setSoundOn]=useState(true), [showOverlay,setShowOverlay]=useState(true)
 const startTime=useRef(0)
 function cleanup(){generation.current++;cancelAnimationFrame(frame.current);stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;detector.current?.close();detector.current=null;if(video.current)video.current.srcObject=null;const c=canvas.current;c?.getContext('2d')?.clearRect(0,0,c.width,c.height);if(audio.current){void audio.current.close().catch(()=>{});audio.current=null}}
 useEffect(()=>{const hide=()=>{if(document.hidden){cleanup();setMode('idle');setAlerts([]);setMetrics(null);setMessage('Session stopped when the tab became hidden.')}};document.addEventListener('visibilitychange',hide);return()=>{document.removeEventListener('visibilitychange',hide);cleanup()}},[])
 function stop(){cleanup();setMode('idle');setAlerts([]);setMetrics(null);setProgress(0);setMessage('Camera stopped. Session summary retained.')}
 function beep(){const a=audio.current;if(!sound.current||!a||a.state!=='running')return;const o=a.createOscillator(),g=a.createGain();o.frequency.value=740;g.gain.setValueAtTime(.07,a.currentTime);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+.25);o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+.26)}
 async function start(){
  cleanup();const id=generation.current; const active=()=>generation.current===id
  setMode('loading');setMessage('Requesting camera and loading the local AI model…');setAlerts([]);setMetrics(null);setProgress(0);setEngine('Loading');setCounts(initialCounts());setEvents([]);setSeconds(0);calibrate.current=true
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera access needs HTTPS or localhost and a supported browser.')
   try{audio.current=new AudioContext();void audio.current.resume().catch(()=>{})}catch{/* visual alerts remain available */}
   const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false})
   if(!active()){s.getTracks().forEach(t=>t.stop());return}stream.current=s
   const v=video.current!;v.srcObject=s;await v.play();if(!active())return
   s.getVideoTracks().forEach(t=>t.addEventListener('ended',()=>{if(active()){stop();setMessage('Camera disconnected.')}}))
   const base=import.meta.env.BASE_URL
   const files=await FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`);if(!active())return
   const options={runningMode:'VIDEO' as const,numFaces:1,minFaceDetectionConfidence:.6,minFacePresenceConfidence:.6,minTrackingConfidence:.6}
   let model:FaceLandmarker;let backend='GPU'
   try{model=await FaceLandmarker.createFromOptions(files,{...options,baseOptions:{modelAssetPath:`${base}models/face_landmarker.task`,delegate:'GPU'}})}catch{if(!active())return;backend='CPU';model=await FaceLandmarker.createFromOptions(files,{...options,baseOptions:{modelAssetPath:`${base}models/face_landmarker.task`,delegate:'CPU'}})}
   if(!active()){model.close();return}detector.current=model;setEngine(backend);startTime.current=performance.now();setMode('calibrating');setMessage('Look straight at the camera, eyes open, mouth relaxed.')
   let last=0,lastVideo=-1,calStart=0, samples:Metrics[]=[], ref:Metrics|null=null,timers=freshTimers(), previous:Alert[]=[], lastBeep=-Infinity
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
     if(!m){setMode('no-face');setMessage('Face not tracked. No monitoring decision available.');setAlerts([]);timers=freshTimers();previous=[];if(!ref){samples=[];calStart=0;setProgress(0)}return}
     if(!ref){setMode('calibrating');setAlerts([]);setMessage('Look straight ahead with eyes open and mouth relaxed.');if(!calStart)calStart=now;samples.push(m);setProgress(Math.min(100,Math.round((now-calStart)/3000*100)));if(now-calStart>=3000){ref=baseline(samples);if(!ref){samples=[];calStart=0;setProgress(0);setMessage('Calibration needs open eyes and a relaxed mouth. Retrying.')}}return}
     const result=evaluate(m,ref,timers,now);timers=result.timers;setAlerts(result.alerts);setMode('monitoring');setMessage(result.alerts.length?'Sustained indicator detected.': 'Face tracked. No sustained indicator detected.')
     const added=result.alerts.filter(a=>!previous.includes(a));previous=result.alerts
     if(added.length){setCounts(old=>{const n={...old};added.forEach(a=>n[a]++);return n});setEvents(old=>[...added.map(name=>({time:new Date().toLocaleTimeString(),name})),...old].slice(0,12))}
     if(result.alerts.length&&now-lastBeep>1500){beep();lastBeep=now}
    }catch(e){cleanup();setMode('error');setAlerts([]);setMetrics(null);setMessage(e instanceof Error?e.message:'Detection failed. Try restarting.')}
   };frame.current=requestAnimationFrame(tick)
  }catch(e){if(!active())return;cleanup();setEngine('Unavailable');setMode('error');setMessage(e instanceof Error?e.message:'Unable to start the camera or model.')}
 }
 const running=mode!=='idle'&&mode!=='error';const status=alerts.length?'Indicator detected':mode==='monitoring'?'Monitoring':mode==='no-face'?'Tracking unavailable':mode==='calibrating'?'Calibrating':mode==='loading'?'Starting':mode==='error'?'Error':'Standby'
 return <main className="shell"><header className="top"><div className="brand"><span className="mark">SD</span><div><strong>SafeDrive<span className="accent"> AI</span></strong><small>COMPUTER VISION LAB</small></div></div><span className="privacy">● On-device processing</span></header>
 <section className="intro"><p className="eyebrow">01 / DRIVER MONITORING PROTOTYPE</p><h1>Stay aware.<br/><span>See the signals.</span></h1><p>Explore real-time facial landmark monitoring, calibrated eye and mouth measurements, and head deviation indicators.</p></section>
 <div className="warning"><strong>Experimental demo only.</strong> Use while stationary. Not a validated safety system, fatigue diagnosis, or substitute for attentive driving. Never rely on alerts to decide whether it is safe to drive.</div>
 <div className="dashboard"><section className="panel camera"><div className="panelhead"><h2>Camera feed</h2><span className="chip">{engine}</span></div><div className="viewport"><video ref={video} muted playsInline autoPlay/><canvas ref={canvas}/>{!running&&<div className="placeholder"><span>◎</span><strong>Camera is off</strong><small>Start a stationary demo to enable your webcam.</small></div>}{mode==='loading'&&<div className="placeholder"><strong>Starting camera & model…</strong></div>}</div><div className="controls"><button className="primary" disabled={running} onClick={()=>void start()}>Start camera</button><button disabled={!running} onClick={stop}>Stop</button><button disabled={!running||mode==='loading'} onClick={()=>{calibrate.current=true}}>Recalibrate</button></div><div className="toggles"><label><input type="checkbox" checked={soundOn} onChange={e=>{sound.current=e.target.checked;setSoundOn(e.target.checked)}}/> Audio alerts</label><label><input type="checkbox" checked={showOverlay} onChange={e=>{overlay.current=e.target.checked;setShowOverlay(e.target.checked)}}/> Landmark overlay</label></div></section>
 <section className="panel telemetry"><div className="panelhead"><h2>Live telemetry</h2><span className="chip">{seconds}s</span></div><div className={'status '+(alerts.length?'alert':mode==='monitoring'?'ok':'neutral')} role="status"><strong>{status}</strong><p>{message||'Start the camera to begin.'}</p>{alerts.map(a=><span key={a} className="alerttag">{a}</span>)}{mode==='calibrating'&&<progress max={100} value={progress}/>}</div><div className="metricgrid">{[['Eye aspect ratio',metrics?.ear],['Mouth aspect ratio',metrics?.mar],['Head lateral proxy',metrics?.yaw],['Head vertical proxy',metrics?.pitch]].map(([name,val])=><div key={name} className="metric"><small>{name}</small><strong>{typeof val==='number'?val.toFixed(3):'—'}</strong></div>)}</div><p className="hint">Head measurements are relative landmark proxies, not gaze or measured angles.</p></section></div>
 <section className="panel summary"><div className="panelhead"><h2>Session summary</h2><span className="chip">Memory only</span></div><div className="countgrid">{ALERTS.map(a=><div className="metric" key={a}><small>{a}</small><strong>{counts[a]}</strong></div>)}</div><h3>Recent events</h3>{events.length?<ul>{events.map((e,i)=><li key={`${e.time}-${e.name}-${i}`}><span>{e.name}</span><time>{e.time}</time></li>)}</ul>:<p className="hint">No events recorded in this session.</p>}</section>
 <footer><span>SafeDrive · Pranav Wani</span><a href="https://github.com/wanipranav/Safe-Drive">Source code ↗</a><span>Camera frames are not uploaded or stored by this app.</span></footer></main>
}

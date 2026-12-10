export type Point = { x: number; y: number; z?: number }
export type Metrics = { ear: number; mar: number; yaw: number; pitch: number }
export type Alert = 'Eye closure' | 'Mouth opening' | 'Head deviation'
export const EYES = [[33,160,158,133,153,144],[362,385,387,263,373,380]] as const
export const MOUTH = [78,13,308,14] as const
export const OUTLINE = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109,10] as const
export function measure(p: Point[], width: number, height: number): Metrics | null {
  if (p.length < 478 || width <= 0 || height <= 0) return null
  const valid = [...EYES.flat(), ...MOUTH, 1, 10, 152, 234, 454].every(i => Number.isFinite(p[i]?.x) && Number.isFinite(p[i]?.y))
  if (!valid) return null
  const dist = (a: number,b: number) => Math.hypot((p[a].x-p[b].x)*width,(p[a].y-p[b].y)*height)
  const ear = EYES.reduce((sum,e) => sum+(dist(e[1],e[5])+dist(e[2],e[4]))/(2*Math.max(dist(e[0],e[3]),1)),0)/2
  const mar = dist(13,14)/Math.max(dist(78,308),1)
  const faceW = Math.abs(p[454].x-p[234].x), faceH = Math.abs(p[152].y-p[10].y)
  if (faceW < .08 || faceH < .08 || ear > 1 || mar > 2) return null
  // Relative landmark proxies, not head angles or gaze direction.
  const yaw = (p[1].x-(p[234].x+p[454].x)/2)/faceW
  const pitch = (p[1].y-p[10].y)/faceH
  return {ear,mar,yaw,pitch}
}
export const ALERTS: Alert[] = ['Eye closure','Mouth opening','Head deviation']
export const DURATIONS = [1500,1200,2000] as const
export const freshTimers = (): (number|null)[] => [null,null,null]
export type Sensitivity = 'low' | 'standard' | 'high'
export const PRESETS = {
  low: { eye: .58, mouth: .30, yaw: .17, pitch: .16, durations: [1900, 1600, 2500] },
  standard: { eye: .66, mouth: .23, yaw: .13, pitch: .12, durations: DURATIONS },
  high: { eye: .74, mouth: .17, yaw: .10, pitch: .09, durations: [1100, 900, 1500] },
} as const
export function evaluate(m: Metrics, base: Metrics, timers: (number|null)[], now: number, sensitivity: Sensitivity = 'standard') {
  const preset = PRESETS[sensitivity]
  const conditions = [m.ear < Math.max(.09,base.ear*preset.eye),m.mar > Math.max(.35,base.mar+preset.mouth),Math.abs(m.yaw-base.yaw)>preset.yaw || Math.abs(m.pitch-base.pitch)>preset.pitch]
  const next = conditions.map((active,i) => active ? timers[i] ?? now : null)
  return {timers:next,alerts:ALERTS.filter((_,i)=>next[i]!==null && now-next[i]!>=preset.durations[i])}
}
export function baseline(samples: Metrics[]): Metrics | null {
  if(samples.length<15) return null
  const median = (key:keyof Metrics) => {const v=samples.map(x=>x[key]).sort((a,b)=>a-b);return v[Math.floor(v.length/2)]}
  const b={ear:median('ear'),mar:median('mar'),yaw:median('yaw'),pitch:median('pitch')}
  return b.ear>=.15 && b.ear<=.5 && b.mar<.25 ? b:null
}

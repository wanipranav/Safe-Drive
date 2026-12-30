import type { Alert } from './monitoring'

export type Mode = 'idle'|'loading'|'calibrating'|'monitoring'|'no-face'|'error'
export type Preview = 'none'|'monitoring'|'mouth'|'eye'|'head'|'unavailable'
export type DisplayState = { title: string; description: string; tone: 'neutral'|'active'|'amber'|'red'; warning: boolean }
export const previewAlerts: Partial<Record<Preview, Alert>> = { mouth:'Mouth opening',eye:'Eye closure',head:'Head deviation' }

export function displayState(mode: Mode, alerts: Alert[]): DisplayState {
  if (mode === 'monitoring') {
    if (alerts.includes('Eye closure')) return { title:'Eyes closed', description:'Extended eye closure detected. Take a break when safely stopped.', tone:'red', warning:true }
    if (alerts.includes('Mouth opening')) return { title:'Possible drowsiness', description:'Sustained mouth opening detected. Consider a break when safely stopped.', tone:'amber', warning:true }
    if (alerts.includes('Head deviation')) return { title:'Attention indicator', description:'Sustained head-position change detected.', tone:'amber', warning:true }
    return { title:'Monitoring active', description:'No sustained indicator detected.', tone:'active', warning:false }
  }
  if (mode === 'no-face') return {title:'Tracking unavailable',description:'The camera cannot currently track a face.',tone:'neutral',warning:false}
  if (mode === 'loading') return {title:'Connecting camera',description:'Starting the on-device vision engine.',tone:'neutral',warning:false}
  if (mode === 'calibrating') return {title:'Calibrating',description:'Look at the camera with eyes open and mouth relaxed.',tone:'neutral',warning:false}
  if (mode === 'error') return {title:'Monitoring unavailable',description:'Check the camera and try again.',tone:'neutral',warning:false}
  return {title:'Ready when you are',description:'Start a stationary camera test or preview an alert.',tone:'neutral',warning:false}
}

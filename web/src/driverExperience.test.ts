import { describe, expect, it } from 'vitest'
import { displayState, previewAlerts } from './driverExperience'
describe('driver-facing presentation',()=>{
  it('does not show a warning when tracking normally without indicators',()=>{expect(displayState('monitoring',[])).toMatchObject({title:'Monitoring active',warning:false})})
  it('prioritizes sustained eye closure over other indicators',()=>{expect(displayState('monitoring',['Mouth opening','Eye closure'])).toMatchObject({title:'Eyes closed',tone:'red',warning:true})})
  it('uses amber warnings for other sustained indicators',()=>{expect(displayState('monitoring',['Mouth opening']).tone).toBe('amber');expect(displayState('monitoring',['Head deviation']).tone).toBe('amber')})
  it('never represents unavailable tracking as active or presents stale alerts',()=>{expect(displayState('no-face',['Eye closure'])).toMatchObject({title:'Tracking unavailable',warning:false,tone:'neutral'})})
  it('maps previews to real indicator names without involving the detector',()=>{expect(previewAlerts.eye).toBe('Eye closure');expect(previewAlerts.monitoring).toBeUndefined()})
})

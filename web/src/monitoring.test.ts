import {describe,expect,it} from 'vitest'
import {baseline,evaluate,freshTimers,measure} from './monitoring'
const b={ear:.3,mar:.1,yaw:0,pitch:.5}
describe('monitoring logic',()=>{
 it('ignores ordinary short blinks',()=>{const m={...b,ear:.1};const a=evaluate(m,b,freshTimers(),0);expect(evaluate(m,b,a.timers,200).alerts).toEqual([]);expect(evaluate(b,b,a.timers,250).timers).toEqual(freshTimers())})
 it('detects sustained closure',()=>{const m={...b,ear:.1};const a=evaluate(m,b,freshTimers(),0);expect(evaluate(m,b,a.timers,1500).alerts).toContain('Eye closure')})
 it('detects sustained mouth opening and head deviation',()=>{const m={...b,mar:.6,yaw:.2};const a=evaluate(m,b,freshTimers(),0);expect(evaluate(m,b,a.timers,2000).alerts).toEqual(['Mouth opening','Head deviation'])})
 it('rejects insufficient or unsuitable calibration',()=>{expect(baseline([b])).toBeNull();expect(baseline(Array(20).fill({...b,ear:.05}))).toBeNull();expect(baseline(Array(20).fill(b))).toEqual(b)})
 it('rejects missing landmark geometry',()=>{expect(measure([],640,480)).toBeNull()})
})
describe('sensitivity presets',()=>{
 it('keeps the default threshold and duration',()=>{const m={...b,ear:.17};expect(evaluate(m,b,evaluate(m,b,freshTimers(),0).timers,1500).alerts).toEqual(['Eye closure'])})
 it('uses shorter duration at high sensitivity',()=>{const m={...b,ear:.21};const a=evaluate(m,b,freshTimers(),0,'high');expect(evaluate(m,b,a.timers,1100,'high').alerts).toContain('Eye closure');expect(evaluate(m,b,a.timers,1100,'low').alerts).toEqual([])})
})

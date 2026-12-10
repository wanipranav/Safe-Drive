import { describe, expect, it } from 'vitest'
import { chartPath, pushSample, reportCsv } from './analytics'
const m={ear:.3,mar:.1,yaw:0,pitch:.5}
describe('session analytics',()=>{
 it('keeps only the most recent minute',()=>{expect(pushSample([{t:0,metrics:m},{t:5,metrics:m}],{t:65,metrics:m}).map(x=>x.t)).toEqual([5,65])})
 it('breaks the graph for missing tracking',()=>{expect(chartPath([{t:1,metrics:m},{t:2,metrics:null},{t:3,metrics:m}],'ear',3,0,1).match(/M/g)).toHaveLength(2)})
 it('breaks the graph for long sample gaps',()=>{expect(chartPath([{t:1,metrics:m},{t:5,metrics:m}],'ear',5,0,1).match(/M/g)).toHaveLength(2)})
 it('exports totals and events without camera frames',()=>{const csv=reportCsv([{time:'2026-12-10T00:00:00Z',elapsed:3,name:'Eye closure',sensitivity:'standard'}],{'Eye closure':1,'Mouth opening':0,'Head deviation':0},5,'2026-12-10T00:00:00Z',0);expect(csv).toContain('"event","2026-12-10T00:00:00Z","2026-12-10T00:00:00Z","3","Eye closure","1","standard"');expect(csv).toContain('"total"')})
})

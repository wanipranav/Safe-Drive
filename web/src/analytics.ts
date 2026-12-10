import type { Alert, Metrics } from './monitoring'
export type Sample = { t: number; metrics: Metrics | null }
export type SessionEvent = { time: string; elapsed: number; name: Alert; sensitivity: string }
export function pushSample(history: Sample[], sample: Sample): Sample[] {
  return [...history.filter(s => s.t >= sample.t - 60), sample].slice(-150)
}
export function chartPath(samples: Sample[], key: keyof Metrics, end: number, min: number, max: number): string {
  let path = '', prev: number | null = null
  for (const s of samples) {
    if (s.t < end - 60 || !s.metrics || !Number.isFinite(s.metrics[key])) { prev = null; continue }
    const x = Math.max(0, Math.min(300, (s.t - end + 60) * 5))
    const y = 75 - Math.max(0, Math.min(1, (s.metrics[key] - min) / (max - min))) * 70
    path += `${prev === null || s.t - prev > 1.5 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)} `
    prev = s.t
  }
  return path.trim()
}
export function reportCsv(events: SessionEvent[], counts: Record<Alert, number>, seconds: number, startedAt: string, dropped: number): string {
  const row = (values: (number|string)[]) => values.map(v => `"${String(v).replaceAll('"','""')}"`).join(',')
  const lines = [row(['record_type','session_start_utc','event_time_utc','elapsed_seconds','indicator','count','sensitivity']),
    row(['session',startedAt,'',seconds,'','', '']),
    ...Object.entries(counts).map(([name,count])=>row(['total',startedAt,'','',name,count,''])),
    row(['older_events_omitted',startedAt,'','','',dropped,'']),
    ...events.map(e=>row(['event',startedAt,e.time,e.elapsed,e.name,1,e.sensitivity]))]
  return lines.join('\r\n') + '\r\n'
}

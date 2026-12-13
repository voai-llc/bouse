// The time, ticking while the app is in front. With reduced motion it stands
// still, so animations show one frame.
import { useEffect, useState } from 'react'
import { AccessibilityInfo, AppState } from 'react-native'

export function useClock(fps: number) {
  const [now, setNow] = useState(() => performance.now())
  const [still, setStill] = useState(false)
  const [active, setActive] = useState(AppState.currentState !== 'background')

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {})
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill)
    const state = AppState.addEventListener('change', (next) => setActive(next === 'active'))
    return () => { motion.remove(); state.remove() }
  }, [])

  useEffect(() => {
    if (still || !active || !fps) return
    let frame = 0
    let drawn = 0
    const tick = (time: number) => {
      if (time - drawn >= 1000 / fps - 2) {
        drawn = time
        setNow(performance.now())
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [still, active, fps])

  return { now, still }
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { ASSESSMENT_MODE } from '../contracts/integrationContracts.js'
import {
  analyzeSquatSequence,
  buildSquatIntegrationResult,
  createLiveFeedbackFromAnalysis,
  createSquatAnalyzer,
} from '../utils/squatAnalyzer.js'

/**
 * React hook bridging Member 2's `PoseCamera` and `PoseVideo` `onLandmarks`
 * callback (`{ timestamp, landmarks }`) with Member 3's squat analysis engine.
 */
export function useSquatAnalysis(options = {}) {
  const optionsRef = useRef(options)

  useEffect(() => {
    optionsRef.current = options
  }, [options])

  const analyzerRef = useRef(null)
  const [analysis, setAnalysis] = useState(() =>
    createSquatAnalyzer(options).getSummary(),
  )
  const [liveFeedback, setLiveFeedback] = useState([])

  const getOrCreateAnalyzer = useCallback(() => {
    if (!analyzerRef.current) {
      analyzerRef.current = createSquatAnalyzer(optionsRef.current)
    }
    return analyzerRef.current
  }, [])

  /**
   * Shared callback compatible with both `<PoseCamera onLandmarks={onLandmarks} />`
   * and `<PoseVideo onLandmarks={onLandmarks} />`.
   */
  const onLandmarks = useCallback(
    (payload) => {
      const analyzer = getOrCreateAnalyzer()
      const next = analyzer.processFrame(payload)
      setAnalysis(next)

      const newItems = createLiveFeedbackFromAnalysis(next)
      if (newItems.length > 0) {
        setLiveFeedback((prev) => [...newItems, ...prev].slice(0, 25))
      }

      if (next.repCompletedThisFrame && next.lastCompletedRep) {
        optionsRef.current?.onRepComplete?.(next.lastCompletedRep, next)
      }

      return next
    },
    [getOrCreateAnalyzer],
  )

  /**
   * Batch-processes an array of `{ timestamp, landmarks }` frames (e.g. from video upload).
   */
  const analyzeFrames = useCallback((frames) => {
    const { summary, frames: perFrameResults } = analyzeSquatSequence(
      frames,
      optionsRef.current,
    )
    setAnalysis(summary)
    return { summary, frames: perFrameResults }
  }, [])

  const resetAnalysis = useCallback(() => {
    const analyzer = getOrCreateAnalyzer()
    analyzer.reset()
    setAnalysis(analyzer.getSummary())
    setLiveFeedback([])
  }, [getOrCreateAnalyzer])

  const getIntegrationResult = useCallback(
    (resultOptions = { mode: ASSESSMENT_MODE.LIVE_WEBCAM }) =>
      buildSquatIntegrationResult(analysis, resultOptions),
    [analysis],
  )

  return {
    analysis,
    liveFeedback,
    onLandmarks,
    analyzeFrames,
    resetAnalysis,
    getIntegrationResult,
  }
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { ASSESSMENT_MODE } from '../contracts/integrationContracts.js'
import {
  analyzePushUpSequence,
  buildPushUpIntegrationResult,
  createLiveFeedbackFromPushUpAnalysis,
  createPushUpAnalyzer,
} from '../utils/pushUpAnalyzer.js'

/**
 * React hook bridging `PoseCamera` / `PoseVideo` `onLandmarks` payloads
 * (`{ timestamp, landmarks }`) with `pushUpAnalyzer.js`.
 */
export function usePushUpAnalysis(options = {}) {
  const optionsRef = useRef(options)

  useEffect(() => {
    optionsRef.current = options
  }, [options])

  const analyzerRef = useRef(null)
  const [analysis, setAnalysis] = useState(() =>
    createPushUpAnalyzer(options).getSummary(),
  )
  const [liveFeedback, setLiveFeedback] = useState([])

  const getOrCreateAnalyzer = useCallback(() => {
    if (!analyzerRef.current) {
      analyzerRef.current = createPushUpAnalyzer(optionsRef.current)
    }
    return analyzerRef.current
  }, [])

  const onLandmarks = useCallback(
    (payload) => {
      const analyzer = getOrCreateAnalyzer()
      const next = analyzer.processFrame(payload)
      setAnalysis(next)

      const newItems = createLiveFeedbackFromPushUpAnalysis(next)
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

  const analyzeFrames = useCallback((frames) => {
    const { summary, frames: perFrameResults } = analyzePushUpSequence(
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
      buildPushUpIntegrationResult(analysis, resultOptions),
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

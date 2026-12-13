import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DEFAULT_MEDIAPIPE_WASM_PATH,
  DEFAULT_POSE_MODEL_PATH,
  DEFAULT_VISIBILITY_THRESHOLD,
} from '../constants/poseLandmarks.js'
import {
  clearPoseCanvas,
  createPoseDrawingUtils,
  drawPoseSkeleton,
} from '../utils/drawPoseSkeleton.js'
import {
  createPoseLandmarker,
  evaluatePoseVisibility,
  formatPoseLandmarksPayload,
  getCameraErrorMessage,
  getModelErrorMessage,
} from '../utils/poseLandmarkerService.js'
import './PoseCamera.css'

const DEFAULT_VIDEO_DIMENSIONS = { width: 1280, height: 720 }

/**
 * Reusable webcam + MediaPipe Pose Landmarker component.
 *
 * Emits real-time detected landmarks through `onLandmarks`:
 * {
 *   timestamp: number,
 *   landmarks: Array<{ x: number, y: number, z: number, visibility: number }>
 * }
 */
export default function PoseCamera({
  onLandmarks,
  onStatusChange,
  mirrored = true,
  showControls = true,
  showStatus = true,
  minPoseDetectionConfidence = 0.5,
  minPosePresenceConfidence = 0.5,
  minTrackingConfidence = 0.5,
  minVisibilityScore = DEFAULT_VISIBILITY_THRESHOLD,
  wasmPath = DEFAULT_MEDIAPIPE_WASM_PATH,
  modelAssetPath = DEFAULT_POSE_MODEL_PATH,
  className = '',
}) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const poseLandmarkerRef = useRef(null)
  const drawingUtilsRef = useRef(null)
  const animationFrameIdRef = useRef(null)

  const isMountedRef = useRef(true)
  const shouldRunCameraRef = useRef(false)
  const isStartingCameraRef = useRef(false)
  const lastVideoTimeRef = useRef(-1)
  const lastTimestampRef = useRef(0)
  const modelLoadTokenRef = useRef(0)

  const onLandmarksRef = useRef(onLandmarks)
  const onStatusChangeRef = useRef(onStatusChange)

  const [cameraStatus, setCameraStatus] = useState('idle') // 'idle' | 'starting' | 'active' | 'error'
  const [cameraError, setCameraError] = useState(null)

  const [modelStatus, setModelStatus] = useState('loading') // 'loading' | 'ready' | 'error'
  const [modelError, setModelError] = useState(null)

  const [visibilityState, setVisibilityState] = useState(null) // null | { status, visibleCoreJoints, totalCoreJoints, message }
  const [isMirrorToggled, setIsMirrorToggled] = useState(false)
  const [videoDimensions, setVideoDimensions] = useState(DEFAULT_VIDEO_DIMENSIONS)
  const isMirrored = isMirrorToggled ? !mirrored : mirrored

  useEffect(() => {
    onLandmarksRef.current = onLandmarks
  }, [onLandmarks])

  useEffect(() => {
    onStatusChangeRef.current = onStatusChange
  }, [onStatusChange])

  useEffect(() => {
    onStatusChangeRef.current?.({
      cameraStatus,
      modelStatus,
      visibilityStatus: visibilityState?.status ?? 'idle',
      cameraError,
      modelError,
    })
  }, [cameraStatus, modelStatus, visibilityState, cameraError, modelError])

  const loadPoseModel = useCallback(async () => {
    const loadToken = ++modelLoadTokenRef.current

    if (poseLandmarkerRef.current) {
      poseLandmarkerRef.current.close()
      poseLandmarkerRef.current = null
    }

    setModelStatus('loading')
    setModelError(null)

    try {
      const landmarker = await createPoseLandmarker({
        wasmPath,
        modelAssetPath,
        minPoseDetectionConfidence,
        minPosePresenceConfidence,
        minTrackingConfidence,
      })

      if (!isMountedRef.current || loadToken !== modelLoadTokenRef.current) {
        landmarker.close()
        return
      }

      poseLandmarkerRef.current = landmarker
      setModelStatus('ready')
    } catch (error) {
      if (!isMountedRef.current || loadToken !== modelLoadTokenRef.current) {
        return
      }
      setModelStatus('error')
      setModelError(getModelErrorMessage(error))
    }
  }, [
    wasmPath,
    modelAssetPath,
    minPoseDetectionConfidence,
    minPosePresenceConfidence,
    minTrackingConfidence,
  ])

  useEffect(() => {
    isMountedRef.current = true
    const videoElement = videoRef.current
    const initTimer = window.setTimeout(() => {
      loadPoseModel()
    }, 0)

    return () => {
      window.clearTimeout(initTimer)
      isMountedRef.current = false
      modelLoadTokenRef.current += 1
      shouldRunCameraRef.current = false

      if (animationFrameIdRef.current !== null) {
        cancelAnimationFrame(animationFrameIdRef.current)
        animationFrameIdRef.current = null
      }

      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop()
        }
        streamRef.current = null
      }

      if (videoElement) {
        videoElement.srcObject = null
      }

      if (poseLandmarkerRef.current) {
        poseLandmarkerRef.current.close()
        poseLandmarkerRef.current = null
      }

      drawingUtilsRef.current = null
    }
  }, [loadPoseModel])

  const stopCamera = useCallback(() => {
    shouldRunCameraRef.current = false
    isStartingCameraRef.current = false

    if (animationFrameIdRef.current !== null) {
      cancelAnimationFrame(animationFrameIdRef.current)
      animationFrameIdRef.current = null
    }

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop()
      }
      streamRef.current = null
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null
    }

    clearPoseCanvas(canvasRef.current)
    lastVideoTimeRef.current = -1

    setVisibilityState(null)
    setCameraStatus('idle')
    setCameraError(null)
  }, [])

  const runDetectionLoop = useCallback(() => {
    const step = () => {
      if (!isMountedRef.current || !shouldRunCameraRef.current) {
        return
      }

      const video = videoRef.current
      const canvas = canvasRef.current

      if (
        video &&
        canvas &&
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        // Skip duplicate frames so MediaPipe only processes new webcam frames.
        if (video.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = video.currentTime

          if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
            canvas.width = video.videoWidth
            canvas.height = video.videoHeight
            setVideoDimensions((prev) =>
              prev.width === video.videoWidth && prev.height === video.videoHeight
                ? prev
                : { width: video.videoWidth, height: video.videoHeight },
            )
          }

          if (!drawingUtilsRef.current) {
            drawingUtilsRef.current = createPoseDrawingUtils(canvas)
          }

          const landmarker = poseLandmarkerRef.current
          if (landmarker) {
            const timestamp = Math.max(performance.now(), lastTimestampRef.current + 1)
            lastTimestampRef.current = timestamp

            try {
              const result = landmarker.detectForVideo(video, timestamp)
              const rawLandmarks = result?.landmarks?.[0] ?? []
              const payload = formatPoseLandmarksPayload(rawLandmarks, timestamp)

              drawPoseSkeleton({
                canvas,
                drawingUtils: drawingUtilsRef.current,
                landmarks: payload.landmarks,
                minVisibilityScore,
              })

              const nextVisibility = evaluatePoseVisibility(
                payload.landmarks,
                minVisibilityScore,
              )

              setVisibilityState((prev) => {
                if (
                  prev &&
                  prev.status === nextVisibility.status &&
                  prev.visibleCoreJoints === nextVisibility.visibleCoreJoints
                ) {
                  return prev
                }
                return nextVisibility
              })

              onLandmarksRef.current?.(payload)
            } catch (detectionError) {
              console.error('Pose detection frame error:', detectionError)
            }
          }
        }
      }

      if (isMountedRef.current && shouldRunCameraRef.current) {
        animationFrameIdRef.current = requestAnimationFrame(step)
      }
    }

    animationFrameIdRef.current = requestAnimationFrame(step)
  }, [minVisibilityScore])

  const startCamera = useCallback(async () => {
    if (isStartingCameraRef.current || shouldRunCameraRef.current) {
      return
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setCameraStatus('error')
      setCameraError(
        'Webcam access is not supported in this browser or requires a secure (HTTPS / localhost) context.',
      )
      return
    }

    isStartingCameraRef.current = true
    shouldRunCameraRef.current = true
    setCameraStatus('starting')
    setCameraError(null)

    if (modelStatus === 'error') {
      loadPoseModel()
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })

      if (!isMountedRef.current || !shouldRunCameraRef.current) {
        for (const track of stream.getTracks()) {
          track.stop()
        }
        return
      }

      streamRef.current = stream

      // Stop gracefully if the user revokes permission or unplugs the camera mid-session.
      for (const track of stream.getVideoTracks()) {
        track.addEventListener('ended', () => {
          if (isMountedRef.current && shouldRunCameraRef.current) {
            stopCamera()
          }
        })
      }

      const video = videoRef.current
      if (!video) {
        stopCamera()
        return
      }

      video.srcObject = stream

      await new Promise((resolve) => {
        if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
          resolve()
          return
        }
        const handleLoaded = () => {
          video.removeEventListener('loadedmetadata', handleLoaded)
          resolve()
        }
        video.addEventListener('loadedmetadata', handleLoaded)
      })

      if (!isMountedRef.current || !shouldRunCameraRef.current) {
        return
      }

      await video.play()

      if (video.videoWidth > 0 && video.videoHeight > 0) {
        setVideoDimensions({ width: video.videoWidth, height: video.videoHeight })
      }

      lastVideoTimeRef.current = -1
      setCameraStatus('active')
      runDetectionLoop()
    } catch (error) {
      shouldRunCameraRef.current = false
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop()
        }
        streamRef.current = null
      }
      if (isMountedRef.current) {
        setCameraStatus('error')
        setCameraError(getCameraErrorMessage(error))
      }
    } finally {
      isStartingCameraRef.current = false
    }
  }, [loadPoseModel, modelStatus, runDetectionLoop, stopCamera])

  const isCameraBusy = cameraStatus === 'starting' || cameraStatus === 'active'

  const getVisibilityBadgeLabel = () => {
    if (cameraStatus !== 'active') return 'Camera off'
    if (modelStatus === 'loading') return 'Loading pose model...'
    if (modelStatus === 'error') return 'Model unavailable'
    if (!visibilityState) return 'Waiting for frames...'
    if (visibilityState.status === 'visible') return 'Pose tracked'
    if (visibilityState.status === 'low_visibility') return 'Partial body visible'
    return 'No person detected'
  }

  return (
    <div className={`pose-camera ${className}`.trim()}>
      {showStatus && (
        <div className="pose-camera__status-bar" aria-live="polite">
          <span className={`pose-camera__badge pose-camera__badge--${modelStatus}`}>
            Model:{' '}
            {modelStatus === 'ready'
              ? 'Ready'
              : modelStatus === 'loading'
                ? 'Loading...'
                : 'Error'}
          </span>

          <span className={`pose-camera__badge pose-camera__badge--cam-${cameraStatus}`}>
            Camera:{' '}
            {cameraStatus === 'active'
              ? 'Live'
              : cameraStatus === 'starting'
                ? 'Starting...'
                : cameraStatus === 'error'
                  ? 'Blocked / Error'
                  : 'Stopped'}
          </span>

          <span
            className={`pose-camera__badge pose-camera__badge--vis-${
              visibilityState?.status ?? 'idle'
            }`}
          >
            {getVisibilityBadgeLabel()}
          </span>
        </div>
      )}

      {modelError && (
        <div className="pose-camera__alert pose-camera__alert--error" role="alert">
          <span>{modelError}</span>
          <button
            type="button"
            className="pose-camera__btn pose-camera__btn--secondary"
            onClick={loadPoseModel}
          >
            Retry Model
          </button>
        </div>
      )}

      {cameraError && (
        <div className="pose-camera__alert pose-camera__alert--error" role="alert">
          <span>{cameraError}</span>
        </div>
      )}

      <div
        className={`pose-camera__stage ${isMirrored ? 'pose-camera__stage--mirrored' : ''}`}
        style={{ aspectRatio: `${videoDimensions.width} / ${videoDimensions.height}` }}
      >
        <video
          ref={videoRef}
          className="pose-camera__video"
          playsInline
          muted
          autoPlay
        />
        <canvas ref={canvasRef} className="pose-camera__canvas" />

        {cameraStatus !== 'active' && (
          <div className="pose-camera__placeholder">
            <p className="pose-camera__placeholder-title">
              {cameraStatus === 'starting'
                ? 'Requesting webcam access...'
                : 'Webcam preview is off'}
            </p>
            <p className="pose-camera__placeholder-subtitle">
              {cameraStatus === 'starting'
                ? 'Please accept the browser camera prompt if shown.'
                : 'Click Start Camera to begin real-time pose detection.'}
            </p>
          </div>
        )}

        {cameraStatus === 'active' &&
          modelStatus === 'ready' &&
          visibilityState &&
          visibilityState.status !== 'visible' && (
            <div className="pose-camera__visibility-hint" role="status">
              {visibilityState.message}
            </div>
          )}
      </div>

      {showControls && (
        <div className="pose-camera__controls">
          <button
            type="button"
            className="pose-camera__btn pose-camera__btn--primary"
            onClick={startCamera}
            disabled={isCameraBusy}
          >
            {cameraStatus === 'starting' ? 'Starting Camera...' : 'Start Camera'}
          </button>

          <button
            type="button"
            className="pose-camera__btn pose-camera__btn--danger"
            onClick={stopCamera}
            disabled={!isCameraBusy}
          >
            Stop Camera
          </button>

          <button
            type="button"
            className="pose-camera__btn pose-camera__btn--secondary"
            onClick={() => setIsMirrorToggled((prev) => !prev)}
            aria-pressed={isMirrored}
          >
            {isMirrored ? 'Mirror: On' : 'Mirror: Off'}
          </button>
        </div>
      )}
    </div>
  )
}

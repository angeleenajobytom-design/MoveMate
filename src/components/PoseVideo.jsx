import { useCallback, useEffect, useId, useRef, useState } from 'react'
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
  getModelErrorMessage,
} from '../utils/poseLandmarkerService.js'
import './PoseVideo.css'

const DEFAULT_VIDEO_DIMENSIONS = { width: 1280, height: 720 }
const SUPPORTED_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.m4v', '.ogv', '.ogg']

function isSupportedVideoFile(file) {
  if (!file || file.size === 0) {
    return false
  }
  if (typeof file.type === 'string' && file.type.startsWith('video/')) {
    return true
  }
  const lowerName = (file.name || '').toLowerCase()
  return SUPPORTED_VIDEO_EXTENSIONS.some((ext) => lowerName.endsWith(ext))
}

function getVideoVisibilityHint(visibilityState) {
  if (!visibilityState || visibilityState.status === 'visible') {
    return ''
  }
  if (visibilityState.status === 'no_person') {
    return 'No person detected in the current video frame.'
  }
  return 'Person is only partially visible in the current video frame.'
}

/**
 * Reusable uploaded-video + MediaPipe Pose Landmarker component.
 *
 * Allows users to upload video files (e.g. MP4, WebM), displays playback controls
 * with a synchronized skeleton overlay, and emits detected landmarks via `onLandmarks`:
 * {
 *   timestamp: number,
 *   landmarks: Array<{ x: number, y: number, z: number, visibility: number }>
 * }
 */
export default function PoseVideo({
  file = null,
  onLandmarks,
  onStatusChange,
  showStatus = true,
  minPoseDetectionConfidence = 0.5,
  minPosePresenceConfidence = 0.5,
  minTrackingConfidence = 0.5,
  minVisibilityScore = DEFAULT_VISIBILITY_THRESHOLD,
  wasmPath = DEFAULT_MEDIAPIPE_WASM_PATH,
  modelAssetPath = DEFAULT_POSE_MODEL_PATH,
  className = '',
}) {
  const fileInputId = useId()

  const fileInputRef = useRef(null)
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const objectUrlRef = useRef(null)
  const poseLandmarkerRef = useRef(null)
  const drawingUtilsRef = useRef(null)
  const animationFrameIdRef = useRef(null)

  const isMountedRef = useRef(true)
  const isLoopActiveRef = useRef(false)
  const lastVideoTimeRef = useRef(-1)
  const lastDetectorTimestampRef = useRef(-1)
  const timestampOffsetRef = useRef(0)
  const modelLoadTokenRef = useRef(0)

  const onLandmarksRef = useRef(onLandmarks)
  const onStatusChangeRef = useRef(onStatusChange)

  const [videoSrc, setVideoSrc] = useState(null)
  const [fileName, setFileName] = useState('')
  const [videoDimensions, setVideoDimensions] = useState(DEFAULT_VIDEO_DIMENSIONS)
  const [playbackStatus, setPlaybackStatus] = useState('idle') // 'idle' | 'loading' | 'ready' | 'playing' | 'paused' | 'ended' | 'error'
  const [videoError, setVideoError] = useState(null)

  const [modelStatus, setModelStatus] = useState('loading') // 'loading' | 'ready' | 'error'
  const [modelError, setModelError] = useState(null)
  const [visibilityState, setVisibilityState] = useState(null)

  useEffect(() => {
    onLandmarksRef.current = onLandmarks
  }, [onLandmarks])

  useEffect(() => {
    onStatusChangeRef.current = onStatusChange
  }, [onStatusChange])

  useEffect(() => {
    onStatusChangeRef.current?.({
      playbackStatus,
      modelStatus,
      visibilityStatus: visibilityState?.status ?? 'idle',
      videoError,
      modelError,
      fileName,
    })
  }, [playbackStatus, modelStatus, visibilityState, videoError, modelError, fileName])

  const stopDetectionLoop = useCallback(() => {
    isLoopActiveRef.current = false
    if (animationFrameIdRef.current !== null) {
      cancelAnimationFrame(animationFrameIdRef.current)
      animationFrameIdRef.current = null
    }
  }, [])

  const revokeCurrentObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = null
    }
  }, [])

  const loadPoseModel = useCallback(async () => {
    const loadToken = ++modelLoadTokenRef.current

    if (poseLandmarkerRef.current) {
      poseLandmarkerRef.current.close()
      poseLandmarkerRef.current = null
    }

    lastDetectorTimestampRef.current = -1
    timestampOffsetRef.current = 0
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
      stopDetectionLoop()

      if (videoElement) {
        videoElement.pause()
        videoElement.removeAttribute('src')
        videoElement.load()
      }

      revokeCurrentObjectUrl()

      if (poseLandmarkerRef.current) {
        poseLandmarkerRef.current.close()
        poseLandmarkerRef.current = null
      }

      drawingUtilsRef.current = null
    }
  }, [loadPoseModel, revokeCurrentObjectUrl, stopDetectionLoop])

  const processCurrentVideoFrame = useCallback(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    const landmarker = poseLandmarkerRef.current

    if (
      !video ||
      !canvas ||
      !landmarker ||
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      video.videoWidth === 0 ||
      video.videoHeight === 0
    ) {
      return
    }

    if (video.currentTime === lastVideoTimeRef.current) {
      return
    }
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

    // Emit the video's true playback timestamp (ms) while guaranteeing a strictly
    // monotonic timestamp for MediaPipe when the user seeks backward or loads another video.
    const videoTimestampMs = Math.round(video.currentTime * 1000)
    if (videoTimestampMs + timestampOffsetRef.current <= lastDetectorTimestampRef.current) {
      timestampOffsetRef.current = lastDetectorTimestampRef.current + 1 - videoTimestampMs
    }
    const detectorTimestamp = videoTimestampMs + timestampOffsetRef.current
    lastDetectorTimestampRef.current = detectorTimestamp

    try {
      const result = landmarker.detectForVideo(video, detectorTimestamp)
      const rawLandmarks = result?.landmarks?.[0] ?? []
      const payload = formatPoseLandmarksPayload(rawLandmarks, videoTimestampMs)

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
      console.error('Uploaded video pose detection error:', detectionError)
    }
  }, [minVisibilityScore])

  useEffect(() => {
    if (modelStatus === 'ready' && videoSrc) {
      lastVideoTimeRef.current = -1
      processCurrentVideoFrame()
    }
  }, [modelStatus, videoSrc, processCurrentVideoFrame])

  const startDetectionLoop = useCallback(() => {
    if (isLoopActiveRef.current) {
      return
    }
    isLoopActiveRef.current = true

    const step = () => {
      if (!isMountedRef.current || !isLoopActiveRef.current) {
        return
      }

      const video = videoRef.current
      if (!video || video.paused || video.ended) {
        stopDetectionLoop()
        return
      }

      processCurrentVideoFrame()

      if (isMountedRef.current && isLoopActiveRef.current) {
        animationFrameIdRef.current = requestAnimationFrame(step)
      }
    }

    animationFrameIdRef.current = requestAnimationFrame(step)
  }, [processCurrentVideoFrame, stopDetectionLoop])

  const clearUploadedVideo = useCallback(() => {
    stopDetectionLoop()

    const video = videoRef.current
    if (video) {
      video.pause()
      video.removeAttribute('src')
      video.load()
    }

    revokeCurrentObjectUrl()
    clearPoseCanvas(canvasRef.current)
    lastVideoTimeRef.current = -1

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }

    setVideoSrc(null)
    setFileName('')
    setVideoDimensions(DEFAULT_VIDEO_DIMENSIONS)
    setVisibilityState(null)
    setVideoError(null)
    setPlaybackStatus('idle')
  }, [revokeCurrentObjectUrl, stopDetectionLoop])

  const handleFileChange = useCallback(
    (event) => {
      const file = event.target.files?.[0]
      if (!file) {
        return
      }

      stopDetectionLoop()

      const video = videoRef.current
      if (video) {
        video.pause()
      }

      clearPoseCanvas(canvasRef.current)
      lastVideoTimeRef.current = -1
      setVisibilityState(null)

      if (!isSupportedVideoFile(file)) {
        revokeCurrentObjectUrl()
        if (video) {
          video.removeAttribute('src')
          video.load()
        }
        setVideoSrc(null)
        setFileName(file.name || '')
        setVideoError(
          'Unsupported or invalid file. Please select a valid video file (such as MP4 or WebM).',
        )
        setPlaybackStatus('error')
        return
      }

      revokeCurrentObjectUrl()
      const nextUrl = URL.createObjectURL(file)
      objectUrlRef.current = nextUrl

      setVideoError(null)
      setFileName(file.name)
      setPlaybackStatus('loading')
      setVideoSrc(nextUrl)
    },
    [revokeCurrentObjectUrl, stopDetectionLoop],
  )
    useEffect(() => {
    if (file) {
      handleFileChange({
        target: {
          files: [file],
        },
      })
    } else {
      clearUploadedVideo()
    }
  }, [file, handleFileChange, clearUploadedVideo])

  const handleLoadedMetadata = useCallback(() => {
    const video = videoRef.current
    if (!video) return

    if (video.videoWidth > 0 && video.videoHeight > 0) {
      setVideoDimensions({ width: video.videoWidth, height: video.videoHeight })
    }
    setPlaybackStatus('ready')
  }, [])

  const handleLoadedData = useCallback(() => {
    lastVideoTimeRef.current = -1
    processCurrentVideoFrame()
  }, [processCurrentVideoFrame])

  const handlePlay = useCallback(() => {
    setPlaybackStatus('playing')
    startDetectionLoop()
  }, [startDetectionLoop])

  const handlePause = useCallback(() => {
    stopDetectionLoop()
    const video = videoRef.current
    if (video && !video.ended) {
      setPlaybackStatus('paused')
    }
  }, [stopDetectionLoop])

  const handleEnded = useCallback(() => {
    stopDetectionLoop()
    setPlaybackStatus('ended')
  }, [stopDetectionLoop])

  const handleSeeked = useCallback(() => {
    const video = videoRef.current
    if (!video || !video.paused) {
      return
    }
    lastVideoTimeRef.current = -1
    processCurrentVideoFrame()
  }, [processCurrentVideoFrame])

  const handleVideoError = useCallback(() => {
    if (!objectUrlRef.current) {
      return
    }
    stopDetectionLoop()
    clearPoseCanvas(canvasRef.current)
    revokeCurrentObjectUrl()
    setVideoSrc(null)
    setVisibilityState(null)
    setPlaybackStatus('error')
    setVideoError(
      'Unable to decode this video file. Please try another MP4 or WebM video.',
    )
  }, [revokeCurrentObjectUrl, stopDetectionLoop])

  const getPlaybackBadgeLabel = () => {
    switch (playbackStatus) {
      case 'loading':
        return 'Video: Loading...'
      case 'ready':
        return 'Video: Ready'
      case 'playing':
        return 'Video: Playing'
      case 'paused':
        return 'Video: Paused'
      case 'ended':
        return 'Video: Completed'
      case 'error':
        return 'Video: Invalid'
      default:
        return 'Video: None'
    }
  }

  const getVisibilityBadgeLabel = () => {
    if (!videoSrc) return 'No video loaded'
    if (modelStatus === 'loading') return 'Loading pose model...'
    if (modelStatus === 'error') return 'Model unavailable'
    if (!visibilityState) return 'Waiting for playback...'
    if (visibilityState.status === 'visible') return 'Pose tracked'
    if (visibilityState.status === 'low_visibility') return 'Partial body visible'
    return 'No person detected'
  }

  const visibilityHint = getVideoVisibilityHint(visibilityState)

  return (
    <div className={`pose-video ${className}`.trim()}>
      {showStatus && (
        <div className="pose-video__status-bar" aria-live="polite">
          <span className={`pose-video__badge pose-video__badge--${modelStatus}`}>
            Model:{' '}
            {modelStatus === 'ready'
              ? 'Ready'
              : modelStatus === 'loading'
                ? 'Loading...'
                : 'Error'}
          </span>

          <span className={`pose-video__badge pose-video__badge--vid-${playbackStatus}`}>
            {getPlaybackBadgeLabel()}
          </span>

          <span
            className={`pose-video__badge pose-video__badge--vis-${
              visibilityState?.status ?? 'idle'
            }`}
          >
            {getVisibilityBadgeLabel()}
          </span>
        </div>
      )}

      {!file && (
      <div className="pose-video__upload-bar">
        <label htmlFor={fileInputId} className="pose-video__file-label">
          Upload Video (MP4 / WebM)
        </label>
        <input
          id={fileInputId}
          ref={fileInputRef}
          type="file"
          accept="video/mp4,video/webm,video/*"
          className="pose-video__file-input"
          onChange={handleFileChange}
        />

        {fileName && (
          <span className="pose-video__file-name" title={fileName}>
            {fileName}
          </span>
        )}

        {(videoSrc || videoError) && (
          <button
            type="button"
            className="pose-video__btn pose-video__btn--secondary"
            onClick={clearUploadedVideo}
          >
            Clear Video
          </button>
        )}
      </div>
      )}

      {modelError && (
        <div className="pose-video__alert pose-video__alert--error" role="alert">
          <span>{modelError}</span>
          <button
            type="button"
            className="pose-video__btn pose-video__btn--secondary"
            onClick={loadPoseModel}
          >
            Retry Model
          </button>
        </div>
      )}

      {videoError && (
        <div className="pose-video__alert pose-video__alert--error" role="alert">
          <span>{videoError}</span>
        </div>
      )}

      <div
        className="pose-video__stage"
        style={{ aspectRatio: `${videoDimensions.width} / ${videoDimensions.height}` }}
      >
        <video
          ref={videoRef}
          src={videoSrc ?? undefined}
          className="pose-video__video"
          controls={Boolean(videoSrc)}
          playsInline
          onLoadedMetadata={handleLoadedMetadata}
          onLoadedData={handleLoadedData}
          onPlay={handlePlay}
          onPause={handlePause}
          onEnded={handleEnded}
          onSeeked={handleSeeked}
          onError={handleVideoError}
        />
        <canvas ref={canvasRef} className="pose-video__canvas" />

        {!videoSrc && (
          <div className="pose-video__placeholder">
            <p className="pose-video__placeholder-title">No video selected</p>
            <p className="pose-video__placeholder-subtitle">
              Upload an MP4 or WebM video file to run frame-by-frame pose detection.
            </p>
          </div>
        )}

        {videoSrc &&
          modelStatus === 'ready' &&
          visibilityState &&
          visibilityState.status !== 'visible' && (
            <div className="pose-video__visibility-hint" role="status">
              {visibilityHint}
            </div>
          )}
      </div>
    </div>
  )
}

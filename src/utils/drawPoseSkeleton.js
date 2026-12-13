import { DrawingUtils, PoseLandmarker } from '@mediapipe/tasks-vision'
import { DEFAULT_VISIBILITY_THRESHOLD } from '../constants/poseLandmarks.js'

/**
 * Clears the skeleton overlay canvas.
 */
export function clearPoseCanvas(canvas) {
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
}

/**
 * Draws the official MediaPipe pose connections and visible joints onto the overlay canvas.
 * Expects `canvas.width` and `canvas.height` to match `video.videoWidth` and `video.videoHeight`.
 */
export function drawPoseSkeleton({
  canvas,
  drawingUtils,
  landmarks,
  minVisibilityScore = DEFAULT_VISIBILITY_THRESHOLD,
}) {
  if (!canvas || !drawingUtils) return

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.clearRect(0, 0, canvas.width, canvas.height)

  if (!Array.isArray(landmarks) || landmarks.length === 0) {
    return
  }

  const isJointVisible = (index) => {
    const point = landmarks[index]
    return Boolean(point && (point.visibility ?? 0) >= minVisibilityScore)
  }

  // Draw only official connections whose both endpoints meet the visibility threshold.
  const visibleConnections = PoseLandmarker.POSE_CONNECTIONS.filter(
    ({ start, end }) => isJointVisible(start) && isJointVisible(end),
  )

  // Filter joints separately for dot rendering while keeping the full `landmarks`
  // array intact for `drawConnectors` (which indexes into `landmarks`).
  const visibleLandmarks = landmarks.filter(
    (point) => (point.visibility ?? 0) >= minVisibilityScore,
  )

  if (visibleConnections.length > 0) {
    drawingUtils.drawConnectors(landmarks, visibleConnections, {
      color: '#38bdf8',
      lineWidth: 3,
    })
  }

  if (visibleLandmarks.length > 0) {
    drawingUtils.drawLandmarks(visibleLandmarks, {
      color: '#ffffff',
      fillColor: '#0ea5e9',
      lineWidth: 1.5,
      radius: 4,
    })
  }
}

/**
 * Creates a reusable DrawingUtils instance for a 2D canvas.
 */
export function createPoseDrawingUtils(canvas) {
  if (!canvas) return null
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  return new DrawingUtils(ctx)
}

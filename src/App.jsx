import { useCallback, useRef, useState } from 'react'
import PoseCamera from './components/PoseCamera'
import PoseVideo from './components/PoseVideo'
import { getPoseLandmarkName } from './constants/poseLandmarks'

function App() {
  const [mode, setMode] = useState('camera')

  const [landmarkSummary, setLandmarkSummary] = useState({
    timestamp: null,
    count: 0,
    previewJoints: [],
  })

  const lastUiUpdateRef = useRef(0)

  const handleLandmarks = useCallback((payload) => {
    const now = performance.now()

    if (now - lastUiUpdateRef.current < 200) {
      return
    }

    lastUiUpdateRef.current = now

    const previewIndices = [0, 11, 12, 23, 24]

    const previewJoints = previewIndices
      .map((index) => {
        const point = payload.landmarks[index]

        if (!point) return null

        return {
          index,
          name: getPoseLandmarkName(index),
          ...point,
        }
      })
      .filter(Boolean)

    setLandmarkSummary({
      timestamp: Math.round(payload.timestamp),
      count: payload.landmarks.length,
      previewJoints,
    })
  }, [])

  const switchMode = (newMode) => {
    setMode(newMode)

    setLandmarkSummary({
      timestamp: null,
      count: 0,
      previewJoints: [],
    })

    lastUiUpdateRef.current = 0
  }

  return (
    <main
      style={{
        padding: '1.5rem',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      <header
        style={{
          marginBottom: '1.5rem',
          textAlign: 'center',
        }}
      >
        <h1>MoveMate</h1>

        <p>
          AI-powered movement screening using MediaPipe Pose Detection
        </p>
      </header>

      <section
        style={{
          display: 'flex',
          justifyContent: 'center',
          gap: '1rem',
          marginBottom: '1.5rem',
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          onClick={() => switchMode('camera')}
          disabled={mode === 'camera'}
        >
          Live Camera
        </button>

        <button
          type="button"
          onClick={() => switchMode('video')}
          disabled={mode === 'video'}
        >
          Upload Video
        </button>
      </section>

      <section>
        {mode === 'camera' ? (
          <PoseCamera onLandmarks={handleLandmarks} />
        ) : (
          <PoseVideo onLandmarks={handleLandmarks} />
        )}
      </section>

      <section
        aria-label="Landmark detection summary"
        style={{
          maxWidth: '960px',
          width: '100%',
          boxSizing: 'border-box',
          margin: '1.5rem auto 0',
          padding: '1rem',
          borderRadius: '0.5rem',
          border: '1px solid var(--border)',
          textAlign: 'left',
          fontSize: '0.85rem',
        }}
      >
        <h3>Pose Detection Summary</h3>

        <p>
          <strong>Last timestamp:</strong>{' '}
          {landmarkSummary.timestamp !== null
            ? `${landmarkSummary.timestamp} ms`
            : 'Waiting for detection'}
        </p>

        <p>
          <strong>Detected landmarks:</strong>{' '}
          {landmarkSummary.count} / 33
        </p>

        {landmarkSummary.previewJoints.length > 0 ? (
          <div
            style={{
              display: 'grid',
              gap: '0.4rem',
              fontFamily: 'monospace',
            }}
          >
            {landmarkSummary.previewJoints.map((joint) => (
              <div key={joint.index}>
                [{joint.index}] {joint.name}: x={joint.x.toFixed(3)},
                y={joint.y.toFixed(3)}, z={joint.z.toFixed(3)},
                visibility={joint.visibility.toFixed(2)}
              </div>
            ))}
          </div>
        ) : (
          <p>Waiting for detected pose landmarks...</p>
        )}
      </section>
    </main>
  )
}

export default App
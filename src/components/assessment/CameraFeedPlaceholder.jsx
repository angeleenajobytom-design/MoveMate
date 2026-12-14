import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, ScanLine, Video } from 'lucide-react';
import { ASSESSMENT_STATUS } from '../../contracts/integrationContracts';
import { StatusBadge } from '../common/StatusBadge';
import './CameraFeedPlaceholder.css';

/**
 * CameraFeedPlaceholder
 * ---------------------
 * Clearly defined webcam + MediaPipe skeleton overlay container.
 *
 * Integration options for the Pose Detection teammate:
 * 1. Pass a drop-in component via `CameraComponent` prop to replace this
 *    placeholder entirely.
 * 2. Or attach `videoRef`, `canvasRef`, and `onStreamReady` / `overlaySlot`
 *    to render MediaPipe pose landmarks directly onto the overlay <canvas>.
 *
 * NOTE: This component intentionally does NOT run any fake pose detection
 * or draw simulated landmarks.
 */
export function CameraFeedPlaceholder({
  status = ASSESSMENT_STATUS.IDLE,
  CameraComponent = null,
  videoRef: externalVideoRef = null,
  canvasRef: externalCanvasRef = null,
  overlaySlot = null,
  enableWebcamPreview = true,
  onStreamReady,
  onCameraError,
  onLandmarks,
  onStatusChange,
}) {
  const internalVideoRef = useRef(null);
  const internalCanvasRef = useRef(null);
  const videoRef = externalVideoRef || internalVideoRef;
  const canvasRef = externalCanvasRef || internalCanvasRef;

  const [streamStatus, setStreamStatus] = useState({
    state: 'standby', // 'standby' | 'streaming' | 'unavailable'
    error: '',
  });

  const isActive = status === ASSESSMENT_STATUS.ACTIVE;
  const hasMediaApi =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

  useEffect(() => {
    if (CameraComponent || !enableWebcamPreview || !isActive || !hasMediaApi) {
      return undefined;
    }

    let activeStream = null;
    let isCancelled = false;

    const videoEl = videoRef.current;

    const stopStream = () => {
      if (activeStream) {
        activeStream.getTracks().forEach((track) => track.stop());
        activeStream = null;
      }
      if (videoEl) {
        videoEl.srcObject = null;
      }
    };

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      .then((stream) => {
        if (isCancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        activeStream = stream;
        if (videoEl) {
          videoEl.srcObject = stream;
        }
        setStreamStatus({ state: 'streaming', error: '' });
        onStreamReady?.(stream, videoEl, canvasRef.current);
      })
      .catch((err) => {
        if (isCancelled) return;
        const message =
          err?.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow webcam access to preview video.'
            : 'No active webcam detected. Connect a camera or attach the MediaPipe module.';
        setStreamStatus({ state: 'unavailable', error: message });
        onCameraError?.(message);
      });

    return () => {
      isCancelled = true;
      stopStream();
    };
  }, [
    CameraComponent,
    enableWebcamPreview,
    isActive,
    hasMediaApi,
    videoRef,
    canvasRef,
    onStreamReady,
    onCameraError,
  ]);

  const effectiveCameraState = !isActive
    ? 'standby'
    : !hasMediaApi
    ? 'unavailable'
    : streamStatus.state;

  const effectiveCameraError = !isActive
    ? ''
    : !hasMediaApi
    ? 'Browser webcam API is unavailable in this environment.'
    : streamStatus.error;

  // Allow direct drop-in replacement by the MediaPipe team
if (CameraComponent) {
  return (
    <div className="mm-camera-shell mm-card">
      <CameraComponent
        onLandmarks={onLandmarks}
        onStatusChange={onStatusChange}
      />
    </div>
  );
}

  return (
    <div className="mm-camera-shell mm-card" data-testid="camera-feed-placeholder">
      <div className="mm-camera-viewport">
        {/* Real browser webcam feed element (ready for MediaPipe video input) */}
        <video
          ref={videoRef}
          className={`mm-camera-video ${effectiveCameraState === 'streaming' ? 'is-visible' : ''}`}
          autoPlay
          playsInline
          muted
        />

        {/* Dedicated MediaPipe Skeleton Overlay Canvas */}
        <canvas
          ref={canvasRef}
          className="mm-skeleton-overlay"
          aria-label="MediaPipe skeleton overlay canvas"
        />

        {/* Optional JSX overlay slot for landmarks/angles HUD */}
        {overlaySlot && (
          <div className="mm-camera-custom-overlay">{overlaySlot}</div>
        )}

        {/* Corner framing guides */}
        <div className="mm-camera-reticle" aria-hidden="true">
          <span className="mm-reticle-corner is-tl" />
          <span className="mm-reticle-corner is-tr" />
          <span className="mm-reticle-corner is-bl" />
          <span className="mm-reticle-corner is-br" />
        </div>

        {/* Top HUD Bar */}
        <div className="mm-camera-hud">
          <StatusBadge
            status={status}
            label={
              effectiveCameraState === 'streaming'
                ? 'Webcam Live'
                : isActive
                ? 'Camera Standby'
                : 'Webcam Display Area'
            }
            icon={Video}
          />
          <span className="mm-overlay-tag">
            <ScanLine size={13} />
            <span>MediaPipe Skeleton Overlay Slot</span>
          </span>
        </div>

        {/* Placeholder state when webcam stream is not actively displaying */}
        {effectiveCameraState !== 'streaming' && (
          <div className="mm-camera-placeholder-state">
            <div className="mm-camera-placeholder-icon" aria-hidden="true">
              {effectiveCameraState === 'unavailable' ? (
                <CameraOff size={28} />
              ) : (
                <Camera size={28} />
              )}
            </div>
            <h3>
              {effectiveCameraState === 'unavailable'
                ? 'Camera Feed Unavailable'
                : 'Camera & MediaPipe Placeholder'}
            </h3>
            <p>
              {effectiveCameraState === 'unavailable'
                ? effectiveCameraError
                : 'Press Start Assessment to activate the webcam display. The MediaPipe pose-detection component mounts directly onto this video & canvas overlay.'}
            </p>
            <code className="mm-camera-contract-tag">
              Integration Slot: CameraComponent | videoRef + canvasRef
            </code>
          </div>
        )}
      </div>
    </div>
  );
}

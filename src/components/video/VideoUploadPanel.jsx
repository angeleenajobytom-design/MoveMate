import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  FileVideo,
  FolderOpen,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { VIDEO_UPLOAD_CONSTRAINTS } from '../../contracts/integrationContracts';
import { formatFileSize, validateVideoFile } from '../../services/videoAssessmentApi';
import './VideoUploadPanel.css';

export function VideoUploadPanel({
  selectedFile = null,
  onFileSelect,
  onRemoveFile,
  disabled = false,
  maxFileSizeBytes = VIDEO_UPLOAD_CONSTRAINTS.MAX_FILE_SIZE_BYTES,
}) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState('');

  const previewUrl = useMemo(() => {
    if (!selectedFile) return '';
    return URL.createObjectURL(selectedFile);
  }, [selectedFile]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleCandidateFile = (file) => {
    if (!file || disabled) return;
    const { valid, error } = validateVideoFile(file, maxFileSizeBytes);
    if (!valid) {
      setValidationError(error);
      return;
    }
    setValidationError('');
    onFileSelect?.(file);
  };

  const handleInputChange = (event) => {
    const file = event.target.files?.[0];
    handleCandidateFile(file);
    // Reset input value so picking the same file again still triggers onChange
    event.target.value = '';
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (disabled) return;
    const file = event.dataTransfer?.files?.[0];
    handleCandidateFile(file);
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!disabled && !isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const openFileBrowser = () => {
    if (disabled) return;
    inputRef.current?.click();
  };

  const handleRemove = () => {
    setValidationError('');
    onRemoveFile?.();
  };

  const maxMb = Math.round(maxFileSizeBytes / (1024 * 1024));

  return (
    <section className="mm-card mm-video-upload">
      <input
        ref={inputRef}
        type="file"
        accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
        className="mm-sr-only"
        onChange={handleInputChange}
        disabled={disabled}
      />

      {!selectedFile ? (
        <div
          className={`mm-dropzone ${isDragging ? 'is-dragging' : ''} ${
            disabled ? 'is-disabled' : ''
          }`}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          role="region"
          aria-label="Exercise video upload dropzone"
        >
          <div className="mm-dropzone__icon" aria-hidden="true">
            <UploadCloud size={28} />
          </div>
          <h2 className="mm-dropzone__title">Drag &amp; Drop Your Exercise Video</h2>
          <p className="mm-dropzone__subtitle">
            Upload a full-body recording for AI pose detection and biomechanical analysis.
          </p>

          <button
            type="button"
            className="mm-btn mm-btn--primary"
            onClick={openFileBrowser}
            disabled={disabled}
          >
            <FolderOpen size={17} />
            <span>Browse Files</span>
          </button>

          <div className="mm-dropzone__rules">
            <span>Supported formats: MP4, MOV, WebM</span>
            <span>Max file size: {maxMb} MB</span>
          </div>
        </div>
      ) : (
        <div className="mm-video-preview-wrap">
          <div className="mm-video-file-bar">
            <div className="mm-video-file-bar__info">
              <span className="mm-video-file-bar__icon" aria-hidden="true">
                <FileVideo size={20} />
              </span>
              <div className="mm-video-file-bar__text">
                <span className="mm-video-file-bar__name">{selectedFile.name}</span>
                <span className="mm-video-file-bar__meta mono-value">
                  {formatFileSize(selectedFile.size)} ·{' '}
                  {(selectedFile.type || 'video').replace('video/', '').toUpperCase()}
                </span>
              </div>
            </div>

            <div className="mm-video-file-bar__actions">
              <button
                type="button"
                className="mm-btn mm-btn--secondary mm-btn--sm"
                onClick={openFileBrowser}
                disabled={disabled}
              >
                <RefreshCw size={14} />
                <span>Upload Another Video</span>
              </button>
              <button
                type="button"
                className="mm-btn mm-btn--danger mm-btn--sm"
                onClick={handleRemove}
                disabled={disabled}
              >
                <Trash2 size={14} />
                <span>Remove Video</span>
              </button>
            </div>
          </div>

          <div className="mm-video-player-frame">
            <video
              key={previewUrl}
              src={previewUrl}
              controls
              playsInline
              className="mm-video-player"
            />
          </div>
        </div>
      )}

      {validationError && (
        <div className="mm-upload-error" role="alert">
          <AlertTriangle size={17} aria-hidden="true" />
          <span>{validationError}</span>
        </div>
      )}
    </section>
  );
}

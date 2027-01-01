import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, FileText, UploadCloud } from "lucide-react";
import Button from "../../../components/ui/Button.jsx";
import DocumentViewerModal from "../../admin/components/DocumentViewerModal.jsx";
import { validateCertificateFile } from "../utils/profileValidation.js";

export default function CertificateUpload({
  onChange,
  existingCertificate = null,
  viewUrl = "",
  isUploading = false,
  uploadProgress = null,
  error = "",
  label = "Hostel certificate (PDF, JPG, or PNG, max 5 MB)",
  dropzoneText = "Upload hostel allotment letter or certificate",
  updateLabel = "Update certificate",
  documentLabel = "hostel certificate",
  uploadingText = "Uploading certificate...",
}) {
  const inputId = useId();
  const fileInputRef = useRef(null);
  const [localError, setLocalError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewName, setPreviewName] = useState("");
  const [previewKind, setPreviewKind] = useState("");
  const [savedImageFailed, setSavedImageFailed] = useState(false);
  const [viewerDoc, setViewerDoc] = useState(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const savedUrl = existingCertificate?.url || "";
  const effectiveViewUrl = viewUrl || savedUrl;

  useEffect(() => {
    setSavedImageFailed(false);
  }, [savedUrl, viewUrl]);

  function clearPreview() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl("");
    setPreviewName("");
    setPreviewKind("");
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0] || null;
    if (!file) {
      setLocalError("");
      clearPreview();
      onChange?.(null);
      return;
    }

    const validationError = validateCertificateFile(file);
    if (validationError) {
      setLocalError(validationError);
      clearPreview();
      event.target.value = "";
      return;
    }

    setLocalError("");
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    const nextKind = file.type === "application/pdf" ? "pdf" : "image";
    const nextUrl = typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : "";
    setPreviewKind(nextKind);
    setPreviewName(file.name);
    setPreviewUrl(nextUrl);
    onChange?.(file);
  }

  const savedIsPdf =
    existingCertificate?.mimeType === "application/pdf" ||
    existingCertificate?.format === "pdf" ||
    /\.pdf(?:[?#]|$)/i.test(savedUrl);
  const displayError = localError || error;
  const progressValue =
    typeof uploadProgress === "number" ? Math.max(0, Math.min(100, uploadProgress)) : 0;

  function openSavedViewer() {
    if (!effectiveViewUrl) return;
    setViewerDoc({
      label: documentLabel.charAt(0).toUpperCase() + documentLabel.slice(1),
      url: effectiveViewUrl,
      mimeType: existingCertificate?.mimeType || (savedIsPdf ? "application/pdf" : "image/jpeg"),
      format: existingCertificate?.format || (savedIsPdf ? "pdf" : ""),
    });
  }

  return (
    <div className="certificate-upload">
      <label htmlFor={inputId} className="field-label">
        {label}
      </label>
      <input
        ref={fileInputRef}
        id={inputId}
        type="file"
        accept=".pdf,image/jpeg,image/png"
        disabled={isUploading}
        aria-invalid={displayError ? true : undefined}
        className="sr-only"
        onChange={handleFileChange}
      />

      {savedUrl ? (
        <div className="certificate-actions-row">
          <Button
            type="button"
            variant="secondary"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <UploadCloud size={17} aria-hidden="true" />
            <span>{updateLabel}</span>
          </Button>
        </div>
      ) : (
        <div
          className="certificate-dropzone"
          role="button"
          tabIndex={0}
          onClick={() => {
            if (!isUploading) fileInputRef.current?.click();
          }}
          onKeyDown={(event) => {
            if ((event.key === "Enter" || event.key === " ") && !isUploading) {
              event.preventDefault();
              fileInputRef.current?.click();
            }
          }}
        >
          <div className="certificate-dropzone-head" aria-hidden="true">
            <UploadCloud size={22} />
            <span>{dropzoneText}</span>
          </div>
          <span className="field-hint">PDF, JPG, or PNG up to 5 MB</span>
        </div>
      )}

      {displayError && (
        <span className="field-error" role="alert">
          <AlertCircle size={15} aria-hidden="true" />
          <span>{displayError}</span>
        </span>
      )}

      {isUploading && (
        <div className="upload-progress">
          <div className="profile-progress-meta">
            <span className="field-hint">{uploadingText}</span>
            <span className="field-hint">{progressValue}%</span>
          </div>
          <div
            className="profile-progress-track"
            role="progressbar"
            aria-label={`${documentLabel.charAt(0).toUpperCase()}${documentLabel.slice(1)} upload progress`}
            aria-valuenow={progressValue}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="profile-progress-fill" style={{ width: `${progressValue}%` }} />
          </div>
        </div>
      )}

      {previewName ? (
        <div className="certificate-preview">
          {previewKind === "image" && previewUrl ? (
            <img
              src={previewUrl}
              alt={`Selected ${documentLabel} preview`}
              className="camera-preview"
            />
          ) : previewKind === "pdf" && previewUrl ? (
            <iframe
              src={previewUrl}
              title={`Selected ${documentLabel} PDF preview`}
              className="pdf-preview"
            />
          ) : null}
          <p className="field-hint">Selected file: {previewName}</p>
        </div>
      ) : savedUrl ? (
        <div className="certificate-preview">
          {savedIsPdf ? (
            <div className="certificate-actions-row">
              <span
                className="field-hint"
                style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}
              >
                <FileText size={16} aria-hidden="true" />
                {`Uploaded PDF ${documentLabel.replace(/^hostel\s+/i, "")}`}
              </span>
              <Button type="button" variant="secondary" onClick={openSavedViewer}>
                {`View uploaded PDF ${documentLabel.replace(/^hostel\s+/i, "")}`}
              </Button>
            </div>
          ) : savedImageFailed ? (
            <p className="field-error" role="alert">
              Document unavailable — please re-upload.
            </p>
          ) : (
            <div className="form-stack">
              <img
                src={savedUrl}
                alt={`Uploaded ${documentLabel}`}
                className="camera-preview"
                onError={() => setSavedImageFailed(true)}
                onClick={openSavedViewer}
                style={{ cursor: "pointer" }}
              />
              <Button type="button" variant="secondary" onClick={openSavedViewer}>
                {`View ${documentLabel}`}
              </Button>
            </div>
          )}
        </div>
      ) : null}

      <DocumentViewerModal document={viewerDoc} onClose={() => setViewerDoc(null)} />
    </div>
  );
}

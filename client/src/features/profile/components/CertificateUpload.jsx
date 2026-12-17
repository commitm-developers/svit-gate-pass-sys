import { useEffect, useState } from "react";
import { UploadCloud } from "lucide-react";
import Input from "../../../components/ui/Input.jsx";
import { validateCertificateFile } from "../utils/profileValidation.js";

export default function CertificateUpload({
  onChange,
  existingCertificate = null,
  isUploading = false,
  uploadProgress = null,
  error = "",
}) {
  const [localError, setLocalError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewName, setPreviewName] = useState("");
  const [previewKind, setPreviewKind] = useState("");

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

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

  const savedUrl = existingCertificate?.url || "";
  const savedIsPdf = existingCertificate?.mimeType === "application/pdf" || /\.pdf/i.test(savedUrl);
  const displayError = localError || error;
  const progressValue =
    typeof uploadProgress === "number" ? Math.max(0, Math.min(100, uploadProgress)) : 0;

  return (
    <div className="certificate-upload">
      <div className="certificate-dropzone">
        <div className="certificate-dropzone-head" aria-hidden="true">
          <UploadCloud size={22} />
          <span>Upload hostel fee receipt or allotment letter</span>
        </div>
        <Input
          label="Hostel certificate (PDF, JPG, or PNG, max 5 MB)"
          type="file"
          accept=".pdf,image/jpeg,image/png"
          disabled={isUploading}
          error={displayError}
          onChange={handleFileChange}
        />
      </div>

      {isUploading && (
        <div className="upload-progress">
          <div className="profile-progress-meta">
            <span className="field-hint">Uploading certificate...</span>
            <span className="field-hint">{progressValue}%</span>
          </div>
          <div
            className="profile-progress-track"
            role="progressbar"
            aria-label="Certificate upload progress"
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
              alt="Selected hostel certificate preview"
              className="camera-preview"
            />
          ) : previewKind === "pdf" && previewUrl ? (
            <iframe
              src={previewUrl}
              title="Selected hostel certificate PDF preview"
              className="pdf-preview"
            />
          ) : null}
          <p className="field-hint">Selected file: {previewName}</p>
        </div>
      ) : savedUrl ? (
        <div className="certificate-preview">
          {savedIsPdf ? (
            <>
              <iframe
                src={savedUrl}
                title="Uploaded hostel certificate PDF preview"
                className="pdf-preview"
              />
              <a href={savedUrl} target="_blank" rel="noreferrer" className="certificate-link">
                View uploaded PDF certificate
              </a>
            </>
          ) : (
            <img src={savedUrl} alt="Uploaded hostel certificate" className="camera-preview" />
          )}
        </div>
      ) : null}
    </div>
  );
}

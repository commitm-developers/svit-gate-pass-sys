import { useEffect, useState } from "react";
import Input from "../../../components/ui/Input.jsx";
import { validateCertificateFile } from "../utils/profileValidation.js";

export default function CertificateUpload({
  onChange,
  existingCertificate = null,
  isUploading = false,
  error = "",
}) {
  const [localError, setLocalError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewName, setPreviewName] = useState("");
  const [isImagePreview, setIsImagePreview] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function handleFileChange(event) {
    const file = event.target.files?.[0] || null;
    if (!file) {
      setLocalError("");
      onChange?.(null);
      return;
    }

    const validationError = validateCertificateFile(file);
    if (validationError) {
      setLocalError(validationError);
      return;
    }

    setLocalError("");
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    const nextIsImage = file.type.startsWith("image/");
    setIsImagePreview(nextIsImage);
    setPreviewName(file.name);
    setPreviewUrl(nextIsImage ? URL.createObjectURL(file) : "");
    onChange?.(file);
  }

  const savedUrl = existingCertificate?.url || "";
  const savedIsPdf = existingCertificate?.mimeType === "application/pdf" || /\.pdf/i.test(savedUrl);
  const displayError = localError || error;

  return (
    <div className="certificate-upload">
      <Input
        label="Hostel certificate (PDF, JPG, or PNG, max 5 MB)"
        type="file"
        accept=".pdf,image/jpeg,image/png"
        disabled={isUploading}
        error={displayError}
        onChange={handleFileChange}
      />
      {isUploading && <p className="field-hint">Uploading certificate...</p>}

      {previewUrl ? (
        <div className="certificate-preview">
          {isImagePreview ? (
            <img
              src={previewUrl}
              alt="Selected hostel certificate preview"
              className="camera-preview"
            />
          ) : (
            <p className="field-hint">Selected file: {previewName}</p>
          )}
        </div>
      ) : previewName ? (
        <p className="field-hint">Selected file: {previewName}</p>
      ) : savedUrl ? (
        <div className="certificate-preview">
          {savedIsPdf ? (
            <a href={savedUrl} target="_blank" rel="noreferrer" className="certificate-link">
              View uploaded PDF certificate
            </a>
          ) : (
            <img src={savedUrl} alt="Uploaded hostel certificate" className="camera-preview" />
          )}
        </div>
      ) : null}
    </div>
  );
}

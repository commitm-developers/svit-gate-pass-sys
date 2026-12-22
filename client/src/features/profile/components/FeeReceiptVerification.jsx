import { useState } from "react";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";
import { useVerifyFeeReceipt } from "../hooks/useProfile.js";
import { extractProfileApiError, validateCertificateFile } from "../utils/profileValidation.js";

function formatAmount(value) {
  const amount = Number(String(value ?? "").replace(/,/g, ""));
  return Number.isFinite(amount) ? `₹${amount.toLocaleString("en-IN")}` : "Not available";
}
export default function FeeReceiptVerification() {
  const verifyReceipt = useVerifyFeeReceipt();

  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [progress, setProgress] = useState(null);
  const [verification, setVerification] = useState(null);

  function handleFileChange(event) {
    const selectedFile = event.target.files?.[0] || null;

    setFileError("");
    setUploadError("");
    setVerification(null);

    if (!selectedFile) {
      setFile(null);
      return;
    }

    const validationError = validateCertificateFile(selectedFile);

    if (validationError) {
      setFile(null);
      setFileError(validationError);
      event.target.value = "";
      return;
    }

    setFile(selectedFile);
  }

  async function handleVerify() {
    if (!file) {
      setFileError("Please select your fee receipt first.");
      return;
    }

    setUploadError("");
    setVerification(null);
    setProgress(0);

    try {
      const response = await verifyReceipt.mutateAsync({
        file,
        onProgress: setProgress,
      });

      setVerification(response?.verification?.data || null);
    } catch (error) {
      setUploadError(extractProfileApiError(error).message);
    } finally {
      setProgress(null);
    }
  }

  const extracted = verification?.extracted_fields || {};
  const feeValidation = verification?.fee_validation || {};
  const checks = feeValidation.checks || {};

  return (
    <div className="certificate-upload">
      <h3>Fee Receipt Verification</h3>
      <p className="field-hint">
        Upload your SB Collect fee receipt. AI will extract the details and check the fee amounts
        against the required criteria.
      </p>

      <Input
        label="Fee receipt (PDF, JPG, or PNG, max 5 MB)"
        type="file"
        accept=".pdf,image/jpeg,image/png"
        disabled={verifyReceipt.isPending}
        error={fileError || uploadError}
        onChange={handleFileChange}
      />

      {file && <p className="field-hint">Selected file: {file.name}</p>}

      {verifyReceipt.isPending && (
        <div className="upload-progress">
          <div className="profile-progress-meta">
            <span className="field-hint">Analyzing receipt...</span>
            <span className="field-hint">{typeof progress === "number" ? `${progress}%` : ""}</span>
          </div>
          <div
            className="profile-progress-track"
            role="progressbar"
            aria-label="Receipt upload progress"
            aria-valuenow={progress ?? 0}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="profile-progress-fill" style={{ width: `${progress ?? 0}%` }} />
          </div>
        </div>
      )}

      <Button type="button" onClick={handleVerify} disabled={!file || verifyReceipt.isPending}>
        {verifyReceipt.isPending ? "Verifying..." : "Verify Fee Receipt"}
      </Button>

      {verification && (
        <div className="certificate-preview" aria-live="polite">
          <h4>Verification Results</h4>

          <p>
            <strong>Recommendation:</strong> {verification.recommendation || "MANUAL_REVIEW"}
          </p>

          <p>
            <strong>Document type:</strong> {verification.document_type || "Not identified"}
          </p>

          <p>
            <strong>Extraction method:</strong> {verification.extraction_method || "Not available"}
          </p>

          <h4>Extracted Fee Details</h4>

          <p>Hostel fee: {formatAmount(extracted.hostel_fee)}</p>
          <p>Mess fee: {formatAmount(extracted.mess_fee)}</p>
          <p>Tuition fee: {formatAmount(extracted.tuition_fee)}</p>
          <p>Total amount: {formatAmount(extracted.total_amount)}</p>
          <p>Calculated total: {formatAmount(feeValidation.calculated_total)}</p>

          <h4>Validation Checks</h4>

          {Object.keys(checks).length > 0 ? (
            <ul>
              {Object.entries(checks).map(([name, status]) => (
                <li key={name}>
                  <strong>{name.replaceAll("_", " ")}:</strong> {String(status)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="field-hint">No validation checks were returned.</p>
          )}

          <p className="field-hint">
            Admin decision required: {verification.admin_decision_required ? "Yes" : "No"}
          </p>

          <p className="field-hint">
            Payment authenticity confirmed:{" "}
            {verification.payment_authenticity_verified ? "Yes" : "No"}
          </p>

          <p className="field-hint">
            This is an AI-assisted document check, not confirmation that the payment was
            successfully received. Final approval requires an administrator.
          </p>
        </div>
      )}
    </div>
  );
}

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import ErrorState from "../../../components/common/ErrorState.jsx";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";
import Loader from "../../../components/ui/Loader.jsx";
import Modal from "../../../components/ui/Modal.jsx";
import { getStudentById, verifyStudentProfile } from "../api.js";
import DocumentViewerModal from "./DocumentViewerModal.jsx";

function getInlineDocumentUrl(studentId, docType) {
  return `/api/v1/admin/students/${studentId}/documents/${docType}`;
}

export default function StudentProfileModal({ studentId, onClose }) {
  const queryClient = useQueryClient();
  const [remarks, setRemarks] = useState("");
  const [remarksError, setRemarksError] = useState("");
  const [previewDoc, setPreviewDoc] = useState(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "student", studentId],
    queryFn: () => getStudentById(studentId),
    enabled: Boolean(studentId),
  });

  const verifyMutation = useMutation({
    mutationFn: (payload) => verifyStudentProfile(studentId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(["admin", "student", studentId], updated);
      queryClient.invalidateQueries({ queryKey: ["admin", "students"] });
      setRemarks("");
      setRemarksError("");
      toast.success("Student verification updated.");
    },
    onError: (error) => {
      toast.error(error?.response?.data?.error?.message || "Could not update verification status.");
    },
  });

  const student = data?.student;

  function handleDecision(status) {
    const trimmed = remarks.trim();
    if (status === "REJECTED" && !trimmed) {
      setRemarksError("Remarks are required when rejecting a profile.");
      return;
    }
    setRemarksError("");
    verifyMutation.mutate({ status, remarks: trimmed });
  }

  function handleClose() {
    setPreviewDoc(null);
    onClose?.();
  }

  return (
    <>
      <Modal open={Boolean(studentId)} title="Student profile" onClose={handleClose}>
        {isLoading ? (
          <Loader label="Loading student profile..." />
        ) : isError || !student ? (
          <ErrorState message="Could not load student profile." onRetry={refetch} />
        ) : (
          <div className="form-stack">
            <div className="student-detail-grid">
              <p>
                <strong>Full name:</strong> {student.fullName || "—"}
              </p>
              <p>
                <strong>Username:</strong> @{student.username}
              </p>
              <p>
                <strong>Email:</strong> {student.email}
              </p>
              <p>
                <strong>Phone:</strong> {student.phone || "—"}
              </p>
              <p>
                <strong>Enrollment:</strong> {student.enrollmentNumber || "—"}
              </p>
              <p>
                <strong>Department / Year:</strong>{" "}
                {[student.department, student.year ? `Year ${student.year}` : ""]
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </p>
              <p>
                <strong>Hostel / Room:</strong>{" "}
                {[student.hostelBlock, student.roomNumber].filter(Boolean).join(" · ") || "—"}
              </p>
              <p>
                <strong>Parent:</strong>{" "}
                {[student.parentName, student.parentPhone].filter(Boolean).join(" · ") || "—"}
              </p>
              <p>
                <strong>Permanent address:</strong> {student.permanentAddress || "—"}
              </p>
              <p>
                <strong>Verification:</strong> {student.verificationStatus || "PENDING"}
                {student.verificationRemarks ? ` — ${student.verificationRemarks}` : ""}
              </p>
            </div>

            <div className="profile-fields">
              {student.livePhoto?.url ? (
                <div>
                  <p className="field-label">Live photo</p>
                  <img
                    src={student.livePhoto.url}
                    alt={`${student.fullName || student.username} live photo`}
                    className="camera-preview"
                    draggable={false}
                    style={{ cursor: "zoom-in" }}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={() =>
                      setPreviewDoc({
                        label: "Live photo",
                        url: getInlineDocumentUrl(studentId, "livePhoto"),
                        mimeType: "image/jpeg",
                      })
                    }
                  />
                </div>
              ) : (
                <p className="field-hint">No live photo uploaded.</p>
              )}

              {student.hostelCertificate?.url ? (
                <div>
                  <p className="field-label">Hostel certificate</p>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() =>
                      setPreviewDoc({
                        label: "Hostel certificate",
                        url: getInlineDocumentUrl(studentId, "hostelCertificate"),
                        mimeType: student.hostelCertificate.mimeType,
                        format: student.hostelCertificate.format,
                      })
                    }
                  >
                    View hostel certificate
                  </Button>
                </div>
              ) : (
                <p className="field-hint">No hostel certificate uploaded.</p>
              )}

              {student.feeReceipt?.url ? (
                <div>
                  <p className="field-label">Fee receipt</p>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() =>
                      setPreviewDoc({
                        label: "Fee receipt",
                        url: getInlineDocumentUrl(studentId, "feeReceipt"),
                        mimeType: student.feeReceipt.mimeType,
                        format: student.feeReceipt.format,
                      })
                    }
                  >
                    View fee receipt
                  </Button>
                </div>
              ) : (
                <p className="field-hint">No fee receipt uploaded.</p>
              )}
            </div>

            <Input
              label="Verification remarks (required to reject)"
              name="remarks"
              value={remarks}
              onChange={(e) => {
                setRemarks(e.target.value);
                setRemarksError("");
              }}
              error={remarksError}
              placeholder="Optional note or rejection reason"
            />

            <div className="form-actions-row">
              <Button
                type="button"
                disabled={verifyMutation.isPending}
                onClick={() => handleDecision("VERIFIED")}
              >
                Verify profile
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={verifyMutation.isPending}
                onClick={() => handleDecision("REJECTED")}
              >
                Reject profile
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <DocumentViewerModal document={previewDoc} onClose={() => setPreviewDoc(null)} />
    </>
  );
}

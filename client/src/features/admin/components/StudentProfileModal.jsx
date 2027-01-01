import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import ErrorState from "../../../components/common/ErrorState.jsx";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";
import Loader from "../../../components/ui/Loader.jsx";
import Modal from "../../../components/ui/Modal.jsx";
import { getStudentById, verifyStudentProfile } from "../api.js";

export default function StudentProfileModal({ studentId, onClose }) {
  const queryClient = useQueryClient();
  const [remarks, setRemarks] = useState("");
  const [remarksError, setRemarksError] = useState("");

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

  return (
    <Modal open={Boolean(studentId)} title="Student profile" onClose={onClose}>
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
                />
              </div>
            ) : (
              <p className="field-hint">No live photo uploaded.</p>
            )}

            {student.hostelCertificate?.url ? (
              <div>
                <p className="field-label">Hostel certificate</p>
                <a
                  href={student.hostelCertificate.url}
                  target="_blank"
                  rel="noreferrer"
                  className="certificate-link"
                >
                  Open hostel certificate
                </a>
              </div>
            ) : (
              <p className="field-hint">No hostel certificate uploaded.</p>
            )}

            {student.feeReceipt?.url ? (
              <div>
                <p className="field-label">Fee receipt</p>
                <a
                  href={student.feeReceipt.url}
                  target="_blank"
                  rel="noreferrer"
                  className="certificate-link"
                >
                  Open fee receipt
                </a>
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
  );
}

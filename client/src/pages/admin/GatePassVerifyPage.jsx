import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import EmptyState from "../../components/common/EmptyState.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import PageHeader from "../../components/layout/PageHeader.jsx";
import Button from "../../components/ui/Button.jsx";
import Input from "../../components/ui/Input.jsx";
import Modal from "../../components/ui/Modal.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import Table from "../../components/ui/Table.jsx";
import { decideGatePass, getAdminGatePasses } from "../../features/admin/api.js";

const STATUS_TABS = [
  { label: "Pending", value: "PENDING" },
  { label: "Approved", value: "GENERATED" },
  { label: "Rejected", value: "REJECTED" },
  { label: "All", value: "" },
];

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

function statusBadge(status) {
  if (status === "GENERATED" || status === "OUT" || status === "RETURNED") {
    return (
      <span className="badge badge-complete">{status === "GENERATED" ? "APPROVED" : status}</span>
    );
  }
  if (status === "REJECTED" || status === "CANCELLED" || status === "EXPIRED") {
    return <span className="badge badge-rejected">{status}</span>;
  }
  return <span className="badge badge-incomplete">{status}</span>;
}

export default function GatePassVerifyPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("PENDING");
  const [page, setPage] = useState(1);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [expandedId, setExpandedId] = useState(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "gate-passes", { page, status: statusFilter }],
    queryFn: () => getAdminGatePasses({ page, limit: 20, status: statusFilter }),
  });

  const decisionMutation = useMutation({
    mutationFn: ({ id, decision, reason }) => decideGatePass(id, { decision, reason }),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "gate-passes"] });
      setRejectTarget(null);
      setRejectReason("");
      toast.success(
        variables.decision === "APPROVED"
          ? "Gate pass approved and QR issued."
          : "Gate pass request rejected.",
      );
    },
    onError: (error) => {
      toast.error(error?.response?.data?.error?.message || "Could not update gate pass status.");
    },
  });

  const passes = data?.passes || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <>
      <PageHeader
        title="GatePass Verify"
        description="Review gate pass requests and filter by Pending, Approved, or Rejected."
      />

      <div
        className="admin-filter-tabs content-section"
        role="tablist"
        aria-label="Filter gate passes by status"
      >
        {STATUS_TABS.map((tab) => (
          <Button
            key={tab.label}
            type="button"
            role="tab"
            aria-selected={statusFilter === tab.value}
            variant={statusFilter === tab.value ? "primary" : "secondary"}
            onClick={() => {
              setStatusFilter(tab.value);
              setPage(1);
            }}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <div className="stack content-section" role="status">
          <span className="sr-only">Loading gate pass requests...</span>
          <Skeleton variant="card" height="180px" />
        </div>
      ) : isError ? (
        <ErrorState message="Gate pass requests could not be loaded." onRetry={refetch} />
      ) : !passes.length ? (
        <EmptyState title="No gate pass requests found" />
      ) : (
        <>
          <div className="desktop-only-table">
            <Table
              headers={[
                "Student",
                "Pass #",
                "Reason / Destination",
                "Out / Return",
                "Status",
                "Action",
              ]}
              rows={passes.map((pass) => [
                <div key={`stu-${pass.id}`}>
                  <strong>{pass.student?.fullName || pass.student?.username || "Student"}</strong>
                  <div className="field-hint">
                    @{pass.student?.username || "—"}
                    {pass.student?.roomNumber ? ` · Room ${pass.student.roomNumber}` : ""}
                  </div>
                </div>,
                pass.passNumber,
                <div key={`reason-${pass.id}`}>
                  <div>{pass.purpose || "—"}</div>
                  <div className="field-hint">{pass.destination || ""}</div>
                </div>,
                <div key={`time-${pass.id}`}>
                  <div>{formatDateTime(pass.plannedOutAt)}</div>
                  <div className="field-hint">{formatDateTime(pass.expectedReturnAt)}</div>
                </div>,
                statusBadge(pass.status),
                pass.status === "PENDING" ? (
                  <div key={`act-${pass.id}`} className="form-actions-row">
                    <Button
                      type="button"
                      disabled={decisionMutation.isPending}
                      onClick={() =>
                        decisionMutation.mutate({
                          id: pass.id,
                          decision: "APPROVED",
                          reason: "",
                        })
                      }
                    >
                      Approve
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={decisionMutation.isPending}
                      onClick={() => {
                        setRejectTarget(pass);
                        setRejectReason("");
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                ) : (
                  <span key={`act-${pass.id}`} className="field-hint">
                    {pass.rejectionReason || "—"}
                  </span>
                ),
              ])}
            />
          </div>

          <div className="mobile-accordion-list">
            {passes.map((pass) => {
              const isOpen = expandedId === pass.id;
              return (
                <div key={pass.id} className="mobile-accordion-item" data-open={isOpen}>
                  <button
                    type="button"
                    className="mobile-accordion-summary"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedId(isOpen ? null : pass.id)}
                  >
                    <div className="mobile-accordion-title">
                      <strong>
                        {pass.student?.fullName || pass.student?.username || "Student"}
                      </strong>
                      <span>
                        {pass.passNumber}
                        {pass.student?.roomNumber ? ` · Room ${pass.student.roomNumber}` : ""}
                      </span>
                    </div>
                    <div className="mobile-accordion-meta">
                      {statusBadge(pass.status)}
                      <ChevronDown
                        size={18}
                        className="mobile-accordion-chevron"
                        aria-hidden="true"
                      />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="mobile-accordion-body">
                      <div className="mobile-accordion-grid">
                        <p>
                          <strong>Reason:</strong> {pass.purpose || "—"}
                        </p>
                        <p>
                          <strong>Destination:</strong> {pass.destination || "—"}
                        </p>
                        <p>
                          <strong>Out:</strong> {formatDateTime(pass.plannedOutAt)}
                        </p>
                        <p>
                          <strong>Return:</strong> {formatDateTime(pass.expectedReturnAt)}
                        </p>
                        {pass.rejectionReason && (
                          <p>
                            <strong>Rejection reason:</strong> {pass.rejectionReason}
                          </p>
                        )}
                      </div>

                      {pass.status === "PENDING" && (
                        <div className="mobile-accordion-actions">
                          <Button
                            type="button"
                            disabled={decisionMutation.isPending}
                            onClick={() =>
                              decisionMutation.mutate({
                                id: pass.id,
                                decision: "APPROVED",
                                reason: "",
                              })
                            }
                          >
                            Approve
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={decisionMutation.isPending}
                            onClick={() => {
                              setRejectTarget(pass);
                              setRejectReason("");
                            }}
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {pagination.totalPages > 1 && (
            <div className="pagination-row">
              <Button
                type="button"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} requests)
              </span>
              <Button
                type="button"
                variant="secondary"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}

      <Modal
        open={Boolean(rejectTarget)}
        title="Reject gate pass request"
        onClose={() => {
          setRejectTarget(null);
          setRejectReason("");
        }}
      >
        {rejectTarget && (
          <div className="form-stack">
            <p className="field-hint">
              Rejecting <strong>{rejectTarget.passNumber}</strong> for{" "}
              <strong>{rejectTarget.student?.fullName || rejectTarget.student?.username}</strong>.
            </p>
            <Input
              label="Rejection reason (optional)"
              name="rejectReason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Optional reason for rejecting"
            />
            <div className="form-actions-row">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReason("");
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={decisionMutation.isPending}
                onClick={() =>
                  decisionMutation.mutate({
                    id: rejectTarget.id,
                    decision: "REJECTED",
                    reason: rejectReason.trim(),
                  })
                }
              >
                Confirm reject
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

import { useState } from "react";
import { toast } from "sonner";
import ConfirmDialog from "../../../components/common/ConfirmDialog.jsx";
import EmptyState from "../../../components/common/EmptyState.jsx";
import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import { PASS_STATUS } from "../../../constants/passStatus.js";
import { useProfile } from "../../profile/hooks/useProfile.js";
import { useCancelPass, usePasses } from "../hooks/usePasses.js";
import { istDayEndISO, istDayStartISO } from "../../../utils/ist.js";
import PassCard from "./PassCard.jsx";
import ViewPassModal from "./ViewPassModal.jsx";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: PASS_STATUS.GENERATED, label: "Generated" },
  { value: PASS_STATUS.OUT, label: "Out" },
  { value: PASS_STATUS.OVERDUE, label: "Overdue" },
  { value: PASS_STATUS.RETURNED, label: "Returned" },
  { value: PASS_STATUS.EXPIRED, label: "Expired" },
  { value: PASS_STATUS.CANCELLED, label: "Cancelled" },
];

// Day filters are IST calendar days regardless of the device timezone.
function startOfDayISO(dateValue) {
  return dateValue ? istDayStartISO(dateValue) : undefined;
}

function endOfDayISO(dateValue) {
  return dateValue ? istDayEndISO(dateValue) : undefined;
}

export default function PassHistory() {
  const [statusFilter, setStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [passToView, setPassToView] = useState(null);
  const [passToCancel, setPassToCancel] = useState(null);

  const filters = {
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(fromDate ? { from: startOfDayISO(fromDate) } : {}),
    ...(toDate ? { to: endOfDayISO(toDate) } : {}),
    page,
    limit: 20,
  };

  const { data, isLoading, isError, refetch } = usePasses(filters);
  const { data: profileData } = useProfile();
  const student = profileData?.profile;
  const cancelPass = useCancelPass();

  const passes = data?.passes || [];
  const pagination = data?.pagination;
  const hasActiveFilters = Boolean(statusFilter || fromDate || toDate);

  function handleStatusChange(event) {
    setStatusFilter(event.target.value);
    setPage(1);
  }

  function handleFromChange(event) {
    setFromDate(event.target.value);
    setPage(1);
  }

  function handleToChange(event) {
    setToDate(event.target.value);
    setPage(1);
  }

  function clearFilters() {
    setStatusFilter("");
    setFromDate("");
    setToDate("");
    setPage(1);
  }

  async function confirmCancel() {
    if (!passToCancel) return;

    try {
      await cancelPass.mutateAsync(passToCancel.id);
      toast.success("Gate pass cancelled.");
    } catch (error) {
      toast.error(error.response?.data?.error?.message || "Could not cancel this gate pass.");
    } finally {
      setPassToCancel(null);
    }
  }

  return (
    <div className="stack">
      <div className="form-stack glass filter-panel">
        <div className="field">
          <label htmlFor="pass-status-filter">Status</label>
          <select
            id="pass-status-filter"
            className="sr-only"
            value={statusFilter}
            onChange={handleStatusChange}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value || "all"} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <div className="pill-filter-group" role="group" aria-label="Filter by status">
            {STATUS_OPTIONS.map((option) => {
              const active = statusFilter === option.value;
              return (
                <button
                  key={option.value || "all"}
                  type="button"
                  aria-pressed={active}
                  className={`pill-filter${active ? " pill-filter-active" : ""}`}
                  onClick={() => {
                    setStatusFilter(option.value);
                    setPage(1);
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="profile-fields">
          <Input label="From date" type="date" value={fromDate} onChange={handleFromChange} />
          <Input label="To date" type="date" value={toDate} onChange={handleToChange} />
        </div>
        {hasActiveFilters && (
          <div>
            <Button type="button" variant="secondary" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="stack" role="status">
          <span className="sr-only">Loading passes...</span>
          <Skeleton variant="card" height="160px" />
          <Skeleton variant="card" height="160px" />
        </div>
      ) : isError ? (
        <EmptyState
          title="Passes could not be loaded"
          description="Please try again later."
          action={
            <Button variant="secondary" onClick={() => refetch()}>
              Try again
            </Button>
          }
        />
      ) : !passes.length ? (
        <EmptyState
          title={hasActiveFilters ? "No passes match these filters" : "No gate passes yet"}
          description={
            hasActiveFilters
              ? "Try a different status or date range."
              : "Your submitted requests will show up here."
          }
        />
      ) : (
        <>
          <div className="stack">
            {passes.map((pass) => (
              <PassCard
                key={pass._id || pass.id}
                pass={pass}
                student={student}
                onView={setPassToView}
                onCancel={setPassToCancel}
                cancelDisabled={cancelPass.isPending}
              />
            ))}
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="pagination-row">
              <Button
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous page
              </Button>
              <span className="pagination-label">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <Button
                variant="secondary"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Next page
              </Button>
            </div>
          )}
        </>
      )}

      <ViewPassModal
        passId={passToView?.id || passToView?._id || null}
        fallbackPass={passToView}
        fallbackStudent={student}
        onClose={() => setPassToView(null)}
      />

      <ConfirmDialog
        open={Boolean(passToCancel)}
        title="Cancel this gate pass?"
        message="The QR code will stop working and this cannot be undone."
        onCancel={() => setPassToCancel(null)}
        onConfirm={confirmCancel}
      />
    </div>
  );
}

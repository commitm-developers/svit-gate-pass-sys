import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import ErrorState from "../../components/common/ErrorState.jsx";
import PageHeader from "../../components/layout/PageHeader.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import {
  createSecurityStaff,
  deactivateSecurityStaff,
  getSecurityById,
  getSecurityStaff,
  resetSecurityPassword,
} from "../../features/admin/api.js";
import SecurityForm from "../../features/admin/components/SecurityForm.jsx";
import SecurityList from "../../features/admin/components/SecurityList.jsx";
import SecurityProfileModal from "../../features/admin/components/SecurityProfileModal.jsx";

const ADMIN_ERROR_MESSAGES = {
  DUPLICATE_VALUE: "An account with that username or email already exists.",
  VALIDATION_ERROR: "Please fix the highlighted fields.",
  NOT_FOUND: "Security account was not found.",
  FORBIDDEN: "You do not have permission to manage security accounts.",
};

function parseAdminError(error, fallback) {
  const apiError = error?.response?.data?.error;
  const fieldErrors = {};
  if (Array.isArray(apiError?.details)) {
    for (const detail of apiError.details) {
      if (detail?.path && detail?.message && !fieldErrors[detail.path]) {
        fieldErrors[detail.path] = detail.message;
      }
    }
  }
  const message =
    (apiError?.code && ADMIN_ERROR_MESSAGES[apiError.code]) || apiError?.message || fallback;
  return { message, fieldErrors };
}

export default function SecurityStaffPage() {
  const queryClient = useQueryClient();
  const [serverFieldErrors, setServerFieldErrors] = useState({});
  const [deactivatingId, setDeactivatingId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);

  const query = useQuery({
    queryKey: ["admin", "security"],
    queryFn: () => getSecurityStaff(),
  });

  const detailQuery = useQuery({
    queryKey: ["admin", "security", selectedId],
    queryFn: () => getSecurityById(selectedId),
    enabled: Boolean(selectedId),
  });

  const createStaff = useMutation({
    mutationFn: (staff) => createSecurityStaff(staff),
    onSuccess: () => {
      setServerFieldErrors({});
      queryClient.invalidateQueries({ queryKey: ["admin", "security"] });
      toast.success("Security staff account created.");
    },
    onError: (error) => {
      const parsed = parseAdminError(error, "Could not add security staff.");
      setServerFieldErrors(parsed.fieldErrors);
      toast.error(parsed.message);
    },
  });

  const deactivateStaff = useMutation({
    mutationFn: (id) => deactivateSecurityStaff(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "security"] });
      toast.success("Security account deactivated.");
    },
    onError: (error) => {
      const parsed = parseAdminError(error, "Could not deactivate security account.");
      toast.error(parsed.message);
    },
    onSettled: () => setDeactivatingId(null),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: ({ id, password }) => resetSecurityPassword(id, { password }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "security"] });
      toast.success("Security password reset.");
    },
    onError: (error) => {
      const parsed = parseAdminError(error, "Could not reset security password.");
      toast.error(parsed.message);
    },
  });

  async function handleResetPassword(id, password) {
    try {
      await resetPasswordMutation.mutateAsync({ id, password });
      return true;
    } catch {
      return false;
    }
  }

  async function handleCreate(staff) {
    try {
      await createStaff.mutateAsync(staff);
      return true;
    } catch {
      return false;
    }
  }

  function handleDeactivate(id) {
    setDeactivatingId(id);
    deactivateStaff.mutate(id);
  }

  const accounts = query.data?.accounts || [];

  return (
    <>
      <PageHeader
        title="Security staff"
        description="Manage staff accounts with campus pass verification access."
      />
      <section className="content-section glass staff-form-card">
        <h2>Add staff member</h2>
        <SecurityForm
          onSubmit={handleCreate}
          isPending={createStaff.isPending}
          serverFieldErrors={serverFieldErrors}
        />
      </section>
      <section className="content-section">
        <h2>Staff accounts</h2>
        {query.isLoading ? (
          <div className="stack" role="status">
            <span className="sr-only">Loading staff...</span>
            <Skeleton variant="card" height="140px" />
          </div>
        ) : query.isError ? (
          <ErrorState message="Staff list could not be loaded." onRetry={query.refetch} />
        ) : (
          <SecurityList
            staff={accounts}
            onSelect={setSelectedId}
            onDeactivate={handleDeactivate}
            deactivatingId={deactivatingId}
          />
        )}
      </section>
      <SecurityProfileModal
        open={Boolean(selectedId)}
        security={detailQuery.data?.security}
        isLoading={detailQuery.isLoading}
        isResetting={resetPasswordMutation.isPending}
        onResetPassword={handleResetPassword}
        onClose={() => setSelectedId(null)}
      />
    </>
  );
}

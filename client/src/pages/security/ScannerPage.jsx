import { useState } from "react";
import { toast } from "sonner";
import PageHeader from "../../components/layout/PageHeader.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import Loader from "../../components/ui/Loader.jsx";
import QrScanner from "../../features/scanner/components/QrScanner.jsx";
import StudentVerifyCard from "../../features/scanner/components/StudentVerifyCard.jsx";
import {
  useConfirmEntry,
  useConfirmExit,
  usePassVerification,
} from "../../features/scanner/hooks/usePassVerification.js";

function getServerErrorMessage(error, fallback) {
  return error?.response?.data?.error?.message || error?.response?.data?.message || fallback;
}

export default function ScannerPage() {
  const verification = usePassVerification();
  const confirmExitMutation = useConfirmExit();
  const confirmEntryMutation = useConfirmEntry();
  const [result, setResult] = useState(null);
  const [scannedCode, setScannedCode] = useState("");

  const isConfirming = confirmExitMutation.isPending || confirmEntryMutation.isPending;
  const confirmError = confirmExitMutation.error || confirmEntryMutation.error;

  function verify(code) {
    if (verification.isPending || isConfirming) return;
    setResult(null);
    setScannedCode(code);
    verification.mutate(code, { onSuccess: setResult });
  }

  function handleExit() {
    if (!scannedCode || isConfirming) return;
    confirmExitMutation.mutate(scannedCode, {
      onSuccess: (data) => {
        setResult(data);
        toast.success("Student exit confirmed.");
      },
    });
  }

  function handleEntry() {
    if (!scannedCode || isConfirming) return;
    confirmEntryMutation.mutate(scannedCode, {
      onSuccess: (data) => {
        setResult(data);
        toast.success("Student entry confirmed.");
      },
    });
  }

  return (
    <>
      <PageHeader
        title="Verify a gate pass"
        description="Check a student's pass before allowing campus entry or exit."
      />
      <QrScanner onScan={verify} />
      {verification.isPending && <Loader label="Verifying pass..." />}
      {verification.isError && (
        <ErrorState
          message={getServerErrorMessage(verification.error, "Pass verification failed.")}
        />
      )}
      {result && (
        <StudentVerifyCard
          result={result}
          onExit={handleExit}
          onEntry={handleEntry}
          isConfirming={isConfirming}
        />
      )}
      {confirmError && (
        <ErrorState
          message={getServerErrorMessage(
            confirmError,
            "Could not confirm the pass action. Please try again.",
          )}
        />
      )}
    </>
  );
}

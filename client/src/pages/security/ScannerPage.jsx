import { useState } from "react";
import { toast } from "sonner";
import PageHeader from "../../components/layout/PageHeader.jsx";
import Button from "../../components/ui/Button.jsx";
import Loader from "../../components/ui/Loader.jsx";
import Logo from "../../components/ui/Logo.jsx";
import ManualSearch from "../../features/scanner/components/ManualSearch.jsx";
import QrScanner from "../../features/scanner/components/QrScanner.jsx";
import ScanErrors from "../../features/scanner/components/ScanErrors.jsx";
import StudentVerifyCard from "../../features/scanner/components/StudentVerifyCard.jsx";
import {
  useConfirmEntry,
  useConfirmExit,
  usePassVerification,
  useSearchPass,
} from "../../features/scanner/hooks/usePassVerification.js";

export default function ScannerPage() {
  const verification = usePassVerification();
  const confirmExitMutation = useConfirmExit();
  const confirmEntryMutation = useConfirmEntry();
  const searchMutation = useSearchPass();
  const [result, setResult] = useState(null);
  const [scannedCode, setScannedCode] = useState("");
  const [scanSession, setScanSession] = useState(0);

  const isConfirming = confirmExitMutation.isPending || confirmEntryMutation.isPending;
  const confirmError = confirmExitMutation.error || confirmEntryMutation.error;

  function verify(code) {
    if (verification.isPending || isConfirming || searchMutation.isPending) return;
    setResult(null);
    setScannedCode(code);
    verification.mutate(code, { onSuccess: setResult });
  }

  function handleSearch(query) {
    if (verification.isPending || searchMutation.isPending || isConfirming) return;
    setResult(null);
    // Manual lookup has no QR token to confirm with afterwards; the
    // card is display-only until a token-based confirm flow exists.
    setScannedCode("");
    searchMutation.mutate(query, { onSuccess: setResult });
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

  function returnToScanning() {
    setResult(null);
    setScannedCode("");
    verification.reset();
    searchMutation.reset();
    confirmExitMutation.reset();
    confirmEntryMutation.reset();
    setScanSession((current) => current + 1);
  }

  return (
    <>
      <div className="scanner-brand-banner">
        <Logo variant="full" size="sm" surface="dark" />
      </div>
      <PageHeader
        title="Verify a gate pass"
        description="Check a student's pass before allowing campus entry or exit."
      />
      <QrScanner key={scanSession} onScan={verify} />
      <ManualSearch onSearch={handleSearch} isSearching={searchMutation.isPending} />
      {verification.isPending && <Loader label="Verifying pass..." />}
      {searchMutation.isPending && <Loader label="Searching passes..." />}
      {verification.isError && (
        <ScanErrors error={verification.error} onReturnToScanning={returnToScanning} />
      )}
      {searchMutation.isError && (
        <ScanErrors error={searchMutation.error} onReturnToScanning={returnToScanning} />
      )}
      {result && (
        <StudentVerifyCard
          result={result}
          onExit={scannedCode ? handleExit : undefined}
          onEntry={scannedCode ? handleEntry : undefined}
          isConfirming={isConfirming}
        />
      )}
      {result?.allowedAction === null && result?.status === "RETURNED" && (
        <Button className="verify-action" onClick={returnToScanning}>
          Scan next pass
        </Button>
      )}
      {confirmError && <ScanErrors error={confirmError} onReturnToScanning={returnToScanning} />}
    </>
  );
}

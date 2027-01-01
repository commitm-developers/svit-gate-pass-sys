import { useMutation, useQueryClient } from "@tanstack/react-query";
import { confirmEntry, confirmExit, searchPass, verifyPass } from "../api.js";

function useInvalidateAfterScan() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["gate-passes"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    ]);
}

export function usePassVerification() {
  return useMutation({ mutationFn: verifyPass });
}

export function useConfirmExit() {
  const invalidate = useInvalidateAfterScan();
  return useMutation({
    mutationFn: confirmExit,
    onSuccess: () => invalidate(),
  });
}

export function useConfirmEntry() {
  const invalidate = useInvalidateAfterScan();
  return useMutation({
    mutationFn: confirmEntry,
    onSuccess: () => invalidate(),
  });
}

export function useSearchPass() {
  return useMutation({ mutationFn: searchPass });
}

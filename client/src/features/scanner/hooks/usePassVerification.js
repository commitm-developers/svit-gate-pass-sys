import { useMutation } from "@tanstack/react-query";
import { confirmEntry, confirmExit, searchPass, verifyPass } from "../api.js";

export function usePassVerification() {
  return useMutation({ mutationFn: verifyPass });
}

export function useConfirmExit() {
  return useMutation({ mutationFn: confirmExit });
}

export function useConfirmEntry() {
  return useMutation({ mutationFn: confirmEntry });
}

export function useSearchPass() {
  return useMutation({ mutationFn: searchPass });
}

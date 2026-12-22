import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cancelPass, createPass, getPassById, getPasses } from "../api.js";

export function usePasses(filters = {}) {
  return useQuery({
    queryKey: ["gate-passes", filters],
    queryFn: () => getPasses(filters),
  });
}

export function usePassDetail(passId) {
  return useQuery({
    queryKey: ["gate-passes", "detail", passId],
    queryFn: () => getPassById(passId),
    enabled: Boolean(passId),
  });
}

export function useCreatePass() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createPass,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gate-passes"] }),
  });
}

export function useCancelPass() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: cancelPass,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gate-passes"] }),
  });
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cancelPass, createPass, getPasses } from "../api.js";

export function usePasses(filters = {}) {
  return useQuery({
    queryKey: ["gate-passes", filters],
    queryFn: () => getPasses(filters),
  });
}

function invalidatePassData(queryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ["gate-passes"] }),
    queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
  ]);
}

export function useCreatePass() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createPass,
    onSuccess: () => invalidatePassData(queryClient),
  });
}

export function useCancelPass() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: cancelPass,
    onSuccess: () => invalidatePassData(queryClient),
  });
}

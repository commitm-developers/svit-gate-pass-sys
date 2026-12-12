import { useQuery } from "@tanstack/react-query";
import { getAdminSummary, getCurrentlyOut, getDashboardStats } from "../api.js";

export function useDashboardStats() {
  return useQuery({ queryKey: ["dashboard"], queryFn: getDashboardStats });
}

export function useAdminSummary() {
  return useQuery({ queryKey: ["dashboard", "admin-summary"], queryFn: getAdminSummary });
}

export const CURRENTLY_OUT_REFETCH_INTERVAL_MS = 30000;

export function useCurrentlyOut() {
  return useQuery({
    queryKey: ["dashboard", "currently-out"],
    queryFn: getCurrentlyOut,
    refetchInterval: CURRENTLY_OUT_REFETCH_INTERVAL_MS,
  });
}

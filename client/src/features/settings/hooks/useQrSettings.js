import { useQuery } from "@tanstack/react-query";
import { getQrSettings } from "../api.js";

export function useQrSettings() {
  return useQuery({
    queryKey: ["settings", "qr"],
    queryFn: getQrSettings,
    staleTime: 5 * 60 * 1000,
  });
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getStaffProfile, updateStaffProfile, uploadStaffIdCardPhoto } from "../api.js";

export const STAFF_PROFILE_QUERY_KEY = ["staff-profile"];

export function useStaffProfile() {
  return useQuery({ queryKey: STAFF_PROFILE_QUERY_KEY, queryFn: getStaffProfile });
}

export function useUpdateStaffProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (profile) => updateStaffProfile(profile),
    onSuccess: (data) => {
      queryClient.setQueryData(STAFF_PROFILE_QUERY_KEY, data);
    },
  });
}

export function useUploadIdCardPhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input) => {
      if (input && typeof input === "object" && "file" in input) {
        return uploadStaffIdCardPhoto(input.file, input.onProgress);
      }
      return uploadStaffIdCardPhoto(input);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(STAFF_PROFILE_QUERY_KEY, data);
    },
  });
}

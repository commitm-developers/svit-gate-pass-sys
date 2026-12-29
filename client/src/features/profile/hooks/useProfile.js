import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getProfile,
  updateProfile,
  uploadHostelCertificate,
  uploadLivePhoto,
  verifyFeeReceipt,
} from "../api.js";

export const PROFILE_QUERY_KEY = ["profile"];

export function useProfile(options = {}) {
  return useQuery({ queryKey: PROFILE_QUERY_KEY, queryFn: getProfile, ...options });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (profile) => updateProfile(profile),
    onSuccess: (data) => {
      queryClient.setQueryData(PROFILE_QUERY_KEY, data);
    },
  });
}

export function useUploadLivePhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file) => uploadLivePhoto(file),
    onSuccess: (data) => {
      queryClient.setQueryData(PROFILE_QUERY_KEY, data);
    },
  });
}

export function useUploadHostelCertificate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input) => {
      if (input && typeof input === "object" && "file" in input) {
        return uploadHostelCertificate(input.file, input.onProgress);
      }
      return uploadHostelCertificate(input);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(PROFILE_QUERY_KEY, data);
    },
  });
}
export function useVerifyFeeReceipt() {
  return useMutation({
    mutationFn: (input) => {
      if (input && typeof input === "object" && "file" in input) {
        return verifyFeeReceipt(input.file, input.onProgress);
      }
      return verifyFeeReceipt(input);
    },
  });
}

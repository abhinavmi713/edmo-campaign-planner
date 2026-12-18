import useSWR from "swr";
import type { User } from "@shared/domain";
import { ApiError, fetcher } from "./api";

export interface Session {
  user: User;
  canUsePlanner: boolean;
}

export function useSession() {
  const { data, error, isLoading } = useSWR<Session, ApiError>("/api/auth/me", fetcher, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  return { session: data, signedOut: error?.status === 401, error, isLoading };
}

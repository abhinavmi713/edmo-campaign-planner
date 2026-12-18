import { useCallback } from "react";
import useSWR, { mutate as globalMutate } from "swr";
import { ApiError, api, fetcher } from "@/lib/api";
import type { PlanDetail } from "@shared/domain";
import { useToast } from "../toast";

export type Act = (
  path: string,
  options?: { method?: string; body?: unknown; success?: string },
) => Promise<PlanDetail | null>;

export function planKey(planId: string) {
  return `/api/plans/${planId}`;
}

function refreshAudit() {
  globalMutate((key) => typeof key === "string" && key.startsWith("/api/audit"));
}

export function refreshPlanData(planId: string | null) {
  if (planId) globalMutate(planKey(planId));
  globalMutate("/api/plans");
  refreshAudit();
}

export function usePlan(planId: string) {
  const key = planKey(planId);
  const toast = useToast();
  const swr = useSWR<PlanDetail>(key, fetcher);
  const { mutate } = swr;

  const act: Act = useCallback(
    async (path, { method = "POST", body, success } = {}) => {
      try {
        const detail = await api<PlanDetail>(`${key}${path}`, { method, body });
        await mutate(detail, { revalidate: false });
        globalMutate("/api/plans");
        refreshAudit();
        if (success) toast("success", success);
        return detail;
      } catch (error) {
        const issues = error instanceof ApiError && error.issues?.length ? ` ${error.issues[0].message}` : "";
        toast("error", `${(error as Error).message}${issues}`);
        if (error instanceof ApiError && error.status === 409) mutate();
        refreshAudit();
        return null;
      }
    },
    [key, mutate, toast],
  );

  return { ...swr, act };
}

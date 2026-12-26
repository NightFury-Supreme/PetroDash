import { fetchWithRetry } from "@/utils/fetchWithRetry";
import { extractApiErrorCode } from "@/utils/api/parseApiError";

export type PlanPatchPayload = {
  enabled?: boolean;
  visibility?: "public" | "unlisted";
  popular?: boolean;
  sortOrder?: number;
};

export function isValidPlanPrice(value: unknown): boolean {
  if (value === null || value === undefined || String(value).trim() === "") return false;
  const num = Number(value);
  return Number.isFinite(num) && num >= 0;
}

export async function patchAdminPlan<T = Record<string, unknown>>(
  planId: string,
  payload: PlanPatchPayload,
  fallbackError = "Failed to update plan"
): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
  if (!token) {
    throw new Error("Authentication required");
  }

  const response = await fetchWithRetry(
    `${process.env.NEXT_PUBLIC_API_BASE || ""}/api/admin/plans/${encodeURIComponent(planId)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(extractApiErrorCode(data, fallbackError));
  }

  return data as T;
}

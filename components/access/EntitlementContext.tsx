"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PointServiceId } from "@/lib/points";

/** صلاحية الطالب الحالية: اشتراك/تجربة كاملة، أو «باقة الخدمتين» من استبدال النقاط. */
export interface EntitlementState {
  mode: "full" | "services";
  services: PointServiceId[];
}

export const FULL_ENTITLEMENT: EntitlementState = { mode: "full", services: [] };

const EntitlementContext = createContext<EntitlementState>(FULL_ENTITLEMENT);

export function EntitlementProvider({
  value,
  children,
}: {
  value: EntitlementState;
  children: ReactNode;
}) {
  return <EntitlementContext.Provider value={value}>{children}</EntitlementContext.Provider>;
}

export function useEntitlement(): EntitlementState {
  return useContext(EntitlementContext);
}

export function canUsePointService(entitlement: EntitlementState, service: PointServiceId): boolean {
  return entitlement.mode === "full" || entitlement.services.includes(service);
}

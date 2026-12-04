"use client";

import { useApplications, useCareer } from "@/lib/store";
import { createUseFlow, type FlowApi } from "@/lib/state/flow-hook";

export const useFlow = createUseFlow({ useCareer, useApplications });
export type Flow = FlowApi;

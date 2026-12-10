"use client";

import { create } from "zustand";
import { authApi } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import type { SessionUser } from "@/lib/api/types";
import { isShowcaseMode, setShowcaseMode } from "@/lib/showcase";
import { useSkinStore } from "@/store/skin";

type SessionState = {
  user: SessionUser | null;
  status: "loading" | "authenticated" | "unauthenticated" | "error";
  previewMode: boolean;
  load: () => Promise<void>;
  setUser: (user: SessionUser | null) => void;
  enterPreview: () => void;
  logout: () => Promise<void>;
};

const PREVIEW_USER: SessionUser = {
  id: "preview-user",
  name: "CARBONA Preview",
  email: "preview@example.invalid",
  role: "COMPANY_ADMIN",
  department: "Preview",
  status: "ACTIVE",
  preferences: {},
  companyId: "preview-company",
  company: {
    id: "preview-company",
    name: "Nile Cement Group",
    industry: "Manufacturing",
    location: "Egypt",
    size: "Medium",
    taxRegistration: "",
    employeeCount: 0,
    facilityNumbers: [],
    createdAt: new Date(0).toISOString(),
  },
};

/**
 * The account's saved skin preference is adopted whenever an
 * authenticated session lands (sign-in, session restore, or a profile
 * update echoing back), so a user's theme follows them across devices.
 */
function adoptSkinFromUser(user: SessionUser | null) {
  if (user?.preferences?.skin !== undefined) {
    useSkinStore.getState().adoptServer(user.preferences.skin);
  }
}

export const useSession = create<SessionState>((set, get) => ({
  user: null,
  status: "loading",
  previewMode: false,
  load: async () => {
    if (get().previewMode) return;
    if (isShowcaseMode()) {
      set({ user: PREVIEW_USER, status: "authenticated", previewMode: true });
      return;
    }
    set({ status: "loading" });
    try {
      const user = await authApi.me();
      if (get().previewMode) return;
      adoptSkinFromUser(user);
      set({ user, status: "authenticated" });
    } catch (error) {
      if (get().previewMode) return;
      set({
        user: null,
        status: error instanceof ApiError && error.status === 401 ? "unauthenticated" : "error",
      });
    }
  },
  setUser: (user) => {
    setShowcaseMode(false);
    adoptSkinFromUser(user);
    set({ user, status: user ? "authenticated" : "unauthenticated", previewMode: false });
  },
  enterPreview: () => {
    setShowcaseMode(true);
    set({ user: PREVIEW_USER, status: "authenticated", previewMode: true });
  },
  logout: async () => {
    try {
      if (!get().previewMode) await authApi.logout();
    } finally {
      setShowcaseMode(false);
      set({ user: null, status: "unauthenticated", previewMode: false });
      // Sign-out returns the device to its own default look unless the
      // visitor had already picked a skin locally before signing in.
      const skinStore = useSkinStore.getState();
      if (skinStore.skin !== "carbona" && !skinStore.chosen) skinStore.reset();
    }
  },
}));

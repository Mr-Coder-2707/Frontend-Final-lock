import { get, patch } from "./client";
import type { Company, SessionUser, UserPreferences } from "./types";

export const settingsApi = {
  /**
   * Updates the profile. `name` and `avatar` are both optional, but at least
   * one must be supplied. Pass `avatar: ""` to remove the current photo.
   */
  updateProfile: (body: { name?: string; avatar?: string }) =>
    patch<SessionUser>("/api/settings/profile", body),
  updatePreferences: (body: Partial<UserPreferences>) => patch<SessionUser>("/api/settings/preferences", body),
  company: () => get<SessionUser["company"]>("/api/settings/company"),
  updateCompany: (body: {
    name: string;
    industry: string;
    location: string;
    size: string;
    taxRegistration: string;
    employeeCount: number;
    facilityNumbers: string[];
  }) => patch<Company>("/api/settings/company", body),
};

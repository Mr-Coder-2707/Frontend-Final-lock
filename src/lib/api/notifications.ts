import { get, post } from "./client";
import type { Notification } from "./types";

export const notificationsApi = {
  list: () => get<{ notifications: Notification[]; unread: number }>("/api/notifications"),
  markAllRead: () => post<{ ok: true }>("/api/notifications/read-all"),
};

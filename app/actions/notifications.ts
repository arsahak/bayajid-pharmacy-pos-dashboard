"use server";

import { auth } from "@/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface NotificationItem {
  id: string;
  type: "order" | "low_stock" | "out_of_stock";
  /** The order or product it is about */
  refId: string;
  title: string;
  /** Order total, or the stock that is left */
  amount: number;
  /** false: dealt with (order confirmed or cancelled, product restocked) */
  open: boolean;
  read: boolean;
  createdAt: string;
}

export interface NotificationList {
  items: NotificationItem[];
  unread: number;
  /** null = this user may not see it */
  pendingOrders: number | null;
  lowStock: number | null;
}

async function call(path: string, method: string, body?: unknown) {
  const session = await auth();
  if (!session?.accessToken) return null;
  const response = await fetch(`${API_URL}/api/notifications${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.accessToken}` },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  return response.ok ? response.json() : null;
}

/** null = could not be loaded; the bell keeps what it has */
export async function getNotifications(): Promise<NotificationList | null> {
  try {
    return await call("", "GET");
  } catch (error) {
    console.error("Notifications error:", error);
    return null;
  }
}

/** One notification, or all of them without an id; read = false makes that one unread again */
export async function markNotificationsRead(id?: string, read = true): Promise<boolean> {
  try {
    return !!(await call("/read", "PUT", { id, read }));
  } catch (error) {
    console.error("Notifications error:", error);
    return false;
  }
}

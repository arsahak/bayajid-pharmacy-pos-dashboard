"use server";

import { auth } from "@/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface NoteItem {
  /** "sale": a due sale from the POS or website, "note": written by hand */
  type: "sale" | "note";
  id: string;
  saleNo?: string;
  name: string;
  phone: string;
  amount: number;
  note: string;
  by: string;
  createdAt: string;
  paidAt: string | null;
}

export interface NoteFields {
  name: string;
  phone: string;
  amount: string;
  note: string;
}

type Result<T> = { success: true; data: T } | { success: false; error: string };

async function call<T>(path: string, method = "GET", body?: unknown): Promise<Result<T>> {
  try {
    const session = await auth();
    const response = await fetch(`${API_URL}/api/notes${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session?.accessToken}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return { success: false, error: data.message || "Something went wrong" };
    return { success: true, data };
  } catch (error) {
    console.error("Notes request error:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
}

/** GET /api/notes - Due sales and notes in one list */
export async function getNotes(status: "due" | "paid") {
  return call<{ items: NoteItem[]; total: number }>(`?status=${status}`);
}

/** POST /api/notes - Add one note */
export async function createNote(fields: NoteFields) {
  return call<NoteItem>("", "POST", fields);
}

/** PUT /api/notes/:id - Edit a note; of a due sale only the text can be changed */
export async function updateNote(item: { type: NoteItem["type"]; id: string }, fields: NoteFields) {
  return item.type === "sale"
    ? call<{ message: string }>(`/sale/${item.id}`, "PUT", { note: fields.note })
    : call<NoteItem>(`/${item.id}`, "PUT", fields);
}

/** PUT /api/notes/:id/paid - The money came in */
export async function markPaid(item: { type: NoteItem["type"]; id: string }) {
  return call<unknown>(item.type === "sale" ? `/sale/${item.id}/paid` : `/${item.id}/paid`, "PUT", {});
}

/** DELETE /api/notes/:id - Delete a note written by hand */
export async function deleteNote(id: string) {
  return call<{ message: string }>(`/${id}`, "DELETE");
}

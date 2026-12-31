"use server";

import { auth } from "@/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

/** One due a customer took */
export interface NoteItem {
  /** "sale": a due sale from the POS or website, "note": written by hand */
  type: "sale" | "note";
  id: string;
  saleNo?: string;
  name: string;
  phone: string;
  amount: number;
  /** How much of the amount came in so far */
  paid: number;
  open: boolean;
  note: string;
  by: string;
  createdAt: string;
}

export type PayMethod = "cash" | "card" | "mobile_wallet";

/** Money a customer paid back */
export interface DuePayment {
  /** null: marked as paid on the Sales page, there is no payment to delete */
  id: string | null;
  amount: number;
  method: PayMethod | "";
  by: string;
  at: string;
}

/** All dues of one customer (same mobile number, or same name without a number) */
export interface DuePerson {
  key: string;
  name: string;
  phone: string;
  taken: number;
  paid: number;
  due: number;
  lastDueAt: string;
  lastPaidAt: string | null;
  entries: NoteItem[];
  payments: DuePayment[];
}

export interface DueList {
  people: DuePerson[];
  count: number;
  total: number;
  fromSales: number;
  byHand: number;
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

/** GET /api/notes/people - One line per customer with all dues and payments */
export async function getDueList(status: "due" | "paid") {
  return call<DueList>(`/people?status=${status}`);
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

/** POST /api/notes/payments - A customer pays all or a part; the oldest due is paid first */
export async function payDue(person: DuePerson, amount: number, method: PayMethod) {
  const entries = person.entries.filter((e) => e.open).map(({ type, id }) => ({ type, id }));
  return call<{ left: number }>("/payments", "POST", { entries, due: person.due, amount, method });
}

/** DELETE /api/notes/payments/:id - Entered by mistake: the money is due again */
export async function deletePayment(id: string) {
  return call<{ message: string }>(`/payments/${id}`, "DELETE");
}

/** DELETE /api/notes/:id - Delete a note written by hand */
export async function deleteNote(id: string) {
  return call<{ message: string }>(`/${id}`, "DELETE");
}

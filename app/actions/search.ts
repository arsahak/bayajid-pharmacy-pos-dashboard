"use server";

import { auth } from "@/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface SearchResult {
  products: { id: string; name: string; genericName: string; strength: string; price: number; stock: number }[];
  customers: { id: string; name: string; phone: string }[];
  sales: { id: string; saleNo: string; total: number; status: string; createdAt: string }[];
  orders: { id: string; orderNo: string; name: string; total: number; status: string }[];
}

/** null = the search failed */
export async function searchEverything(text: string): Promise<SearchResult | null> {
  try {
    const session = await auth();
    const response = await fetch(`${API_URL}/api/search?q=${encodeURIComponent(text)}`, {
      headers: { Authorization: `Bearer ${session?.accessToken}` },
      cache: "no-store",
    });
    return response.ok ? await response.json() : null;
  } catch (error) {
    console.error("Search error:", error);
    return null;
  }
}

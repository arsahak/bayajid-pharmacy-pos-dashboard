"use server";

import { auth } from "@/auth";
import type { ShopDetails } from "@/lib/shopDetails";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// Helper function to get auth headers
async function getAuthHeaders() {
  const session = await auth();
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${session?.accessToken}`,
  };
}

export interface GeneralSettingsData {
  businessName: string;
  businessType: string;
  logo: string;
  tagline: string;
  address: string;
  phone: string;
  website: string;
  proprietor: string;
  currency: string;
  currencySymbol: string;
  currencyPosition: string;
  timezone: string;
  dateFormat: string;
  timeFormat: string;
  language: string;
}

/**
 * GET /api/settings - general settings only. The API answer also holds payment,
 * SMS and e-mail keys, which must not be sent to the browser.
 */
export async function getGeneralSettings(): Promise<{
  success: boolean;
  data?: Partial<GeneralSettingsData>;
  error?: string;
}> {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/api/settings`, { headers, cache: "no-store" });

    if (!response.ok) {
      const error = await response.json();
      return { success: false, error: error.message || "Failed to fetch settings" };
    }

    const s = await response.json();
    return {
      success: true,
      data: {
        businessName: s.businessName,
        businessType: s.businessType,
        logo: s.logo,
        tagline: s.tagline,
        address: s.address,
        phone: s.phone,
        website: s.website,
        proprietor: s.proprietor,
        currency: s.currency,
        currencySymbol: s.currencySymbol,
        currencyPosition: s.currencyPosition,
        timezone: s.timezone,
        dateFormat: s.dateFormat,
        timeFormat: s.timeFormat,
        language: s.language,
      },
    };
  } catch (error) {
    console.error("Get settings error:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
}

/**
 * GET /api/settings/invoice - shop details for the invoice, for every cashier.
 * Holds only what was saved in Settings; empty when it cannot be loaded.
 */
export async function getInvoiceDetails(): Promise<Partial<ShopDetails>> {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/api/settings/invoice`, { headers, cache: "no-store" });
    return response.ok ? await response.json() : {};
  } catch (error) {
    console.error("Get invoice details error:", error);
    return {};
  }
}

/**
 * PUT /api/settings/general - Update general settings
 */
export async function updateGeneralSettings(
  settings: GeneralSettingsData
): Promise<{ success: boolean; error?: string }> {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_URL}/api/settings/general`, {
      method: "PUT",
      headers,
      body: JSON.stringify(settings),
    });

    if (!response.ok) {
      const error = await response.json();
      return { success: false, error: error.message || "Failed to update settings" };
    }

    return { success: true };
  } catch (error) {
    console.error("Update settings error:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
}

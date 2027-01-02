"use client";
import { getLowStockItems } from "@/app/actions/inventory";
import PermissionGuard from "@/component/PermissionGuard";
import { useLanguage } from "@/lib/LanguageContext";
import { useSidebar } from "@/lib/SidebarContext";
import { getTranslation } from "@/lib/translations";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MdAdd, MdArrowBack, MdDownload, MdInventory, MdSearch, MdStore } from "react-icons/md";
import { lowStockUrl, TopSeller } from "./CompanyCard";
import { ProductRowsSkeleton } from "./components/LowStockSkeleton";
import OrderListModal from "./OrderListModal";

interface LowStockItem {
  _id: string;
  productId: { _id: string; name: string; sku?: string; barcode?: string; category?: string };
  storeId: { _id: string; name: string } | null;
  quantity: number;
  minStock: number;
  location?: string;
  topSeller?: boolean;
}

const severity = ({ quantity, minStock }: LowStockItem) => {
  if (quantity <= 0) return { label: "lowStockCritical", color: "bg-red-600" };
  if (quantity <= minStock / 2) return { label: "lowStockHigh", color: "bg-orange-600" };
  return { label: "lowStockMedium", color: "bg-yellow-600" };
};

/** All low stock products of one company, best selling first. company "" = products without a company name */
const LowStockProducts = ({ company, store }: { company: string; store?: string }) => {
  const { isDarkMode } = useSidebar();
  const { language } = useLanguage();
  const t = (key: string) => getTranslation(key, language);
  const [items, setItems] = useState<LowStockItem[] | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [ordering, setOrdering] = useState(false);
  const [quantities, setQuantities] = useState<Record<string, string>>({});

  useEffect(() => {
    let current = true;
    getLowStockItems(company, store).then((result) => {
      if (!current) return;
      if (result.success) setItems(result.data);
      else setError(result.error || "Failed to fetch low stock items");
    });
    return () => {
      current = false;
    };
  }, [company, store]);

  // One time for all Restock buttons, so that they open at once
  const router = useRouter();
  useEffect(() => router.prefetch("/inventory/adjustments"), [router]);

  const wanted = search.trim().toLowerCase();
  const shown = (items || []).filter(({ productId: product }) =>
    [product.name, product.sku, product.barcode].some((text) => text?.toLowerCase().includes(wanted))
  );
  const out = (items || []).filter((item) => item.quantity <= 0).length;

  const strong = isDarkMode ? "text-gray-200" : "text-gray-900";
  const body = isDarkMode ? "text-gray-300" : "text-gray-700";
  const muted = isDarkMode ? "text-gray-400" : "text-gray-600";
  const message = error || (items && !shown.length ? t(wanted ? "lowStockNoMatch" : "lowStockNone") : "");

  return (
    <div
      className={`min-h-screen p-6 transition-colors duration-300 font-sans ${
        isDarkMode ? "bg-gray-950 text-gray-100" : "bg-slate-50 text-gray-900"
      }`}
    >
      <div className="max-w-[1920px] mx-auto">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div className="min-w-0">
            <Link
              href={lowStockUrl({ store })}
              className={`inline-flex items-center gap-2 mb-4 transition-colors ${muted} ${
                isDarkMode ? "hover:text-gray-300" : "hover:text-gray-800"
              }`}
            >
              <MdArrowBack className="text-xl" />
              {t("lowStockAllCompanies")}
            </Link>
            <h1 className={`text-3xl font-bold mb-2 ${isDarkMode ? "text-gray-100" : "text-gray-900"}`}>
              {company || t("lowStockNoCompany")}
            </h1>
            {!items && !error && <div className={`h-6 w-52 rounded animate-pulse ${isDarkMode ? "bg-gray-700" : "bg-gray-200"}`} />}
            {items && (
              <p className={muted} data-testid="low-summary">
                {items.length} {t("lowStockCount")}
                {out > 0 && <span className="text-red-500 font-semibold"> · {t("lowStockOut").replace("{n}", String(out))}</span>}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setOrdering(true)}
              disabled={!items?.length}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition-all shadow-md flex items-center gap-2 font-medium whitespace-nowrap disabled:opacity-50"
            >
              <MdDownload /> {t("orderDownload")}
            </button>
            <div className="relative w-full sm:w-96">
              <MdSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("lowStockFindProduct")}
                aria-label={t("lowStockFindProduct")}
                className={`w-full pl-10 pr-4 py-2.5 rounded-xl border-2 transition-colors focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none ${
                  isDarkMode
                    ? "bg-gray-700 border-gray-600 text-gray-100 placeholder-gray-400"
                    : "bg-gray-50 border-gray-300 text-gray-900 placeholder-gray-500"
                }`}
              />
            </div>
          </div>
        </div>

        <div
          className={`rounded-2xl overflow-hidden shadow-xl border ${
            isDarkMode ? "bg-gray-800 border-gray-700" : "bg-white border-gray-100"
          }`}
        >
          {message ? (
            <div className={`flex flex-col items-center py-16 ${muted}`}>
              <MdInventory className="text-5xl mb-3 opacity-50" />
              <p className="font-semibold">{message}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr
                    className={`text-left text-xs font-semibold uppercase tracking-wider ${
                      isDarkMode ? "bg-gray-900/50 text-gray-400" : "bg-gray-50/80 text-gray-500"
                    }`}
                  >
                    <th className="px-6 py-4">{t("lowStockProduct")}</th>
                    <th className="px-6 py-4 text-center">{t("lowStockNow")}</th>
                    <th className="px-6 py-4 text-center">{t("lowStockMin")}</th>
                    <th className="px-6 py-4">{t("lowStockStore")}</th>
                    <th className="px-6 py-4">{t("location")}</th>
                    <th className="px-6 py-4 text-center">{t("actions")}</th>
                    <th className="px-6 py-4 text-center">{t("lowStockPriority")}</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDarkMode ? "divide-gray-700" : "divide-gray-100"}`}>
                  {!items && <ProductRowsSkeleton isDarkMode={isDarkMode} />}
                  {shown.map((item) => {
                    const level = severity(item);
                    return (
                      <tr
                        key={item._id}
                        className={`transition-colors ${isDarkMode ? "hover:bg-gray-700/50" : "hover:bg-orange-50/30"}`}
                      >
                        <td className="px-6 py-4">
                          <div className={`font-semibold ${strong}`}>
                            {item.productId.name}
                            {item.topSeller && <TopSeller label={t("lowStockTopSeller")} className="ml-2 align-middle" />}
                          </div>
                          {item.productId.sku && <div className="text-xs text-gray-500">SKU: {item.productId.sku}</div>}
                        </td>
                        <td
                          className={`px-6 py-4 text-center font-bold text-lg ${
                            item.quantity <= 0 ? "text-red-600" : "text-orange-600"
                          }`}
                        >
                          {item.quantity}
                        </td>
                        <td className={`px-6 py-4 text-center font-medium ${body}`}>{item.minStock}</td>
                        <td className={`px-6 py-4 text-sm ${body}`}>
                          <span className="inline-flex items-center gap-1">
                            <MdStore className="text-gray-400" />
                            {item.storeId?.name || "N/A"}
                          </span>
                        </td>
                        <td className={`px-6 py-4 text-sm ${muted}`}>{item.location || "N/A"}</td>
                        <td className="px-6 py-4">
                          <PermissionGuard permission={["canAdjustStock", "canManageInventory"]}>
                            <Link
                              href={`/inventory/adjustments?${new URLSearchParams({
                                productId: item.productId._id,
                                ...(item.storeId && { storeId: item.storeId._id }),
                              })}`}
                              prefetch={false}
                              className="w-fit mx-auto px-3 py-2 rounded-lg bg-green-600 text-white hover:bg-green-700 text-sm flex items-center gap-1 whitespace-nowrap transition-all"
                            >
                              <MdAdd />
                              {t("lowStockRestock")}
                            </Link>
                          </PermissionGuard>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className={`inline-block px-3 py-1.5 rounded-lg text-white text-xs font-bold whitespace-nowrap ${level.color}`}>
                            {t(level.label)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {ordering && items && (
        <OrderListModal
          company={company}
          storeName={items[0]?.storeId?.name || ""}
          items={items.map(({ _id, productId: product, quantity, minStock }) => ({
            id: _id,
            name: product.name,
            category: product.category,
            stock: quantity,
            minStock,
          }))}
          quantities={quantities}
          onQuantities={setQuantities}
          onClose={() => setOrdering(false)}
        />
      )}
    </div>
  );
};

export default LowStockProducts;

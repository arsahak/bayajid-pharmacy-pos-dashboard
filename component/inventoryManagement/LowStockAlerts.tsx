"use client";
import { getLowStockCompanies, type LowStockOverview } from "@/app/actions/inventory";
import { getAllStores } from "@/app/actions/stores";
import { useLanguage } from "@/lib/LanguageContext";
import { useSidebar } from "@/lib/SidebarContext";
import { getTranslation } from "@/lib/translations";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MdInventory, MdRefresh, MdSearch, MdStore, MdWarning } from "react-icons/md";
import CompanyCard, { lowStockUrl } from "./CompanyCard";
import { CompanyCardsSkeleton } from "./components/LowStockSkeleton";

/** The companies with low stock products; a click opens the products of one */
const LowStockAlerts = ({ store = "" }: { store?: string }) => {
  const { isDarkMode } = useSidebar();
  const { language } = useLanguage();
  const t = (key: string) => getTranslation(key, language);
  const router = useRouter();

  // What was loaded, and for which store and press of Refresh
  const [loaded, setLoaded] = useState<{ key: string; data?: LowStockOverview; error?: string } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [stores, setStores] = useState<{ _id: string; name: string }[]>([]);
  const [search, setSearch] = useState("");

  const key = `${store}|${refresh}`;
  const loading = loaded?.key !== key;
  const data = loaded?.data;

  useEffect(() => {
    let current = true;
    getLowStockCompanies(store || undefined).then((result) => {
      if (current) setLoaded({ key, data: result.data, error: result.success ? undefined : result.error });
    });
    return () => {
      current = false;
    };
  }, [store, key]);

  // After the companies: server actions run one after the other
  useEffect(() => {
    getAllStores({}).then((result) => {
      if (result.success && result.data?.stores) setStores(result.data.stores);
    });
  }, []);

  const wanted = search.trim().toLowerCase();
  const shown = (data?.companies || []).filter((item) =>
    (item.company || t("lowStockNoCompany")).toLowerCase().includes(wanted)
  );

  const muted = isDarkMode ? "text-gray-400" : "text-gray-600";
  const message = loaded?.error || (data && !shown.length ? t(wanted ? "lowStockNoMatch" : "lowStockNone") : "");

  return (
    <div
      className={`min-h-screen p-6 transition-colors duration-300 font-sans ${
        isDarkMode ? "bg-gray-950 text-gray-100" : "bg-slate-50 text-gray-900"
      }`}
    >
      <div className="max-w-[1920px] mx-auto">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h1 className={`text-3xl font-bold mb-2 ${isDarkMode ? "text-gray-100" : "text-gray-900"}`}>{t("lowStockAlert")}</h1>
            <p className={muted}>{t("lowStockSubtitle")}</p>
          </div>
          <div className="relative w-full sm:w-96">
            <MdSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("lowStockFindCompany")}
              aria-label={t("lowStockFindCompany")}
              className={`w-full pl-10 pr-4 py-2.5 rounded-xl border-2 transition-colors focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none ${
                isDarkMode
                  ? "bg-gray-700 border-gray-600 text-gray-100 placeholder-gray-400"
                  : "bg-gray-50 border-gray-300 text-gray-900 placeholder-gray-500"
              }`}
            />
          </div>
        </div>

        {/* Summary */}
        <div className="p-6 rounded-2xl mb-6 bg-gradient-to-br from-orange-500 to-orange-600 shadow-lg shadow-orange-500/30 text-white">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-xl bg-white/20 shadow-inner">
                <MdWarning className="text-4xl" />
              </div>
              <div>
                {data ? (
                  <>
                    <h2 className="text-3xl font-bold" data-testid="low-total">{data.items}</h2>
                    <p className="text-orange-100">
                      {t("notifyLowNow")}
                      {` · ${t("lowStockCompanies").replace("{n}", String(data.companyCount))}`}
                      {data.out > 0 && ` · ${t("lowStockOut").replace("{n}", String(data.out))}`}
                    </p>
                  </>
                ) : loading ? (
                  <div className="animate-pulse space-y-2">
                    <div className="h-8 w-20 rounded bg-white/30" />
                    <div className="h-5 w-64 max-w-full rounded bg-white/30" />
                  </div>
                ) : (
                  <p className="text-orange-100">{t("notifyLowNow")}</p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-3 max-w-full">
              <div className="relative max-w-full">
                <MdStore className="absolute left-3 top-1/2 -translate-y-1/2 text-white/70 pointer-events-none" />
                <select
                  value={store}
                  onChange={(e) => router.replace(lowStockUrl({ store: e.target.value }))}
                  aria-label={t("lowStockStore")}
                  className="max-w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-white/30 bg-white/10 text-white focus:ring-2 focus:ring-white/50 outline-none"
                >
                  <option value="" className="text-gray-900">{t("allStores")}</option>
                  {stores.map((item) => (
                    <option key={item._id} value={item._id} className="text-gray-900">{item.name}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => setRefresh(refresh + 1)}
                disabled={loading}
                className="px-4 py-2.5 rounded-xl bg-white/20 hover:bg-white/30 transition-all flex items-center gap-2 font-medium border border-white/30"
              >
                <MdRefresh className={loading ? "animate-spin" : ""} />
                {t("refresh")}
              </button>
            </div>
          </div>
        </div>

        {/* Companies */}
        <div
          className={`rounded-2xl p-6 shadow-xl border ${
            isDarkMode ? "bg-gray-800 border-gray-700" : "bg-white border-gray-100"
          }`}
        >
          {message ? (
            <div className={`flex flex-col items-center py-16 ${muted}`}>
              <MdInventory className="text-5xl mb-3 opacity-50" />
              <p className="font-semibold">{message}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {data ? (
                shown.map((item) => <CompanyCard key={item.company} item={item} store={store} />)
              ) : (
                <CompanyCardsSkeleton isDarkMode={isDarkMode} />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LowStockAlerts;

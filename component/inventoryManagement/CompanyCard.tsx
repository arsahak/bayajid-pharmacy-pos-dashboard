"use client";
import type { LowStockCompany } from "@/app/actions/inventory";
import { useLanguage } from "@/lib/LanguageContext";
import { useSidebar } from "@/lib/SidebarContext";
import { getTranslation } from "@/lib/translations";
import Link from "next/link";
import { MdBusiness, MdChevronRight, MdStar } from "react-icons/md";

/** The low stock page: all companies, or the products of one. "" = products without a company name */
export const lowStockUrl = ({ company, store }: { company?: string; store?: string } = {}) => {
  const query = new URLSearchParams();
  if (store) query.set("store", store);
  if (company !== undefined) query.set("company", company);
  return `/inventory/low-stock${query.size ? `?${query}` : ""}`;
};

export const TopSeller = ({ label, className = "" }: { label: string; className?: string }) => (
  <span
    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-green-600 text-white text-[10px] font-semibold whitespace-nowrap ${className}`}
  >
    <MdStar /> {label}
  </span>
);

/** One company with the number of its low stock products; opens them unless `locked` */
const CompanyCard = ({ item, store, locked = false }: { item: LowStockCompany; store?: string; locked?: boolean }) => {
  const { isDarkMode } = useSidebar();
  const { language } = useLanguage();
  const t = (key: string) => getTranslation(key, language);
  const name = item.company || t("lowStockNoCompany");

  const look = `flex items-center gap-3 p-4 rounded-xl border ${
    isDarkMode ? "bg-orange-900/10 border-orange-800/30" : "bg-orange-50 border-orange-100"
  }`;

  const content = (
    <>
      <div className="p-2 rounded-lg bg-orange-500/10 flex-shrink-0">
        <MdBusiness className="w-5 h-5 text-orange-500" />
      </div>
      <div className="min-w-0 flex-1">
        <p
          title={name}
          className={`text-sm font-bold truncate ${
            item.company ? (isDarkMode ? "text-gray-100" : "text-gray-900") : isDarkMode ? "text-gray-400" : "text-gray-500"
          }`}
        >
          {name}
        </p>
        <p className={`text-xs ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>
          <span className="text-lg font-bold text-orange-500">{item.low}</span> {t("lowStockCount")}
        </p>
        {(item.topSeller || item.out > 0) && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-xs font-semibold">
            {item.out > 0 && <span className="text-red-500">{t("lowStockOut").replace("{n}", String(item.out))}</span>}
            {item.topSeller && <TopSeller label={t("lowStockTopSeller")} />}
          </div>
        )}
      </div>
      {!locked && <MdChevronRight className="w-5 h-5 text-orange-500 flex-shrink-0" />}
    </>
  );

  if (locked) return <div data-testid="company-card" className={look}>{content}</div>;
  return (
    <Link
      href={lowStockUrl({ company: item.company, store })}
      prefetch={false}
      data-testid="company-card"
      className={`${look} transition-all hover:shadow-md hover:border-orange-400`}
    >
      {content}
    </Link>
  );
};

export default CompanyCard;

"use client";

import { getMenuItems } from "@/component/layout/Sidebar";
import { useLanguage } from "@/lib/LanguageContext";
import { pagePermissions } from "@/lib/pageAccess";
import { PermissionKey } from "@/lib/permissions";
import { useSidebar } from "@/lib/SidebarContext";
import { useStore } from "@/lib/store";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect } from "react";
import { MdLockOutline } from "react-icons/md";

/**
 * Shows a page only to users who may open it (lib/pageAccess.ts). Whoever may not see
 * the dashboard is taken to their first menu page instead, e.g. a cashier to the POS.
 */
export default function PageGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isDarkMode } = useSidebar();
  const { language, t } = useLanguage();
  // Read from `user`, not hasPermission(): on the server and in the first render
  // nobody is known yet, and both must draw the same
  const user = useStore((state) => state.user);
  const authChecked = useStore((state) => state.authChecked);

  const mayOpen = (needed: PermissionKey[]) =>
    needed.length === 0 ||
    user?.role === "super_admin" ||
    needed.some((key) => user?.permissions?.[key] === true);

  const allowed = !!user && mayOpen(pagePermissions(pathname));
  const start = user && !allowed && getMenuItems(language).find((item) => mayOpen(pagePermissions(item.path)));
  const goTo = !user ? (authChecked ? "/sign-in" : null) : !allowed && pathname === "/" && start ? start.path : null;

  useEffect(() => {
    if (goTo) router.replace(goTo);
  }, [goTo, router]);

  if (allowed) return <>{children}</>;
  if (!user || goTo) return null;

  return (
    <div className="flex flex-col items-center justify-center text-center min-h-[60vh] px-4">
      <div className={`p-4 rounded-full mb-4 ${isDarkMode ? "bg-gray-800 text-gray-400" : "bg-gray-100 text-gray-500"}`}>
        <MdLockOutline className="text-4xl" />
      </div>
      <h1 className={`text-xl font-semibold mb-1 ${isDarkMode ? "text-gray-100" : "text-gray-900"}`}>
        {t("noAccessTitle")}
      </h1>
      <p className={`text-sm mb-6 ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>{t("noAccessText")}</p>
      {start && (
        <Link
          href={start.path}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors"
        >
          {start.label}
        </Link>
      )}
    </div>
  );
}

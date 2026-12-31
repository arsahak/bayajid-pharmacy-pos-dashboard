"use client";

import {
  getNotifications,
  markNotificationsRead,
  NotificationItem,
  NotificationList,
} from "@/app/actions/notifications";
import { playChime, prepareChime } from "@/lib/chime";
import { useLanguage } from "@/lib/LanguageContext";
import { useSidebar } from "@/lib/SidebarContext";
import { getTranslation } from "@/lib/translations";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  IoMdCart,
  IoMdClose,
  IoMdMailOpen,
  IoMdMailUnread,
  IoMdNotifications,
  IoMdVolumeHigh,
  IoMdVolumeOff,
  IoMdWarning,
} from "react-icons/io";
import { io } from "socket.io-client";

/** Pages that show orders listen for this to refresh themselves */
export const NEW_ORDER_EVENT = "web-order:new";

const MUTED_KEY = "notificationsMuted";
const LAST_SOUND_KEY = "notificationsLastSound";
const MAX_TOASTS = 3; // more at once become one summary
const NEWEST = 30; // the server sends this many, then older ones that are still unread

const LOOK = {
  order: { Icon: IoMdCart, badge: "bg-green-100 text-green-600", stripe: "bg-green-500", label: "notifyOrder" },
  low_stock: { Icon: IoMdWarning, badge: "bg-orange-100 text-orange-600", stripe: "bg-orange-500", label: "notifyLowStock" },
  out_of_stock: { Icon: IoMdWarning, badge: "bg-red-100 text-red-600", stripe: "bg-red-500", label: "notifyOutOfStock" },
};

const minutesSince = (date: string) => Math.floor((Date.now() - new Date(date).getTime()) / 60000);

const linkOf = (item: NotificationItem) =>
  item.type === "order" ? `/website-orders/${item.refId}` : `/products/${item.refId}`;

export default function NotificationBell() {
  const router = useRouter();
  const { isDarkMode } = useSidebar();
  const { language } = useLanguage();
  const t = useCallback((key: string) => getTranslation(key, language), [language]);

  const [list, setList] = useState<NotificationList | null>(null);
  const [open, setOpen] = useState(false);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [muted, setMuted] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const seen = useRef<Set<string> | null>(null); // null until the first load
  const popUps = useRef<string[]>([]); // pop-ups that may still be on the screen
  const openRef = useRef(false);

  const describe = useCallback(
    (item: NotificationItem) => {
      if (item.type === "order") return `${item.title} · ৳${item.amount.toFixed(2)}`;
      if (item.type === "low_stock") return `${item.title} · ${t("stock")}: ${item.amount}`;
      return item.title;
    },
    [t]
  );

  // The open list shows the same things, and the pop-ups would lie on top of it
  const setPanel = useCallback((next: boolean) => {
    openRef.current = next;
    setOpen(next);
    if (next) popUps.current.splice(0).forEach((id) => toast.dismiss(id));
  }, []);

  const setRead = useCallback((item: NotificationItem, read: boolean) => {
    if (item.read === read) return;
    setList(
      (prev) =>
        prev && {
          ...prev,
          unread: Math.max(0, prev.unread + (read ? -1 : 1)),
          items: prev.items.map((i) => (i.id === item.id ? { ...i, read } : i)),
        }
    );
    markNotificationsRead(item.id, read).catch(() => {});
  }, []);

  const visit = useCallback(
    (item: NotificationItem) => {
      setPanel(false);
      setRead(item, true);
      router.push(linkOf(item));
    },
    [router, setPanel, setRead]
  );

  const popUp = useCallback(
    (items: NotificationItem[]) => {
      const show = (id: string, type: NotificationItem["type"], title: string, detail: string, onClick: () => void) => {
        const { Icon, badge, stripe } = LOOK[type];
        popUps.current.push(`notify-${id}`);
        toast.custom(
          (state) => (
            <div
              role="alert"
              className={`w-80 flex items-stretch rounded-xl overflow-hidden shadow-2xl border transition-all duration-300 ${
                state.visible ? "opacity-100 translate-x-0" : "opacity-0 translate-x-8"
              } ${isDarkMode ? "bg-gray-800 border-gray-700" : "bg-white border-gray-200"}`}
            >
              <span className={`w-1.5 shrink-0 ${stripe}`} />
              <button
                type="button"
                onClick={() => {
                  toast.dismiss(state.id);
                  onClick();
                }}
                className="flex-1 min-w-0 flex items-center gap-3 px-3 py-3 text-left"
              >
                <span className={`shrink-0 p-2 rounded-full ${badge}`}>
                  <Icon className="w-5 h-5" />
                </span>
                <span className="min-w-0">
                  <span className={`block text-sm font-semibold ${isDarkMode ? "text-gray-100" : "text-gray-900"}`}>{title}</span>
                  <span className={`block text-sm truncate ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>{detail}</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => toast.dismiss(state.id)}
                aria-label={t("cancel")}
                className="px-3 text-gray-400 hover:text-gray-600"
              >
                <IoMdClose className="w-4 h-4" />
              </button>
            </div>
          ),
          // Top right: at the bottom it would cover the payment button of the POS
          { id: `notify-${id}`, position: "top-right", duration: type === "order" ? 12000 : 7000 }
        );
      };

      if (openRef.current) {
        // The list is open: they appear there
      } else if (items.length > MAX_TOASTS) {
        const type = items.some((i) => i.type === "order") ? "order" : items[0].type;
        show("many", type, t("notifyMany").replace("{count}", String(items.length)), t("notifyManyDetail"), () => setPanel(true));
      } else {
        // Oldest first, so the newest ends up on top
        [...items].reverse().forEach((i) => show(i.id, i.type, t(LOOK[i.type].label), describe(i), () => visit(i)));
      }

      // One sound, also when the dashboard is open in several tabs
      if (localStorage.getItem(MUTED_KEY) === "1" || localStorage.getItem(LAST_SOUND_KEY) === items[0].id) return;
      localStorage.setItem(LAST_SOUND_KEY, items[0].id);
      playChime(items.some((i) => i.type === "order") ? "order" : "stock");
    },
    [describe, isDarkMode, setPanel, t, visit]
  );

  // The connection below lives as long as the page; it always calls the newest popUp
  const popUpRef = useRef(popUp);
  useEffect(() => {
    popUpRef.current = popUp;
  }, [popUp]);

  const load = useCallback(async () => {
    const next = await getNotifications().catch(() => null);
    if (!next) return;
    setList(next);

    const known = seen.current;
    seen.current = new Set([...(known || []), ...next.items.map((i) => i.id)]);
    if (!known) return; // opening the dashboard: only the number on the bell
    const fresh = next.items.slice(0, NEWEST).filter((i) => !known.has(i.id) && !i.read);
    if (!fresh.length) return;
    popUpRef.current(fresh);
    if (fresh.some((i) => i.type === "order")) window.dispatchEvent(new Event(NEW_ORDER_EVENT));
  }, []);

  // Live signal; also every minute and when the tab is opened again, in case
  // the connection was lost for a while
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the request
    load();
    setMuted(localStorage.getItem(MUTED_KEY) === "1");

    let timer: ReturnType<typeof setTimeout> | undefined;
    const reload = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 200);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") reload();
    };

    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    const socket = apiUrl ? io(apiUrl, { transports: ["websocket", "polling"] }) : null;
    socket?.on("notifications:changed", reload);
    socket?.io.on("reconnect", reload);
    document.addEventListener("visibilitychange", onVisible);
    const interval = setInterval(reload, 60_000);
    const stopChime = prepareChime();

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      socket?.disconnect();
      stopChime();
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setPanel(false);
    };
    const onEscape = (e: KeyboardEvent) => e.key === "Escape" && setPanel(false);
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEscape);
    };
  }, [open, setPanel]);

  const readAll = async () => {
    setList((prev) => prev && { ...prev, unread: 0, items: prev.items.map((i) => ({ ...i, read: true })) });
    if (!(await markNotificationsRead().catch(() => false))) load();
  };

  const toggleSound = () => {
    localStorage.setItem(MUTED_KEY, muted ? "0" : "1");
    setMuted(!muted);
    if (muted) playChime("order"); // let them hear that it is on
  };

  const ago = (date: string) => {
    const minutes = minutesSince(date);
    if (minutes < 1) return t("notifyNow");
    if (minutes < 60) return t("notifyMinutes").replace("{n}", String(minutes));
    if (minutes < 24 * 60) return t("notifyHours").replace("{n}", String(Math.floor(minutes / 60)));
    return new Date(date).toLocaleDateString();
  };

  // Nothing to see for this user (no order and no inventory permission)
  if (list && list.pendingOrders === null && list.lowStock === null) return null;

  const muteText = isDarkMode ? "text-gray-400" : "text-gray-500";
  const strong = isDarkMode ? "text-gray-100" : "text-gray-900";
  const line = isDarkMode ? "border-gray-700" : "border-gray-100";
  const hover = isDarkMode ? "hover:bg-gray-700" : "hover:bg-gray-50";
  const unread = list?.unread || 0;
  const shown = (list?.items || []).filter((item) => !onlyUnread || !item.read);

  const now = [
    { count: list?.pendingOrders, label: "notifyPending", href: "/website-orders", color: "text-green-600" },
    { count: list?.lowStock, label: "notifyLowNow", href: "/inventory/low-stock", color: "text-orange-600" },
  ].filter((n) => n.count !== null && n.count !== undefined);

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        onClick={() => setPanel(!open)}
        title={t("notifications")}
        aria-label={`${t("notifications")}${unread ? ` (${unread})` : ""}`}
        aria-expanded={open}
        className={`relative p-2 rounded-lg transition-colors ${isDarkMode ? "hover:bg-gray-800" : "hover:bg-gray-50"}`}
      >
        <IoMdNotifications className={`w-5 h-5 ${isDarkMode ? "text-gray-300" : "text-gray-600"}`} />
        {unread > 0 && (
          <span
            data-testid="unread"
            className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          data-testid="notification-panel"
          className={`absolute right-0 mt-2 w-96 max-w-[calc(100vw-2rem)] rounded-xl shadow-2xl border z-[100] overflow-hidden ${
            isDarkMode ? "bg-gray-800 border-gray-700" : "bg-white border-gray-200"
          }`}
        >
          <div className={`flex items-center justify-between px-4 py-3 border-b ${line}`}>
            <h3 className={`font-semibold ${strong}`}>{t("notifications")}</h3>
            <div className="flex items-center gap-2">
              {unread > 0 && (
                <button type="button" onClick={readAll} className="text-xs font-medium text-indigo-500 hover:underline">
                  {t("notifyReadAll")}
                </button>
              )}
              <button
                type="button"
                onClick={toggleSound}
                title={t(muted ? "notifySoundOff" : "notifySoundOn")}
                aria-label={t(muted ? "notifySoundOff" : "notifySoundOn")}
                className={`p-1.5 rounded-lg ${hover} ${muteText}`}
              >
                {muted ? <IoMdVolumeOff className="w-5 h-5" /> : <IoMdVolumeHigh className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {now.length > 0 && (
            <div className={`flex gap-2 px-4 py-3 border-b ${line}`}>
              {now.map((n) => (
                <button
                  key={n.label}
                  type="button"
                  onClick={() => {
                    setPanel(false);
                    router.push(n.href);
                  }}
                  className={`flex-1 px-3 py-2 rounded-lg text-left border ${line} ${hover}`}
                >
                  <span className={`block text-lg font-bold ${n.count ? n.color : muteText}`}>{n.count}</span>
                  <span className={`block text-xs ${muteText}`}>{t(n.label)}</span>
                </button>
              ))}
            </div>
          )}

          <div className={`flex gap-2 px-4 py-2.5 border-b ${line}`}>
            {[false, true].map((value) => (
              <button
                key={String(value)}
                type="button"
                aria-pressed={onlyUnread === value}
                onClick={() => setOnlyUnread(value)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                  onlyUnread === value
                    ? "bg-indigo-600 text-white"
                    : isDarkMode ? "bg-gray-700 text-gray-300 hover:bg-gray-600" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {value ? `${t("notifyUnread")} (${unread})` : t("notifyAll")}
              </button>
            ))}
          </div>

          <div className="max-h-[55vh] overflow-y-auto">
            {!shown.length ? (
              <p className={`px-4 py-10 text-center text-sm ${muteText}`}>
                {t(!list ? "searchSearching" : onlyUnread ? "notifyNoUnread" : "notifyNone")}
              </p>
            ) : (
              shown.map((item) => {
                const { Icon, badge, label } = LOOK[item.type];
                return (
                  <div
                    key={item.id}
                    className={`flex items-center border-b last:border-b-0 transition-colors ${line} ${hover} ${
                      item.read ? "" : isDarkMode ? "bg-indigo-900/20" : "bg-indigo-50/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => visit(item)}
                      className={`flex items-start gap-3 flex-1 min-w-0 pl-4 py-3 text-left ${item.open ? "" : "opacity-60"}`}
                    >
                      <span className={`shrink-0 p-2 rounded-full ${badge}`}>
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className={`flex items-center gap-1.5 text-sm ${item.read ? "font-medium" : "font-semibold"} ${strong}`}>
                          {t(label)}
                          {!item.read && <span className="w-2 h-2 shrink-0 rounded-full bg-indigo-500" />}
                        </span>
                        <span className={`block text-sm truncate ${muteText}`}>{describe(item)}</span>
                        <span className={`block text-xs mt-0.5 ${muteText}`}>
                          {ago(item.createdAt)}
                          {!item.open && ` · ✓ ${t("notifyDone")}`}
                        </span>
                      </span>
                    </button>
                    {/* What is dealt with counts as read */}
                    {item.open && (
                      <button
                        type="button"
                        onClick={() => setRead(item, !item.read)}
                        title={t(item.read ? "notifyMarkUnread" : "notifyMarkRead")}
                        aria-label={t(item.read ? "notifyMarkUnread" : "notifyMarkRead")}
                        className={`mx-2 p-2 shrink-0 rounded-lg transition-colors ${
                          item.read ? muteText : "text-indigo-500"
                        } ${isDarkMode ? "hover:bg-gray-600" : "hover:bg-gray-200"}`}
                      >
                        {item.read ? <IoMdMailUnread className="w-4 h-4" /> : <IoMdMailOpen className="w-4 h-4" />}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

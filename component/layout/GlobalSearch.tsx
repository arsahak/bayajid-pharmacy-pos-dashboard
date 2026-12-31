"use client";

import { searchEverything, SearchResult } from "@/app/actions/search";
import { useLanguage } from "@/lib/LanguageContext";
import { useSidebar } from "@/lib/SidebarContext";
import { useStore } from "@/lib/store";
import { getTranslation } from "@/lib/translations";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { IoMdCart, IoMdClose, IoMdCube, IoMdDocument, IoMdPerson, IoMdSearch } from "react-icons/io";
import { getMenuItems } from "./Sidebar";

interface Hit {
  key: string;
  group: string;
  icon: React.ReactNode;
  title: string;
  detail: string;
  side?: string;
  alert?: boolean;
  href: string;
}

const MIN_LENGTH = 2;
const MAX_PAGES = 4;
const WAIT_MS = 250; // ask the server once the typing pauses, not for each letter

const money = (amount: number) => `৳${(amount || 0).toFixed(2)}`;

/** Menu pages with their names in both languages, so either one finds them */
const allPages = (language: string) => {
  const english = getMenuItems("en");
  const bangla = getMenuItems("bn");
  const seen = new Set<string>();
  return getMenuItems(language)
    .flatMap((item, i) => [
      { ...item, parent: "", words: `${english[i].label} ${bangla[i].label}` },
      ...(item.subItems || []).map((sub, j) => ({
        ...sub,
        icon: item.icon,
        parent: item.label,
        words: `${english[i].subItems?.[j].label} ${bangla[i].subItems?.[j].label}`,
      })),
    ])
    .filter((page) => !seen.has(page.path) && seen.add(page.path));
};

export default function GlobalSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const { isDarkMode } = useSidebar();
  const { language } = useLanguage();
  const hasPermission = useStore((state) => state.hasPermission);
  const t = (key: string) => getTranslation(key, language);

  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // The last answer and the text it belongs to; data null = the search failed
  const [answer, setAnswer] = useState<{ term: string; data: SearchResult | null }>({ term: "", data: null });

  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(""); // an older, slower answer must not replace a newer one
  const enterWaits = useRef(false); // Enter came before the answer (barcode scanner)

  const term = text.trim();
  const searching = term.length >= MIN_LENGTH && answer.term !== term;
  const failed = !searching && term.length >= MIN_LENGTH && !answer.data;

  const pages = useMemo(() => allPages(language), [language]);

  const findPages = (value: string): Hit[] => {
    const start = value.toLowerCase();
    return pages
      .filter((page) => !page.permission || [page.permission].flat().some(hasPermission))
      .filter((page) => ` ${page.words.toLowerCase()}`.includes(` ${start}`))
      .slice(0, MAX_PAGES)
      .map((page) => ({
        key: `page-${page.path}`,
        group: t("searchPages"),
        icon: page.icon,
        title: page.label,
        detail: page.parent,
        href: page.path,
      }));
  };

  const toHits = (value: string, data: SearchResult | null): Hit[] => [
    ...findPages(value),
    ...(data?.products || []).map((p) => ({
      key: p.id,
      group: t("products"),
      icon: <IoMdCube className="w-5 h-5" />,
      title: [p.name, p.strength].filter(Boolean).join(" "),
      detail: [p.genericName, `${t("stock")}: ${p.stock}`].filter(Boolean).join(" · "),
      side: money(p.price),
      alert: p.stock <= 0,
      href: `/products/${p.id}`,
    })),
    ...(data?.customers || []).map((c) => ({
      key: c.id,
      group: t("customers"),
      icon: <IoMdPerson className="w-5 h-5" />,
      title: c.name,
      detail: c.phone,
      href: `/customers/view-customer/${c.id}`,
    })),
    ...(data?.sales || []).map((s) => ({
      key: s.id,
      group: t("sales"),
      icon: <IoMdDocument className="w-5 h-5" />,
      title: s.saleNo,
      detail: `${new Date(s.createdAt).toLocaleDateString()} · ${s.status.replace("_", " ")}`,
      side: money(s.total),
      href: `/sales/${s.id}`,
    })),
    ...(data?.orders || []).map((o) => ({
      key: o.id,
      group: t("orders"),
      icon: <IoMdCart className="w-5 h-5" />,
      title: o.orderNo,
      detail: `${o.name} · ${o.status}`,
      side: money(o.total),
      href: `/website-orders/${o.id}`,
    })),
  ];

  const hits = term.length >= MIN_LENGTH ? toHits(term, answer.data) : [];

  const clear = () => {
    clearTimeout(timer.current);
    latest.current = "";
    enterWaits.current = false;
    setText("");
    setActive(0);
    setAnswer({ term: "", data: null });
  };

  const go = (hit: Hit) => {
    clear();
    setOpen(false);
    inputRef.current?.blur();
    router.push(hit.href);
  };

  const type = (value: string) => {
    const next = value.trim();
    setText(value);
    setActive(0);
    setOpen(true);
    enterWaits.current = false;
    if (next === latest.current) return;

    clearTimeout(timer.current);
    latest.current = next;
    if (next.length < MIN_LENGTH) return;
    timer.current = setTimeout(async () => {
      const data = await searchEverything(next).catch(() => null);
      if (latest.current !== next) return;
      const first = enterWaits.current && toHits(next, data)[0];
      if (first) go(first);
      else setAnswer({ term: next, data });
    }, WAIT_MS);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (hits.length) setActive((active + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length);
    } else if (e.key === "Enter") {
      if (!searching) {
        if (open && hits[active]) go(hits[active]);
      } else if (pathname !== "/pos") {
        enterWaits.current = true;
      } else if (/^\d{6,}$/.test(term)) {
        // A scan on the POS page: the page itself puts the product in the cart
        // (so Enter is not stopped here), and leaving would lose that cart.
        clear();
        setOpen(false);
      }
    }
  };

  // Ctrl+K (or Cmd+K) from anywhere
  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    const onOutside = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onShortcut);
    document.addEventListener("mousedown", onOutside);
    return () => {
      window.removeEventListener("keydown", onShortcut);
      document.removeEventListener("mousedown", onOutside);
      clearTimeout(timer.current);
    };
  }, []);

  // Keep the chosen row in view when moving with the arrow keys
  useEffect(() => {
    boxRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const muted = isDarkMode ? "text-gray-400" : "text-gray-500";

  return (
    <div ref={boxRef} className="hidden md:block relative flex-1 max-w-[400px] min-w-0">
      <div
        className={`flex items-center rounded-lg px-3 py-2 border transition-colors focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-transparent ${
          isDarkMode ? "bg-gray-800 border-gray-600" : "bg-gray-50 border-gray-200"
        }`}
      >
        {searching ? (
          <span className="w-4 h-4 mr-2 shrink-0 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
        ) : (
          <IoMdSearch className="w-4 h-4 mr-2 shrink-0 text-gray-400" />
        )}
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open && term.length >= MIN_LENGTH}
          aria-controls="global-search-list"
          aria-label={t("searchPlaceholder")}
          autoComplete="off"
          maxLength={100}
          value={text}
          onChange={(e) => type(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={t("searchPlaceholder")}
          className={`bg-transparent border-none outline-none text-sm w-full min-w-0 ${
            isDarkMode ? "text-gray-300 placeholder-gray-500" : "text-gray-700 placeholder-gray-400"
          }`}
        />
        {text ? (
          <button
            type="button"
            onClick={() => {
              clear();
              inputRef.current?.focus();
            }}
            aria-label={t("cancel")}
            className={`ml-2 shrink-0 ${muted}`}
          >
            <IoMdClose className="w-4 h-4" />
          </button>
        ) : (
          <kbd
            className={`ml-2 shrink-0 hidden lg:block px-1.5 py-0.5 rounded border text-[10px] font-sans ${
              isDarkMode ? "border-gray-600 text-gray-400" : "border-gray-300 text-gray-400 bg-white"
            }`}
          >
            Ctrl K
          </kbd>
        )}
      </div>

      {open && term.length >= MIN_LENGTH && (
        <div
          id="global-search-list"
          role="listbox"
          className={`absolute left-0 mt-2 w-full min-w-[320px] max-h-[70vh] overflow-y-auto rounded-xl shadow-2xl border py-2 ${
            isDarkMode ? "bg-gray-800 border-gray-700" : "bg-white border-gray-200"
          }`}
        >
          {hits.map((hit, i) => (
            <div key={hit.key}>
              {hit.group !== hits[i - 1]?.group && (
                <p className={`px-4 pt-2 pb-1 text-xs font-semibold uppercase tracking-wider ${muted}`}>{hit.group}</p>
              )}
              <button
                type="button"
                role="option"
                aria-selected={i === active}
                onMouseMove={() => i !== active && setActive(i)}
                onClick={() => go(hit)}
                className={`flex items-center gap-3 w-full text-left px-4 py-2 ${
                  i === active ? (isDarkMode ? "bg-gray-700" : "bg-indigo-50") : ""
                }`}
              >
                <span className={`shrink-0 ${muted}`}>{hit.icon}</span>
                <span className="flex-1 min-w-0">
                  <span className={`block truncate text-sm font-medium ${isDarkMode ? "text-gray-100" : "text-gray-900"}`}>
                    {hit.title}
                  </span>
                  {hit.detail && (
                    <span className={`block truncate text-xs ${hit.alert ? "text-red-500" : muted}`}>{hit.detail}</span>
                  )}
                </span>
                {hit.side && (
                  <span className={`shrink-0 text-sm font-semibold ${isDarkMode ? "text-gray-200" : "text-gray-700"}`}>
                    {hit.side}
                  </span>
                )}
              </button>
            </div>
          ))}
          {hits.length === 0 && (
            <p className={`px-4 py-6 text-center text-sm ${failed ? "text-red-500" : muted}`}>
              {t(searching ? "searchSearching" : failed ? "searchFailed" : "searchNothing")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

"use client";
import {
  createNote,
  deleteNote,
  deletePayment,
  DueList,
  DuePerson,
  getDueList,
  NoteFields,
  NoteItem,
  payDue,
  PayMethod,
  updateNote,
} from "@/app/actions/notes";
import ProtectedRoute from "@/component/ProtectedRoute";
import { useLanguage } from "@/lib/LanguageContext";
import { PermissionKey } from "@/lib/permissions";
import { useSidebar } from "@/lib/SidebarContext";
import { useStore } from "@/lib/store";
import { getTranslation } from "@/lib/translations";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  MdAdd,
  MdAttachMoney,
  MdCalendarToday,
  MdCheckCircle,
  MdEditNote,
  MdExpandMore,
  MdPerson,
  MdReceiptLong,
  MdRefresh,
  MdSearch,
  MdWarning,
} from "react-icons/md";
import SalesListSkeleton from "../SalesManagement/SalesListSkeleton";
import { DueHistory } from "./DueHistory";
import { NoteModal } from "./NoteModal";
import { PayModal } from "./PayModal";

type Tab = "due" | "paid";

const PER_PAGE = 10;

const EMPTY: DueList = { people: [], count: 0, total: 0, fromSales: 0, byHand: 0 };

// Constant: ProtectedRoute checks again whenever this array changes
const CAN_OPEN: PermissionKey[] = ["canCreateSales", "canViewSales", "canEditSales"];

const money = (amount: number) =>
  `৳${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The newest text written on a due of this customer */
const lastNote = (person: DuePerson) => [...person.entries].reverse().find((entry) => entry.note)?.note || "";

// The same coloured cards as on the Sales page
const CARD = {
  orange: ["from-orange-500 to-orange-600 shadow-orange-500/30", "text-orange-100"],
  green: ["from-green-500 to-green-600 shadow-green-500/30", "text-green-100"],
  blue: ["from-blue-500 to-blue-600 shadow-blue-500/30", "text-blue-100"],
  purple: ["from-purple-500 to-purple-600 shadow-purple-500/30", "text-purple-100"],
  indigo: ["from-indigo-500 to-indigo-600 shadow-indigo-500/30", "text-indigo-100"],
};

interface StatCardProps {
  color: keyof typeof CARD;
  label: string;
  value: string;
  icon: React.ReactNode;
  testId?: string;
}

const StatCard = ({ color, label, value, icon, testId }: StatCardProps) => (
  <div className={`relative overflow-hidden p-5 rounded-2xl bg-gradient-to-br shadow-lg text-white ${CARD[color][0]}`}>
    <div className="relative z-10 flex items-center justify-between">
      <div>
        <p className={`text-sm font-medium mb-1 opacity-90 ${CARD[color][1]}`}>{label}</p>
        <h3 className="text-2xl font-bold text-white" data-testid={testId}>{value}</h3>
      </div>
      <div className="p-3 rounded-xl bg-white/20 backdrop-blur-sm text-white shadow-inner text-2xl">{icon}</div>
    </div>
    <div className="absolute -bottom-6 -right-6 w-24 h-24 bg-white/10 rounded-full blur-2xl" />
  </div>
);

const NotesPage = () => {
  const { isDarkMode } = useSidebar();
  const { language } = useLanguage();
  const t = (key: string) => getTranslation(key, language);
  const hasPermission = useStore((state) => state.hasPermission);

  const [tab, setTab] = useState<Tab>("due");
  const [list, setList] = useState<DueList>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false); // the first load is done
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [openKey, setOpenKey] = useState(""); // the customer whose history is open
  const [payingKey, setPayingKey] = useState(""); // the customer who is paying
  // The due form: `item` null is a new due, with `person` for that customer
  const [form, setForm] = useState<{ item: NoteItem | null; person?: DuePerson } | null>(null);

  const load = useCallback(async () => {
    const result = await getDueList(tab);
    if (result.success) setList(result.data);
    else toast.error(result.error, { id: "notes-load" });
    setLoading(false);
    setReady(true);
  }, [tab]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the request
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return list.people;
    return list.people.filter((person) =>
      person.entries.some((i) => [i.name, i.phone, i.note, i.saleNo || ""].some((text) => text.toLowerCase().includes(q)))
    );
  }, [list, search]);

  // Never past the end: the last page can empty when a row is paid or deleted
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const current = Math.min(page, pages);
  const first = (current - 1) * PER_PAGE;
  const rows = shown.slice(first, first + PER_PAGE);

  const openTab = (next: Tab) => {
    if (next === tab) return;
    setPage(1);
    setLoading(true);
    setList(EMPTY);
    setOpenKey("");
    setTab(next);
  };

  const save = async (fields: NoteFields) => {
    const result = form?.item ? await updateNote(form.item, fields) : await createNote(fields);
    if (!result.success) {
      toast.error(result.error);
      return false;
    }
    toast.success(t("noteSaved"));
    await load();
    return true;
  };

  const pay = async (person: DuePerson, amount: number, method: PayMethod) => {
    const result = await payDue(person, amount, method);
    if (result.success) {
      setPayingKey("");
      toast.success(t("notePaySaved"));
    } else {
      toast.error(result.error);
    }
    await load();
  };

  const remove = async (question: string, action: () => Promise<{ success: boolean; error?: string }>, done: string) => {
    if (!window.confirm(question)) return;
    setBusy(true);
    const result = await action();
    if (result.success) toast.success(done);
    else toast.error(result.error || "Failed");
    await load();
    setBusy(false);
  };

  const canWrite = hasPermission("canCreateSales") || hasPermission("canEditSales");
  const canSettle = hasPermission("canEditSales");
  const muted = isDarkMode ? "text-gray-400" : "text-gray-600";
  const body = isDarkMode ? "text-gray-300" : "text-gray-700";
  const field = `py-2.5 rounded-xl border-2 transition-colors focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none ${
    isDarkMode
      ? "bg-gray-700 border-gray-600 text-gray-100 placeholder-gray-400 hover:border-gray-500"
      : "bg-gray-50 border-gray-300 text-gray-900 placeholder-gray-500 hover:border-gray-400"
  }`;
  const pageButton = `px-4 py-2 rounded-lg border transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
    isDarkMode ? "border-gray-600 text-gray-300 hover:bg-gray-700" : "border-gray-300 text-gray-700 hover:bg-gray-100"
  }`;
  const orange = isDarkMode ? "text-orange-400" : "text-orange-600";
  const green = isDarkMode ? "text-green-400" : "text-green-600";
  const columns = tab === "due" ? 7 : 6;
  const paying = list.people.find((person) => person.key === payingKey);

  if (!ready) return <SalesListSkeleton isDarkMode={isDarkMode} />;

  return (
    <ProtectedRoute requiredPermission={CAN_OPEN}>
      <div className={`min-h-screen p-6 transition-colors duration-300 ${isDarkMode ? "bg-gray-950" : "bg-slate-50"}`}>
        <div className="max-w-[1920px] mx-auto">
          {/* Header */}
          <div className="mb-6">
            <h1 className={`text-3xl font-bold mb-2 ${isDarkMode ? "text-gray-100" : "text-gray-900"}`}>{t("noteDueList")}</h1>
            <p className={muted}>{t("noteSubtitle")}</p>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <StatCard
              color={tab === "due" ? "orange" : "green"}
              label={t(tab === "due" ? "noteTotalDue" : "noteTotalPaid")}
              value={money(list.total)}
              icon={<MdAttachMoney />}
              testId="note-total"
            />
            <StatCard color="blue" label={t("customers")} value={String(list.count)} icon={<MdPerson />} />
            <StatCard color="purple" label={t("noteFromSales")} value={money(list.fromSales)} icon={<MdReceiptLong />} />
            <StatCard color="indigo" label={t("noteByHand")} value={money(list.byHand)} icon={<MdEditNote />} />
          </div>

          {/* Filters & Search */}
          <div
            className={`p-4 rounded-2xl border mb-6 shadow-sm ${
              isDarkMode ? "bg-gray-800 border-gray-700" : "bg-white border-gray-200"
            }`}
          >
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[200px] relative">
                <MdSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={t("noteSearch")}
                  className={`w-full pl-10 pr-4 ${field}`}
                />
              </div>

              <select value={tab} onChange={(e) => openTab(e.target.value as Tab)} aria-label={t("status")} className={`px-4 ${field}`}>
                <option value="due">{t("noteDue")}</option>
                <option value="paid">{t("notePaid")}</option>
              </select>

              <button
                onClick={() => {
                  setLoading(true);
                  load();
                }}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition-all shadow-md hover:shadow-lg flex items-center gap-2 font-medium"
              >
                <MdRefresh />
                {t("refresh")}
              </button>

              {canWrite && (
                <button
                  onClick={() => setForm({ item: null })}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-purple-700 text-white hover:from-purple-700 hover:to-purple-800 transition-all shadow-lg hover:shadow-xl flex items-center gap-2 font-medium"
                >
                  + {t("noteAdd")}
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          <div
            className={`rounded-2xl overflow-hidden shadow-xl border ${
              isDarkMode
                ? "bg-gray-800 border-gray-700 shadow-gray-900/20"
                : "bg-white border-gray-100 shadow-slate-200/50"
            }`}
          >
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr
                    className={`text-left text-xs font-semibold uppercase tracking-wider ${
                      isDarkMode ? "bg-gray-900/50 text-gray-400" : "bg-gray-50/80 text-gray-500"
                    }`}
                  >
                    <th className="px-4 py-4">{t("customer")}</th>
                    <th className="px-4 py-4">{t("date")}</th>
                    <th className="px-4 py-4 text-right whitespace-nowrap">{t("noteTaken")}</th>
                    <th className="px-4 py-4 text-right">{t("notePaid")}</th>
                    <th className="px-4 py-4 text-right">{t("noteDue")}</th>
                    <th className="px-4 py-4">{t("status")}</th>
                    {tab === "due" && <th className="px-4 py-4 text-center">{t("actions")}</th>}
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDarkMode ? "divide-gray-700" : "divide-gray-100"}`}>
                  {loading || shown.length === 0 ? (
                    <tr>
                      <td colSpan={columns} className={`text-center py-8 ${muted}`}>
                        {loading ? (
                          <span className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
                        ) : (
                          t(tab === "due" ? "noteNoDue" : "noteNoPaid")
                        )}
                      </td>
                    </tr>
                  ) : (
                    rows.map((person) => {
                      const open = person.key === openKey;
                      const note = lastNote(person);
                      const partly = tab === "due" && person.paid > 0;
                      const last = new Date(tab === "due" ? person.lastDueAt : person.lastPaidAt || person.lastDueAt);
                      return (
                        <Fragment key={person.key}>
                          <tr
                            onClick={() => setOpenKey(open ? "" : person.key)}
                            className={`group cursor-pointer transition-colors ${
                              isDarkMode
                                ? open ? "bg-gray-700/50" : "hover:bg-gray-700/50"
                                : open ? "bg-indigo-50/50" : "hover:bg-indigo-50/30"
                            }`}
                          >
                            <td className="px-4 py-4">
                              <div className="flex items-center gap-2">
                                <button
                                  aria-expanded={open}
                                  aria-label={t("noteHistory")}
                                  title={t("noteHistory")}
                                  className="p-0.5 -ml-1 rounded text-gray-400 shrink-0"
                                >
                                  <MdExpandMore size={22} className={`transition-transform ${open ? "" : "-rotate-90"}`} />
                                </button>
                                <div className="min-w-0">
                                  <span className={person.name ? `font-semibold ${body}` : "font-semibold text-orange-500"}>
                                    {person.name || t("noteNoName")}
                                  </span>
                                  {person.phone && (
                                    <a
                                      href={`tel:${person.phone}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="block w-fit text-xs text-gray-500 whitespace-nowrap"
                                    >
                                      {person.phone}
                                    </a>
                                  )}
                                  {note && <p className={`max-w-[14rem] truncate text-xs ${muted}`}>{note}</p>}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-4 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <MdCalendarToday className="text-gray-400" />
                                <span className={body}>{last.toLocaleDateString()}</span>
                              </div>
                              <span className="text-xs text-gray-500">{last.toLocaleTimeString()}</span>
                            </td>
                            <td className={`px-4 py-4 text-right whitespace-nowrap font-semibold ${body}`}>
                              {money(person.taken)}
                              {person.entries.length > 1 && (
                                <span className="block text-xs font-normal text-gray-500">
                                  {t("noteCount").replace("{n}", String(person.entries.length))}
                                </span>
                              )}
                            </td>
                            <td className={`px-4 py-4 text-right whitespace-nowrap font-semibold ${person.paid > 0 ? green : muted}`}>
                              {money(person.paid)}
                            </td>
                            <td className={`px-4 py-4 text-right whitespace-nowrap font-bold text-lg ${person.due > 0 ? orange : muted}`}>
                              {money(person.due)}
                            </td>
                            <td className="px-4 py-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold border uppercase ${
                                  tab === "paid"
                                    ? "bg-green-100 text-green-700 border-green-300"
                                    : partly
                                      ? "bg-blue-100 text-blue-700 border-blue-300"
                                      : "bg-orange-100 text-orange-700 border-orange-300"
                                }`}
                              >
                                {tab === "paid" ? <MdCheckCircle className="text-green-500" /> : <MdWarning className={partly ? "text-blue-500" : "text-orange-500"} />}
                                {t(tab === "paid" ? "notePaid" : partly ? "notePartly" : "noteDue")}
                              </span>
                            </td>
                            {tab === "due" && (
                              <td className="px-4 py-4" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-center gap-2">
                                  {canSettle && (
                                    <button
                                      onClick={() => setPayingKey(person.key)}
                                      disabled={busy}
                                      className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-sm font-medium whitespace-nowrap hover:bg-green-700 transition-colors disabled:opacity-50 flex items-center gap-1"
                                    >
                                      <MdAttachMoney /> {t("notePay")}
                                    </button>
                                  )}
                                  {canWrite && (
                                    <button
                                      onClick={() => setForm({ item: null, person })}
                                      disabled={busy}
                                      title={t("noteAdd")}
                                      aria-label={t("noteAdd")}
                                      className={`p-2 rounded-lg transition-colors text-gray-400 disabled:opacity-50 ${
                                        isDarkMode ? "hover:bg-gray-600 hover:text-purple-400" : "hover:bg-purple-50 hover:text-purple-600"
                                      }`}
                                    >
                                      <MdAdd size={20} />
                                    </button>
                                  )}
                                </div>
                              </td>
                            )}
                          </tr>
                          {open && (
                            <tr className={isDarkMode ? "bg-gray-900/40" : "bg-slate-50"}>
                              <td colSpan={columns} className="px-4 py-4">
                                <DueHistory
                                  isDarkMode={isDarkMode}
                                  t={t}
                                  money={money}
                                  person={person}
                                  busy={busy}
                                  canOpenSale={hasPermission("canViewSales")}
                                  canWrite={canWrite}
                                  canSettle={canSettle}
                                  onEdit={(item) => setForm({ item })}
                                  onDelete={(item) =>
                                    remove(`${t("noteDeleteAsk")}\n${item.name || item.note} · ${money(item.amount)}`, () => deleteNote(item.id), t("noteDeleted"))
                                  }
                                  onDeletePayment={(payment) =>
                                    remove(`${t("notePayDeleteAsk")}\n${money(payment.amount)}`, () => deletePayment(payment.id || ""), t("notePayDeleted"))
                                  }
                                />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {!loading && shown.length > 0 && (
              <div
                className={`px-6 py-4 border-t flex flex-wrap items-center justify-between gap-3 ${
                  isDarkMode ? "bg-gray-900/50 border-gray-700" : "bg-gray-50 border-gray-200"
                }`}
              >
                <div className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-700"}`} data-testid="page-info">
                  {t("notePageInfo")
                    .replace("{from}", String(first + 1))
                    .replace("{to}", String(first + rows.length))
                    .replace("{total}", String(shown.length))}
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setPage(current - 1)} disabled={current === 1} className={pageButton}>
                    {t("previous")}
                  </button>
                  <button onClick={() => setPage(current + 1)} disabled={current === pages} className={pageButton}>
                    {t("next")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {form && (
        <NoteModal
          key={form.item?.id || form.person?.key || "new"}
          isDarkMode={isDarkMode}
          t={t}
          item={form.item}
          person={form.person}
          onClose={() => setForm(null)}
          onSave={save}
        />
      )}

      {paying && (
        <PayModal
          isDarkMode={isDarkMode}
          t={t}
          money={money}
          person={paying}
          onClose={() => setPayingKey("")}
          onPay={(amount, method) => pay(paying, amount, method)}
        />
      )}
    </ProtectedRoute>
  );
};

export default NotesPage;

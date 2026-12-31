"use client";
import { DuePayment, DuePerson, NoteItem } from "@/app/actions/notes";
import Link from "next/link";
import { useMemo } from "react";
import { MdDelete, MdEdit } from "react-icons/md";
import { PAY_METHODS } from "./PayModal";

interface DueHistoryProps {
  isDarkMode: boolean;
  t: (key: string) => string;
  money: (amount: number) => string;
  person: DuePerson;
  busy: boolean;
  canOpenSale: boolean;
  canWrite: boolean;
  canSettle: boolean;
  onEdit: (item: NoteItem) => void;
  onDelete: (item: NoteItem) => void;
  onDeletePayment: (payment: DuePayment) => void;
}

type Line = { at: string; balance: number } & ({ due: NoteItem; payment?: undefined } | { payment: DuePayment; due?: undefined });

/** Every due and every payment of one customer by date, with what was left after each */
const toLines = (person: DuePerson): Line[] => {
  const lines = [
    ...person.entries.map((due) => ({ at: due.createdAt, due })),
    ...person.payments.map((payment) => ({ at: payment.at, payment })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  let balance = 0;
  return lines.map((line) => {
    balance = Math.round((balance + ("due" in line ? line.due.amount : -line.payment.amount)) * 100) / 100;
    return { ...line, balance };
  });
};

export const DueHistory = (props: DueHistoryProps) => {
  const { isDarkMode, t, money, person, busy, canOpenSale, canWrite, canSettle, onEdit, onDelete, onDeletePayment } = props;
  const lines = useMemo(() => toLines(person), [person]);

  const body = isDarkMode ? "text-gray-300" : "text-gray-700";
  const orange = isDarkMode ? "text-orange-400" : "text-orange-600";
  const green = isDarkMode ? "text-green-400" : "text-green-600";
  const link = isDarkMode ? "text-indigo-400" : "text-indigo-600";
  const iconButton = "p-1.5 rounded-lg transition-colors text-gray-400 disabled:opacity-50";
  const deleteButton = `${iconButton} ${isDarkMode ? "hover:bg-gray-600 hover:text-red-400" : "hover:bg-red-50 hover:text-red-600"}`;

  return (
    <div
      data-testid="due-history"
      className={`rounded-xl border overflow-hidden ${isDarkMode ? "bg-gray-800 border-gray-700" : "bg-white border-gray-200"}`}
    >
      <div className="max-h-[28rem] overflow-auto custom-scrollbar">
        <table className="w-full text-sm">
          <thead>
            <tr
              className={`sticky top-0 text-left text-xs font-semibold uppercase tracking-wider ${
                isDarkMode ? "bg-gray-900 text-gray-400" : "bg-gray-100 text-gray-500"
              }`}
            >
              <th className="px-4 py-3">{t("date")}</th>
              <th className="px-4 py-3">{t("note")}</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">{t("noteTook")}</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">{t("notePayLine")}</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">{t("noteBalance")}</th>
              <th className="px-4 py-3 whitespace-nowrap">{t("noteAddedBy")}</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className={`divide-y ${isDarkMode ? "divide-gray-700" : "divide-gray-100"}`}>
            {lines.map(({ at, due, payment, balance }) => {
              const method = PAY_METHODS.find((m) => m.value === payment?.method);
              return (
                <tr
                  key={due ? due.id : `${payment.id}-${at}`}
                  className={payment ? (isDarkMode ? "bg-green-500/10" : "bg-green-50/70") : undefined}
                >
                  <td className={`px-4 py-2.5 whitespace-nowrap ${body}`}>
                    {new Date(at).toLocaleDateString()}
                    <span className="block text-xs text-gray-500">{new Date(at).toLocaleTimeString()}</span>
                  </td>
                  <td className={`px-4 py-2.5 max-w-xs ${body}`}>
                    {due ? (
                      <>
                        {due.name && due.name !== person.name && <p className="text-xs text-gray-500">{due.name}</p>}
                        {due.note && <p className="break-words whitespace-pre-wrap">{due.note}</p>}
                        {due.saleNo &&
                          (canOpenSale ? (
                            <Link href={`/sales/${due.id}`} className={`font-semibold hover:underline ${link}`}>
                              {due.saleNo}
                            </Link>
                          ) : (
                            <span className="text-gray-500">{due.saleNo}</span>
                          ))}
                      </>
                    ) : (
                      <span className={`font-semibold ${green}`}>
                        {t("notePayLine")}
                        {method && ` · ${t(method.label)}`}
                      </span>
                    )}
                  </td>
                  <td className={`px-4 py-2.5 text-right whitespace-nowrap font-semibold ${orange}`}>
                    {due && due.amount > 0 && money(due.amount)}
                  </td>
                  <td className={`px-4 py-2.5 text-right whitespace-nowrap font-semibold ${green}`}>
                    {payment && money(payment.amount)}
                  </td>
                  <td className={`px-4 py-2.5 text-right whitespace-nowrap font-bold ${isDarkMode ? "text-gray-100" : "text-gray-900"}`}>
                    {money(balance)}
                  </td>
                  <td className={`px-4 py-2.5 ${body}`}>{(due || payment).by || "N/A"}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-end gap-1">
                      {due?.open && canWrite && (
                        <button
                          onClick={() => onEdit(due)}
                          disabled={busy}
                          title={t("noteEdit")}
                          aria-label={t("noteEdit")}
                          className={`${iconButton} ${isDarkMode ? "hover:bg-gray-600 hover:text-green-400" : "hover:bg-green-50 hover:text-green-600"}`}
                        >
                          <MdEdit size={18} />
                        </button>
                      )}
                      {due?.open && due.type === "note" && due.paid === 0 && canSettle && (
                        <button
                          onClick={() => onDelete(due)}
                          disabled={busy}
                          title={t("delete")}
                          aria-label={t("delete")}
                          className={deleteButton}
                        >
                          <MdDelete size={18} />
                        </button>
                      )}
                      {payment?.id && canSettle && (
                        <button
                          onClick={() => onDeletePayment(payment)}
                          disabled={busy}
                          title={t("notePayDelete")}
                          aria-label={t("notePayDelete")}
                          className={deleteButton}
                        >
                          <MdDelete size={18} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

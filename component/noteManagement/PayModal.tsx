"use client";
import { DuePerson, PayMethod } from "@/app/actions/notes";
import { useState } from "react";
import { MdCheckCircle, MdClose } from "react-icons/md";

interface PayModalProps {
  isDarkMode: boolean;
  t: (key: string) => string;
  money: (amount: number) => string;
  person: DuePerson;
  onClose: () => void;
  /** Closes the form when it was saved */
  onPay: (amount: number, method: PayMethod) => Promise<void>;
}

export const PAY_METHODS: { value: PayMethod; label: string }[] = [
  { value: "cash", label: "cash" },
  { value: "card", label: "card" },
  { value: "mobile_wallet", label: "wallet" },
];

export const PayModal = ({ isDarkMode, t, money, person, onClose, onPay }: PayModalProps) => {
  // Notes without an amount have nothing to type, they are only closed
  const [text, setText] = useState(person.due > 0 ? "" : "0");
  const [method, setMethod] = useState<PayMethod>("cash");
  const [saving, setSaving] = useState(false);

  const amount = Math.round(Number(text) * 100) / 100;
  const valid = text !== "" && amount <= person.due && (amount > 0 || person.due === 0);
  const left = Math.max(0, Math.round((person.due - (amount || 0)) * 100) / 100);

  const save = async () => {
    setSaving(true);
    await onPay(amount, method);
    setSaving(false);
  };

  const strong = isDarkMode ? "text-gray-100" : "text-gray-900";
  const muted = isDarkMode ? "text-gray-400" : "text-gray-600";
  const orange = isDarkMode ? "text-orange-400" : "text-orange-600";
  const green = isDarkMode ? "text-green-400" : "text-green-600";
  const label = `block text-sm font-medium mb-1.5 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && !saving) save();
        }}
        className={`max-w-md w-full rounded-2xl shadow-2xl p-6 ${isDarkMode ? "bg-gray-800" : "bg-white"}`}
      >
        <div className="flex items-start justify-between mb-5">
          <div>
            <h2 className={`text-xl font-bold ${strong}`}>{t("notePay")}</h2>
            <p className={`text-sm mt-1 ${muted}`}>{[person.name || t("noteNoName"), person.phone].filter(Boolean).join(" · ")}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("cancel")} className="p-1 text-gray-400 hover:text-gray-600">
            <MdClose size={22} />
          </button>
        </div>

        <div className={`flex items-center justify-between px-4 py-3 rounded-xl mb-4 ${isDarkMode ? "bg-gray-700" : "bg-orange-50"}`}>
          <span className={`text-sm font-medium ${muted}`}>{t("noteTotalDue")}</span>
          <span className={`text-xl font-bold ${orange}`}>{money(person.due)}</span>
        </div>

        {person.due > 0 && (
          <>
            <div className="mb-4">
              <label className={label} htmlFor="pay-amount">{t("notePayAmount")}</label>
              <div className="flex gap-2">
                <input
                  id="pay-amount"
                  name="payAmount"
                  type="number"
                  inputMode="decimal"
                  autoFocus
                  min="0.01"
                  max={person.due}
                  step="0.01"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="0"
                  className={`flex-1 min-w-0 px-4 py-2.5 rounded-xl border-2 text-lg font-semibold outline-none transition-colors focus:ring-2 focus:ring-indigo-500 focus:border-transparent ${
                    isDarkMode
                      ? "bg-gray-700 border-gray-600 text-gray-100 placeholder-gray-400"
                      : "bg-gray-50 border-gray-300 text-gray-900 placeholder-gray-500"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setText(String(person.due))}
                  className={`px-4 py-2.5 rounded-xl border-2 text-sm font-medium whitespace-nowrap ${
                    isDarkMode ? "border-gray-600 text-gray-100 hover:bg-gray-700" : "border-gray-300 text-gray-900 hover:bg-gray-100"
                  }`}
                >
                  {t("notePayFull")}
                </button>
              </div>
            </div>

            <div className="mb-4">
              <span className={label}>{t("paymentMethod")}</span>
              <div className="grid grid-cols-3 gap-2">
                {PAY_METHODS.map(({ value, label: key }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={method === value}
                    onClick={() => setMethod(value)}
                    className={`px-3 py-2 rounded-xl border-2 text-sm font-medium transition-colors ${
                      method === value
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : isDarkMode
                          ? "border-gray-600 text-gray-300 hover:bg-gray-700"
                          : "border-gray-300 text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    {t(key)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between mb-6 px-1">
              <span className={`text-sm ${muted}`}>{t("notePayLeft")}</span>
              <span className={`text-lg font-bold ${left > 0 ? orange : green}`} data-testid="pay-left">{money(left)}</span>
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={!valid || saving}
          className="w-full px-4 py-2.5 rounded-xl font-semibold bg-green-600 text-white hover:bg-green-700 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          <MdCheckCircle /> {t("notePaySave")}
        </button>
      </form>
    </div>
  );
};

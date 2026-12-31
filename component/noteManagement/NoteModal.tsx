"use client";
import { NoteFields, NoteItem } from "@/app/actions/notes";
import { useState } from "react";
import { MdClose, MdSave } from "react-icons/md";

interface NoteModalProps {
  isDarkMode: boolean;
  t: (key: string) => string;
  /** The due that is edited; null = a new one */
  item: NoteItem | null;
  /** A new due for a customer already on the list */
  person?: { name: string; phone: string };
  onClose: () => void;
  /** Resolves to true when it was saved */
  onSave: (fields: NoteFields) => Promise<boolean>;
}

const EMPTY: NoteFields = { name: "", phone: "", amount: "", note: "" };

export const NoteModal = ({ isDarkMode, t, item, person, onClose, onSave }: NoteModalProps) => {
  const [fields, setFields] = useState<NoteFields>(
    item
      ? { name: item.name, phone: item.phone, amount: item.amount ? String(item.amount) : "", note: item.note }
      : { ...EMPTY, name: person?.name || "", phone: person?.phone || "" }
  );
  const [saving, setSaving] = useState(false);
  const isSale = item?.type === "sale"; // its name and amount come from the sale

  const set = (key: keyof NoteFields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setFields((prev) => ({ ...prev, [key]: e.target.value }));

  const save = async (another: boolean) => {
    setSaving(true);
    const saved = await onSave(fields);
    setSaving(false);
    if (!saved) return;
    if (another) setFields(EMPTY);
    else onClose();
  };

  const canSave = !saving && (isSale || !!fields.name.trim() || !!fields.note.trim());
  const label = `block text-sm font-medium mb-1.5 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`;
  const input = `w-full px-4 py-2.5 rounded-xl border-2 outline-none transition-colors focus:ring-2 focus:ring-indigo-500 focus:border-transparent ${
    isDarkMode
      ? "bg-gray-700 border-gray-600 text-gray-100 placeholder-gray-400"
      : "bg-gray-50 border-gray-300 text-gray-900 placeholder-gray-500"
  }`;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) save(false);
        }}
        className={`max-w-md w-full rounded-2xl shadow-2xl p-6 ${isDarkMode ? "bg-gray-800" : "bg-white"}`}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className={`text-xl font-bold ${isDarkMode ? "text-gray-100" : "text-gray-900"}`}>
            {item ? t("noteEdit") : t("noteAdd")}
          </h2>
          <button type="button" onClick={onClose} aria-label={t("cancel")} className="p-1 text-gray-400 hover:text-gray-600">
            <MdClose size={22} />
          </button>
        </div>

        {isSale ? (
          <p className={`mb-4 text-sm ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>
            {item.saleNo} · ৳{item.amount.toFixed(2)}
          </p>
        ) : (
          <>
            <div className="mb-4">
              <label className={label} htmlFor="note-name">{t("name")}</label>
              <input id="note-name" name="name" autoFocus={!person} maxLength={100} value={fields.name} onChange={set("name")} className={input} />
            </div>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div>
                <label className={label} htmlFor="note-phone">{t("noteMobile")}</label>
                <input id="note-phone" name="phone" type="tel" maxLength={30} value={fields.phone} onChange={set("phone")} placeholder="01XXXXXXXXX" className={input} />
              </div>
              <div>
                <label className={label} htmlFor="note-amount">{t("noteDueAmount")}</label>
                <input id="note-amount" name="amount" type="number" autoFocus={!!person} min="0" max="10000000" step="0.01" value={fields.amount} onChange={set("amount")} placeholder="0" className={input} />
              </div>
            </div>
          </>
        )}

        <div className="mb-6">
          <label className={label} htmlFor="note-text">{t("note")}</label>
          <textarea id="note-text" name="note" rows={3} autoFocus={isSale} maxLength={1000} value={fields.note} onChange={set("note")} placeholder={isSale ? t("noteWhoTook") : ""} className={input} />
        </div>

        <div className="flex gap-3">
          {!item && !person && (
            <button
              type="button"
              disabled={!canSave}
              onClick={() => save(true)}
              className={`flex-1 px-4 py-2.5 rounded-xl font-semibold border-2 disabled:opacity-50 ${
                isDarkMode ? "border-gray-600 text-gray-100 hover:bg-gray-700" : "border-gray-300 text-gray-900 hover:bg-gray-100"
              }`}
            >
              {t("noteSaveAnother")}
            </button>
          )}
          <button
            type="submit"
            disabled={!canSave}
            className="flex-1 px-4 py-2.5 rounded-xl font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <MdSave /> {t("save")}
          </button>
        </div>
      </form>
    </div>
  );
};

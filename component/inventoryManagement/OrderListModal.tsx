"use client";
import { getInvoiceDetails } from "@/app/actions/settings";
import { useLanguage } from "@/lib/LanguageContext";
import { DEFAULT_SHOP } from "@/lib/shopDetails";
import { useSidebar } from "@/lib/SidebarContext";
import { getTranslation } from "@/lib/translations";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { MdClose, MdImage, MdPictureAsPdf, MdSearch } from "react-icons/md";

export interface OrderItem {
  id: string;
  name: string;
  category?: string;
  stock: number;
  minStock: number;
}

interface OrderListModalProps {
  company: string;
  storeName: string;
  items: OrderItem[];
  /** Typed boxes per item id. Kept by the page: the popup closes after a download, the numbers stay */
  quantities: Record<string, string>;
  onQuantities: (quantities: Record<string, string>) => void;
  onClose: () => void;
}

const SHEET_WIDTH = 794; // A4 at 96 dpi
const SCALE = 2;
const cell = { padding: "8px 10px", border: "1px solid #cbd5e1", verticalAlign: "middle" } as const;

/**
 * Cuts the drawn sheet into A4 pages between two rows, never through one. Every
 * page after the first starts with the table's heading again.
 */
const makePdf = async (sheet: HTMLElement, canvas: HTMLCanvasElement) => {
  const { jsPDF } = await import("jspdf");
  const top = sheet.getBoundingClientRect().top;
  const edge = (element: Element, side: "top" | "bottom") => Math.round((element.getBoundingClientRect()[side] - top) * SCALE);
  const head = sheet.querySelector("thead")!;
  const headTop = edge(head, "top");
  const headHeight = edge(head, "bottom") - headTop;
  const rowEnds = [...sheet.querySelectorAll("tbody tr")].map((row) => edge(row, "bottom"));
  const pageHeight = Math.floor((canvas.width * 297) / 210);
  const margin = 40 * SCALE;

  const pages: HTMLCanvasElement[] = [];
  for (let from = 0; from < canvas.height; ) {
    const first = from === 0;
    const offset = first ? 0 : margin + headHeight;
    const room = pageHeight - offset - margin;
    // The end of the sheet (its total) when that fits, else the last row that does
    const fits = [...rowEnds, canvas.height].filter((end) => end > from && end - from <= room);
    const to = fits.length ? fits[fits.length - 1] : Math.min(from + room, canvas.height);

    const page = document.createElement("canvas");
    page.width = canvas.width;
    page.height = pageHeight;
    const pen = page.getContext("2d")!;
    pen.fillStyle = "#ffffff";
    pen.fillRect(0, 0, page.width, page.height);
    // Without rows left only the total follows: no heading for it
    if (!first && rowEnds.some((end) => end > from)) {
      pen.drawImage(canvas, 0, headTop, canvas.width, headHeight, 0, margin, canvas.width, headHeight);
    }
    pen.drawImage(canvas, 0, from, canvas.width, to - from, 0, offset, canvas.width, to - from);
    pages.push(page);
    from = to;
  }

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  pages.forEach((page, i) => {
    if (i) pdf.addPage();
    pdf.addImage(page.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
    if (pages.length > 1) pdf.setFontSize(9).setTextColor(100).text(`Page ${i + 1} of ${pages.length}`, 200, 290, { align: "right" });
  });
  return pdf.output("blob");
};

const save = (file: Blob, name: string) => {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};

/** Asks how many boxes to order of each medicine and makes the list for the company as JPG or PDF */
const OrderListModal = ({ company, storeName, items, quantities, onQuantities, onClose }: OrderListModalProps) => {
  const { isDarkMode } = useSidebar();
  const { language } = useLanguage();
  const t = (key: string) => getTranslation(key, language);
  const [shop, setShop] = useState(DEFAULT_SHOP);
  const [shopLoaded, setShopLoaded] = useState(false);
  const [search, setSearch] = useState("");
  const [working, setWorking] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // The same details as on the invoice
  useEffect(() => {
    getInvoiceDetails()
      .then((saved) => setShop({ ...DEFAULT_SHOP, ...saved }))
      .finally(() => setShopLoaded(true));
  }, []);

  const boxes = (item: OrderItem) => Number(quantities[item.id] || 0);
  const ordered = items.filter((item) => boxes(item) > 0);
  const total = ordered.reduce((sum, item) => sum + boxes(item), 0);
  const shown = items.filter((item) => item.name.toLowerCase().includes(search.trim().toLowerCase()));
  const today = new Date();

  const download = async (type: "jpg" | "pdf") => {
    const sheet = sheetRef.current;
    if (!sheet || working) return;
    setWorking(true);
    try {
      const html2canvas = (await import("html2canvas-pro")).default;
      const canvas = await html2canvas(sheet, { scale: SCALE, backgroundColor: "#ffffff", logging: false });
      const file =
        type === "pdf"
          ? await makePdf(sheet, canvas)
          : await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.92));
      if (!file) throw new Error("The picture is empty");
      const day = [today.getFullYear(), today.getMonth() + 1, today.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
      save(file, `Order-${company.replace(/[^\p{L}\p{M}\p{N}+&.]+/gu, "-") || "List"}-${day}.${type}`);
      toast.success(t("orderDone"));
      onClose();
    } catch (error) {
      console.error("Order list error:", error);
      toast.error(t("orderFailed"));
    } finally {
      setWorking(false);
    }
  };

  // Enter goes on to the next medicine
  const nextField = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const fields = [...(listRef.current?.querySelectorAll("input") || [])];
    fields[fields.indexOf(e.currentTarget) + 1]?.focus();
  };

  const strong = isDarkMode ? "text-gray-100" : "text-gray-900";
  const muted = isDarkMode ? "text-gray-400" : "text-gray-600";
  const line = isDarkMode ? "border-gray-700" : "border-gray-200";
  const field = `rounded-xl border-2 outline-none transition-colors focus:ring-2 focus:ring-indigo-500 focus:border-transparent ${
    isDarkMode
      ? "bg-gray-700 border-gray-600 text-gray-100 placeholder-gray-400"
      : "bg-gray-50 border-gray-300 text-gray-900 placeholder-gray-500"
  }`;
  const button =
    "flex-1 sm:flex-none px-3 sm:px-4 py-2.5 rounded-xl text-white text-sm sm:text-base font-medium flex items-center justify-center gap-2 whitespace-nowrap transition-all disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
      <div
        role="dialog"
        aria-label={t("orderList")}
        className={`max-w-2xl w-full max-h-[90vh] flex flex-col rounded-2xl shadow-2xl ${isDarkMode ? "bg-gray-800" : "bg-white"}`}
      >
        <div className={`p-5 border-b ${line}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className={`text-xl font-bold break-words ${strong}`}>
                {t("orderList")}
                {company && ` · ${company}`}
              </h2>
              <p className={`text-sm mt-1 ${muted}`}>{t("orderHint")}</p>
            </div>
            <button type="button" onClick={onClose} aria-label={t("cancel")} className="p-1 text-gray-400 hover:text-gray-600">
              <MdClose size={22} />
            </button>
          </div>
          <div className="relative mt-4">
            <MdSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("orderFind")}
              aria-label={t("orderFind")}
              className={`w-full pl-10 pr-4 py-2 ${field}`}
            />
          </div>
        </div>

        <div ref={listRef} className={`flex-1 min-h-0 overflow-y-auto px-5 divide-y ${isDarkMode ? "divide-gray-700" : "divide-gray-100"}`}>
          {shown.map((item) => (
            <div key={item.id} data-testid="order-row" className="flex items-center gap-3 py-2.5">
              <div className="flex-1 min-w-0">
                <p className={`font-semibold break-words ${strong}`}>{item.name}</p>
                <p className={`text-xs ${muted}`}>
                  {t("lowStockNow")}: <span className={item.stock <= 0 ? "text-red-500 font-semibold" : ""}>{item.stock} {t("orderPcs")}</span> ·{" "}
                  {t("lowStockMin")}: {item.minStock} {t("orderPcs")}
                </p>
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={5}
                value={quantities[item.id] || ""}
                onChange={(e) => onQuantities({ ...quantities, [item.id]: e.target.value.replace(/\D/g, "") })}
                onKeyDown={nextField}
                placeholder="0"
                aria-label={item.name}
                className={`w-24 px-3 py-2 text-center font-semibold ${field} ${boxes(item) > 0 ? "!border-green-500" : ""}`}
              />
              <span className={`text-sm w-8 ${muted}`}>{t("orderBox")}</span>
            </div>
          ))}
          {!shown.length && <p className={`py-10 text-center ${muted}`}>{t("lowStockNoMatch")}</p>}
        </div>

        <div className={`p-5 border-t flex flex-wrap items-center justify-between gap-3 ${line}`}>
          <p className={`font-semibold ${strong}`} data-testid="order-total">
            {t("orderTotal").replace("{n}", String(ordered.length)).replace("{q}", String(total))}
          </p>
          <div className="flex flex-wrap gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => download("jpg")}
              disabled={!ordered.length || !shopLoaded || working}
              className={`${button} bg-indigo-600 hover:bg-indigo-700`}
            >
              <MdImage /> {t("orderJpg")}
            </button>
            <button
              type="button"
              onClick={() => download("pdf")}
              disabled={!ordered.length || !shopLoaded || working}
              className={`${button} bg-red-600 hover:bg-red-700`}
            >
              <MdPictureAsPdf /> {t("orderPdf")}
            </button>
          </div>
        </div>
      </div>

      {/* What the company gets: drawn out of sight, English like the invoice */}
      <div aria-hidden className="fixed top-0 -left-[10000px]">
        <div
          ref={sheetRef}
          data-testid="order-sheet"
          style={{ width: SHEET_WIDTH, padding: 40, background: "#ffffff", color: "#0f172a", fontFamily: "Arial, Helvetica, sans-serif", fontSize: 15, lineHeight: 1.4 }}
        >
          <div style={{ textAlign: "center", borderBottom: "2px solid #0f172a", paddingBottom: 14, marginBottom: 16 }}>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{shop.businessName || storeName}</div>
            {shop.proprietor && <div style={{ fontWeight: 700 }}>Proprietor: {shop.proprietor}</div>}
            {shop.address && <div>{shop.address}</div>}
            {shop.phone && <div>Mobile: {shop.phone}</div>}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 20, marginBottom: 14, fontSize: 16 }}>
            <div>
              <b>Medicine Order</b>
              {company && ` for ${company}`}
            </div>
            <div style={{ whiteSpace: "nowrap" }}>
              <b>Date:</b> {today.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
            </div>
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#e2e8f0" }}>
                <th style={{ ...cell, width: 50 }}>SL</th>
                <th style={{ ...cell, textAlign: "left" }}>Medicine</th>
                <th style={{ ...cell, width: 130, textAlign: "left" }}>Type</th>
                <th style={{ ...cell, width: 110 }}>Quantity</th>
              </tr>
            </thead>
            <tbody>
              {ordered.map((item, i) => (
                <tr key={item.id}>
                  <td style={{ ...cell, textAlign: "center" }}>{i + 1}</td>
                  <td style={{ ...cell, fontWeight: 700 }}>{item.name}</td>
                  <td style={{ ...cell, fontSize: 13 }}>{item.category?.toUpperCase()}</td>
                  <td style={{ ...cell, textAlign: "center", fontWeight: 700 }}>{boxes(item)} Box</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14, fontWeight: 700 }}>
            <span>Total medicines: {ordered.length}</span>
            <span>Total quantity: {total} Box</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrderListModal;

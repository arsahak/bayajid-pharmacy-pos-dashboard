"use client";

import PermissionGuard from "@/component/PermissionGuard";
import { Barcode } from "@/app/actions/barcode";
import BarcodeGenerator from "@/component/brcodeManagement/BarcodeGenerator";
import BarcodeList from "@/component/brcodeManagement/BarcodeList";
import { useLanguage } from "@/lib/LanguageContext";
import { getTranslation } from "@/lib/translations";
import { BiBarcodeReader } from "react-icons/bi";

interface Product {
  _id: string;
  name: string;
  sku: string;
}

interface BarcodePageContentProps {
  barcodes: Barcode[];
  totalPages: number;
  currentPage: number;
  total: number;
  onRefresh?: () => void;
}

export default function BarcodePageContent({
  barcodes,
  totalPages,
  currentPage,
  total,
  onRefresh,
}: BarcodePageContentProps) {
  const { language } = useLanguage();

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-blue-500 rounded-lg">
            <BiBarcodeReader className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">
              {getTranslation("barcodeManagement", language)}
            </h1>
            <p className="text-sm text-gray-500">
              {getTranslation("generateAndManageBarcodes", language)}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Generator - Left side */}
        <div className="lg:col-span-1">
          <PermissionGuard permission={["canGenerateBarcodes", "canManageBarcodes"]}>
            <BarcodeGenerator
              language={language as "en" | "bn"}
              onSaved={onRefresh}
            />
          </PermissionGuard>
        </div>

        {/* List - Right side */}
        <div className="lg:col-span-2">
          <BarcodeList
            initialBarcodes={barcodes}
            totalPages={totalPages}
            currentPage={currentPage}
            total={total}
            language={language as "en" | "bn"}
            onRefresh={onRefresh}
          />
        </div>
      </div>
    </div>
  );
}

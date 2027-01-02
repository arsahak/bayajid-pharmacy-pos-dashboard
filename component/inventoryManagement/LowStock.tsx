"use client";
import { useSearchParams } from "next/navigation";
import LowStockAlerts from "./LowStockAlerts";
import LowStockProducts from "./LowStockProducts";

/** The low stock page: all companies, or the products of one with ?company= */
const LowStock = () => {
  // Read here and not on the server, so that the page opens at once
  const params = useSearchParams();
  const company = params.get("company");
  const store = params.get("store") || undefined;

  // ?company= (empty) is the group of products without a company name
  return company === null ? (
    <LowStockAlerts store={store} />
  ) : (
    <LowStockProducts key={company} company={company} store={store} />
  );
};

export default LowStock;

import StockAdjustments from "@/component/inventoryManagement/StockAdjustments";
import { Suspense } from "react";

const AdjustmentsPage = () => {
  return (
    <Suspense>
      <StockAdjustments />
    </Suspense>
  );
};

export default AdjustmentsPage;

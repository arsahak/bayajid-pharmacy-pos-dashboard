import LowStock from "@/component/inventoryManagement/LowStock";
import { Suspense } from "react";

const LowStockPage = () => {
  return (
    <Suspense>
      <LowStock />
    </Suspense>
  );
};

export default LowStockPage;

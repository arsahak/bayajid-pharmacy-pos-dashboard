const base = (isDarkMode: boolean) => `animate-pulse rounded ${isDarkMode ? "bg-gray-700" : "bg-gray-200"}`;

/** In place of the company cards while they load */
export const CompanyCardsSkeleton = ({ isDarkMode, count = 12 }: { isDarkMode: boolean; count?: number }) => (
  <>
    {[...Array(count)].map((_, i) => (
      <div
        key={i}
        data-testid="company-skeleton"
        className={`flex items-center gap-3 p-4 rounded-xl border ${isDarkMode ? "border-gray-700" : "border-gray-100"}`}
      >
        <div className={`w-9 h-9 flex-shrink-0 !rounded-lg ${base(isDarkMode)}`} />
        <div className="flex-1 space-y-2">
          <div className={`h-4 w-2/3 ${base(isDarkMode)}`} />
          <div className={`h-5 w-1/2 ${base(isDarkMode)}`} />
        </div>
      </div>
    ))}
  </>
);

/** In place of the rows of the product table while they load */
export const ProductRowsSkeleton = ({ isDarkMode, count = 8 }: { isDarkMode: boolean; count?: number }) => (
  <>
    {[...Array(count)].map((_, i) => (
      <tr key={i} data-testid="product-skeleton">
        <td className="px-6 py-4">
          <div className={`h-4 w-40 mb-2 ${base(isDarkMode)}`} />
          <div className={`h-3 w-24 ${base(isDarkMode)}`} />
        </td>
        {["w-8", "w-8", "w-44", "w-20", "w-24 h-9", "w-16 h-7"].map((size, cell) => (
          <td key={cell} className="px-6 py-4">
            <div className={`mx-auto ${size.includes("h-") ? size : `${size} h-4`} ${base(isDarkMode)}`} />
          </td>
        ))}
      </tr>
    ))}
  </>
);

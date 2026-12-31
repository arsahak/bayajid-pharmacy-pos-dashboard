import { PermissionKey } from "./permissions";

/**
 * Who may open which page. Several permissions: one of them is enough, the same as
 * on the server. The first match counts, so special pages stand above their list.
 */
const PAGES: [RegExp, PermissionKey[]][] = [
  [/^\/$/, ["canViewDashboard"]],
  [/^\/pos\b/, ["canCreateSales"]],

  [/^\/products\/(categories|brands)\/(add|add-new-category)$/, ["canAddProducts", "canManageCategories"]],
  [/^\/products\/(categories\/[^/]+\/edit|brands\/edit\/[^/]+)$/, ["canEditProducts", "canManageCategories"]],
  [/^\/products\/add-new-product$/, ["canAddProducts"]],
  [/^\/products\/[^/]+\/edit$/, ["canEditProducts"]],
  [/^\/products\b/, ["canViewProducts"]],

  [/^\/suppliers\/add$/, ["canAddSuppliers", "canManageSuppliers"]],
  [/^\/suppliers\/edit\//, ["canEditSuppliers", "canManageSuppliers"]],
  [/^\/suppliers\b/, ["canViewSuppliers", "canManageSuppliers"]],

  [/^\/sourced-items\b/, ["canViewInventory", "canManageInventory"]],
  [/^\/inventory\/adjustments$/, ["canAdjustStock", "canManageInventory"]],
  [/^\/inventory\b/, ["canViewInventory", "canManageInventory", "canAdjustStock"]],

  [/^\/sales\/add-sale$/, ["canCreateSales"]],
  [/^\/sales\/edit-sale\//, ["canEditSales"]],
  [/^\/sales\b/, ["canViewSales"]],
  [/^\/due-list\b/, ["canCreateSales", "canViewSales", "canEditSales"]],
  [/^\/website-orders\b/, ["canViewOrders"]],

  [/^\/customers\/create-customer$/, ["canAddCustomers"]],
  [/^\/customers\/edit-customer\//, ["canEditCustomers"]],
  [/^\/customers\b/, ["canViewCustomers"]],

  [/^\/reports(\/sales)?$/, ["canViewReports", "canViewSalesReports"]],
  [/^\/reports\b/, ["canViewReports"]],

  [/^\/users\/create-user$/, ["canAddUsers"]],
  [/^\/users\/[^/]+\/edit$/, ["canEditUsers"]],
  [/^\/users\b/, ["canViewUsers"]],

  [/^\/stores\/add$/, ["canAddStores"]],
  [/^\/stores\/settings\//, ["canEditStores", "canManageStoreSettings"]],
  [/^\/stores\b/, ["canViewStores"]],

  [/^\/barcode\/add$/, ["canGenerateBarcodes", "canManageBarcodes"]],
  [/^\/barcode\b/, ["canViewBarcodes", "canManageBarcodes"]],

  [/^\/settings\/tax$/, ["canManageSettings", "canManageTaxSettings"]],
  [/^\/settings\b/, ["canManageSettings"]],
];

/** Permissions that open the page; empty when everybody signed in may open it */
export const pagePermissions = (path: string): PermissionKey[] =>
  PAGES.find(([pattern]) => pattern.test(path))?.[1] ?? [];

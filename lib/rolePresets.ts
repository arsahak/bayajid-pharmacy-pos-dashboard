import { PermissionKey, PermissionsRecord } from "./permissions";
import { getAllPermissionKeys } from "./permissionsList";

const CASHIER: PermissionKey[] = [
  "canViewDashboard",
  "canViewSales",
  "canCreateSales",
  "canViewProducts",
  "canViewCustomers",
  "canAddCustomers",
];

const MANAGER: PermissionKey[] = [
  ...CASHIER,
  "canEditSales",
  "canViewSalesReports",
  "canAddProducts",
  "canEditProducts",
  "canManageCategories",
  "canViewInventory",
  "canManageInventory",
  "canAdjustStock",
  "canEditCustomers",
  "canViewCustomerHistory",
  "canViewReports",
  "canViewAnalytics",
];

/**
 * Permissions that are switched on when a role is chosen on the user form.
 * `canGive`: the server only lets staff hand out permissions they have themselves.
 */
export const rolePermissions = (
  role: string,
  canGive: (key: PermissionKey) => boolean = () => true
): PermissionsRecord => {
  const all = getAllPermissionKeys();
  const on = role === "admin" ? all : role === "manager" ? MANAGER : role === "cashier" ? CASHIER : [];
  return Object.fromEntries(
    all.map((key) => [key, on.includes(key) && canGive(key)])
  ) as PermissionsRecord;
};

const RANK: Record<string, number> = { cashier: 1, manager: 2, admin: 3, super_admin: 4 };

/** The same rules as checkUserChange() on the server */
export const canGiveRole = (actor: { role: string } | null, role: string) =>
  !!actor && RANK[role] <= RANK[actor.role];

export const canChangeUser = (
  actor: { id: string; role: string } | null,
  target: { _id: string; role: string }
) =>
  !!actor &&
  (actor.role === "super_admin" || actor.id === target._id || RANK[target.role] < RANK[actor.role]);

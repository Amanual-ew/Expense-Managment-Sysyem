import type { Role } from "../../api/types";

interface NavItem {
  to: string;
  label: string;
  icon: string;
  roles: Role[];
}

// SVG path data for icons (stroke-based, 24x24).
const ICONS = {
  dashboard: "M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z",
  expenses: "M17 3l4 4-4 4M3 7h18M7 21l-4-4 4-4M21 17H3",
  approvals: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z",
  payments: "M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H5a3 3 0 00-3 3v8a3 3 0 003 3z",
  budgets: "M9 17v-6h6v6M3 21h18M5 21V7l7-4 7 4v14",
  projects: "M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0H5m14 0h2m-2 0h-4M9 7h1m-1 4h1m4-4h1m-1 4h1",
  assets: "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4",
  requests: "M8 7h12m-12 5h12m-12 5h12M3 7h.01M3 12h.01M3 17h.01",
  maintenance: "M11.42 15.17L17.25 21A2.652 2.652 0 0021 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 11-3.586-3.586l6.837-5.245m10.403-3.586L12.78 9.762",
  categories: "M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.987 1.987 0 013 12V7a4 4 0 014-4z",
  reports: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 6v5m-3-3v3m6-5v5",
  users: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z",
  departments: "M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0H5m14 0h2m-2 0h-4M9 7h1m-1 4h1m4-4h1m-1 4h1",
  audit: "M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z",
  account: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z",
  notifications: "M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9",
};

export const NAV: NavItem[] = [
  { to: "/", label: "Dashboard", icon: ICONS.dashboard, roles: ["SUPER_ADMIN", "MANAGEMENT", "FINANCE_OFFICER", "RESOURCE_MANAGER", "DEPARTMENT_MANAGER", "EMPLOYEE"] },
  { to: "/expenses", label: "Expenses", icon: ICONS.expenses, roles: ["SUPER_ADMIN", "MANAGEMENT", "FINANCE_OFFICER", "DEPARTMENT_MANAGER", "EMPLOYEE"] },
  { to: "/approvals", label: "Approvals", icon: ICONS.approvals, roles: ["MANAGEMENT", "FINANCE_OFFICER", "DEPARTMENT_MANAGER"] },
  { to: "/payments", label: "Payments", icon: ICONS.payments, roles: ["FINANCE_OFFICER", "MANAGEMENT"] },
  { to: "/budgets", label: "Budgets", icon: ICONS.budgets, roles: ["MANAGEMENT", "FINANCE_OFFICER", "DEPARTMENT_MANAGER"] },
  { to: "/projects", label: "Projects", icon: ICONS.projects, roles: ["SUPER_ADMIN", "MANAGEMENT", "FINANCE_OFFICER", "DEPARTMENT_MANAGER"] },
  { to: "/assets", label: "Assets", icon: ICONS.assets, roles: ["MANAGEMENT", "RESOURCE_MANAGER"] },
  { to: "/resource-requests", label: "Resource Requests", icon: ICONS.requests, roles: ["MANAGEMENT", "RESOURCE_MANAGER", "DEPARTMENT_MANAGER", "EMPLOYEE"] },
  { to: "/maintenance", label: "Maintenance", icon: ICONS.maintenance, roles: ["MANAGEMENT", "RESOURCE_MANAGER"] },
  { to: "/categories", label: "Categories", icon: ICONS.categories, roles: ["SUPER_ADMIN", "FINANCE_OFFICER", "RESOURCE_MANAGER"] },
  { to: "/reports", label: "Reports", icon: ICONS.reports, roles: ["FINANCE_OFFICER", "RESOURCE_MANAGER"] },
  { to: "/notifications", label: "Notifications", icon: ICONS.notifications, roles: ["SUPER_ADMIN", "MANAGEMENT", "FINANCE_OFFICER", "RESOURCE_MANAGER", "DEPARTMENT_MANAGER", "EMPLOYEE"] },
  { to: "/users", label: "Users", icon: ICONS.users, roles: ["SUPER_ADMIN"] },
  { to: "/departments", label: "Departments", icon: ICONS.departments, roles: ["SUPER_ADMIN"] },
  { to: "/audit", label: "Audit Log", icon: ICONS.audit, roles: ["SUPER_ADMIN"] },
  { to: "/account", label: "Account", icon: ICONS.account, roles: ["SUPER_ADMIN", "MANAGEMENT", "FINANCE_OFFICER", "RESOURCE_MANAGER", "DEPARTMENT_MANAGER", "EMPLOYEE"] },
];

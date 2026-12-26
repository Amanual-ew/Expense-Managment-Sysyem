import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router";
import { apiGet, apiPatch } from "../../api/client";
import { roleLabel } from "../../api/format";
import type { Notification } from "../../api/types";
import { useAuth } from "../../store/auth";
import { NAV } from "./nav";

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [showNotifs, setShowNotifs] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  async function loadNotifications() {
    try {
      const data = await apiGet<{ notifications: Notification[]; unread: number }>("/notifications");
      setUnread(data.unread);
      setNotifications(data.notifications);
    } catch {
      // silent
    }
  }

  useEffect(() => {
    loadNotifications();
    const id = setInterval(loadNotifications, 30000);
    return () => clearInterval(id);
  }, []);

  if (!user) return null;

  const links = NAV.filter((item) => item.roles.includes(user.role));

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  async function markAllRead() {
    await apiPatch("/notifications/read-all");
    await loadNotifications();
    setShowNotifs(false);
  }

  return (
    <div className="min-h-screen bg-navy-50">
      {/* Mobile overlay */}
      {sidebarOpen && <div className="fixed inset-0 z-30 bg-navy-950/40 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-60 transform bg-navy-900 text-navy-100 transition-transform duration-200 lg:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex h-16 items-center gap-2 border-b border-navy-800 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500 font-bold text-white">T</div>
          <div className="leading-tight">
            <p className="text-sm font-semibold text-white">TradeEthiopia</p>
            <p className="text-xs text-navy-400">ETRMS</p>
          </div>
        </div>
        <nav className="scrollbar-thin h-[calc(100vh-4rem)] overflow-y-auto px-3 py-4">
          {links.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                  isActive ? "bg-navy-800 font-medium text-white" : "text-navy-300 hover:bg-navy-800/50 hover:text-white"
                }`
              }
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d={item.icon} />
              </svg>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Main column */}
      <div className="lg:pl-60">
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-navy-100 bg-white px-4 shadow-sm lg:px-6">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="rounded-lg p-1.5 text-navy-600 hover:bg-navy-100 lg:hidden" aria-label="Open menu">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium text-navy-700">Welcome, {user.name}</span>
              {user.department?.name && <span className="truncate text-[11px] text-navy-400">{user.department.name}</span>}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setShowNotifs((v) => !v)}
                className="relative rounded-lg p-2 text-navy-600 hover:bg-navy-100"
                aria-label="Notifications"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
                {unread > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{unread}</span>
                )}
              </button>
              {showNotifs && (
                <div className="absolute right-0 z-30 mt-2 max-h-96 w-80 overflow-y-auto rounded-xl border border-navy-100 bg-white shadow-xl">
                  <div className="border-b border-navy-100 px-4 py-2.5">
                    <p className="text-sm font-semibold text-navy-900">Notifications</p>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-navy-400">No notifications.</p>
                  ) : (
                    <>
                      {notifications.slice(0, 12).map((n) => (
                        <div key={n.id} className={`border-b border-navy-50 px-4 py-2.5 text-sm ${n.isRead ? "" : "bg-teal-50/40"}`}>
                          <p className="text-navy-700">{n.message}</p>
                          <p className="mt-1 text-xs text-navy-400">{new Date(n.createdAt).toLocaleString()}</p>
                        </div>
                      ))}
                      {unread > 0 && (
                        <button onClick={markAllRead} className="w-full px-4 py-2.5 text-xs font-medium text-teal-700 hover:bg-teal-50">Mark all read</button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* User menu */}
            <div className="flex items-center gap-2 border-l border-navy-100 pl-2">
              <div className="text-right">
                <p className="text-xs font-medium text-navy-900">{user.name}</p>
                <p className="text-xs text-navy-400">{roleLabel(user.role)}</p>
              </div>
              <button onClick={handleLogout} className="rounded-lg p-1.5 text-navy-500 hover:bg-navy-100 hover:text-navy-700" aria-label="Log out">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
              </button>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="mx-auto max-w-7xl p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

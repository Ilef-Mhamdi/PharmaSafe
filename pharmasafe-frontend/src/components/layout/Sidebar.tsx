// src/components/layout/Sidebar.tsx
import {
  FlaskConical,
  LayoutDashboard,
  Network, // NEW
  Pill,
  ScanSearch,
  ScrollText,
  ShieldCheck,
  UserCog,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import type { UserRole } from "../../types";
import { Logo } from "./Logo";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** If set, only these roles see the item. */
  roles?: UserRole[];
}

const navItems: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["administrator", "pharmacist"] },
  { to: "/patients", label: "Patients", icon: Users, roles: ["administrator", "pharmacist"] },
  { to: "/medications", label: "Medications", icon: Pill },
  { to: "/pill-recognition", label: "Pill recognition", icon: ScanSearch, roles: ["administrator", "pharmacist"] },
  { to: "/graph", label: "Knowledge graph", icon: Network }, // NEW
  { to: "/research", label: "Research", icon: FlaskConical, roles: ["researcher", "administrator"] },
  { to: "/admin/users", label: "Users", icon: UserCog, roles: ["administrator"] },
  { to: "/admin/audit", label: "Audit log", icon: ScrollText, roles: ["administrator"] },
];
export function Sidebar({ isOpen, onClose }: SidebarProps) {
  const location = useLocation();
  const { session } = useAuth();

  useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const visibleItems = navItems.filter(
    (item) => !item.roles || (session !== null && item.roles.includes(session.role)),
  );

  return (
    <>
      {/* Mobile backdrop — deep green, not slate-black */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-30 bg-matcha-950/40 transition-opacity lg:hidden ${
          isOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        aria-label="Sidebar navigation"
        className={`fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-matcha-200 bg-matcha-50 font-sans text-matcha-950 transition-transform duration-200 lg:static lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4">
          <Logo />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="rounded-xl p-2 text-matcha-700 transition-colors hover:bg-matcha-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200 lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Primary" className="mt-2 flex-1 px-3">
          <ul className="flex flex-col gap-1">
            {visibleItems.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  className={({ isActive }) =>
                    `relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200 ${
                      isActive
                        ? "bg-matcha-200 font-bold text-matcha-950"
                        : "font-medium text-matcha-900/80 hover:bg-matcha-100"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-matcha-600"
                        />
                      ) : null}
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {label}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="p-4">
          <div className="rounded-2xl border border-matcha-200 bg-matcha-100/60 p-3.5">
            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-matcha-200 text-matcha-800">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <p className="text-xs leading-relaxed text-matcha-900/80">
              Decision-support tool. Final decisions rest with the healthcare
              professional.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
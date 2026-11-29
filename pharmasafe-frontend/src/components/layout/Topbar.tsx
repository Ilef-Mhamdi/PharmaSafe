// src/components/layout/Topbar.tsx
import { ChevronDown, LogOut, Menu } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import type { UserRole } from "../../types";

interface TopbarProps {
  onMenuClick: () => void;
}

/** All three roles stay inside the matcha family — differentiated by depth. */
const roleTone: Record<UserRole, string> = {
  pharmacist:    "bg-matcha-200 text-matcha-900",
  researcher:    "bg-matcha-100 text-matcha-800",
  administrator: "bg-matcha-300 text-matcha-950",
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return `${parts[0]!.charAt(0)}${parts[parts.length - 1]!.charAt(0)}`.toUpperCase();
}

export function Topbar({ onMenuClick }: TopbarProps) {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const handleLogout = () => {
    setMenuOpen(false);
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <header className="flex h-16 items-center justify-between border-b border-matcha-200 bg-matcha-50 px-6 font-sans text-matcha-950">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Open navigation"
        className="rounded-xl p-2 text-matcha-800 transition-colors hover:bg-matcha-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200 lg:hidden"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>

      <div className="ml-auto" ref={containerRef}>
        {session ? (
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-matcha-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-matcha-600 text-sm font-bold text-matcha-50">
                {getInitials(session.name)}
              </span>
              <span className="hidden items-center gap-2 sm:flex">
                <span className="text-sm font-semibold text-matcha-950">
                  {session.name}
                </span>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold capitalize ${roleTone[session.role]}`}
                >
                  {session.role}
                </span>
              </span>
              <ChevronDown
                className="h-4 w-4 text-matcha-600"
                aria-hidden="true"
              />
            </button>

            {menuOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-full z-20 mt-2 w-56 overflow-hidden rounded-2xl border border-matcha-200 bg-matcha-50 shadow-leaf"
              >
                <div className="border-b border-matcha-200 px-4 py-3">
                  <p className="truncate text-sm font-semibold text-matcha-950">
                    {session.name}
                  </p>
                  <p className="truncate text-xs text-matcha-800/70">
                    {session.email}
                  </p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-medium text-matcha-900 transition-colors hover:bg-matcha-100 focus:outline-none focus-visible:bg-matcha-100"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Log out
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  );
}
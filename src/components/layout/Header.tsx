import { Menu, Bell, LogOut } from "lucide-react";
import * as React from "react";
import { useAuth } from "@/auth/AuthContext";
import { useNavigate } from "react-router-dom";

interface HeaderProps {
  title: string;
  onMenuToggle: () => void;
  breadcrumbs?: React.ReactNode;
}

export function Header({ title, onMenuToggle, breadcrumbs }: HeaderProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <header className="app-header sticky top-0 z-30 border-b border-gray-200 backdrop-blur-md">
      <div className="flex items-center justify-between px-6 py-3">
        <div className="flex items-center gap-4">
          <button
            onClick={onMenuToggle}
            className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors md:hidden"
            aria-label="Toggle navigation"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="hidden md:flex flex-col">
            <h1 className="text-lg font-semibold text-gray-900 leading-tight">{title}</h1>
            {breadcrumbs && (
              <div className="flex items-center gap-1 mt-1 text-xs text-gray-500">
                {breadcrumbs}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button className="hidden md:flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 transition-colors">
            <Bell className="w-4 h-4" />
            <span className="font-medium">Notifications</span>
          </button>
          <span className="header-user hidden sm:block">{user?.email}</span>
          <button className="header-logout rounded-lg p-2 transition-colors" onClick={async () => { await logout(); navigate("/login", { replace: true }); }} aria-label="Sign out" title="Sign out">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}

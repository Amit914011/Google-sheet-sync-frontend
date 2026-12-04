import { NavLink } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import {
  LayoutDashboard,
  Plus,
  History,
  FileCode,
  Settings,
  ChevronLeft,
  Link,
  Users,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/integrations", label: "Integrations", icon: Link },
  { href: "/leads", label: "Leads", icon: Users },
  { href: "/integrations/create", label: "Create Integration", icon: Plus },
  { href: "/sync-history", label: "Sync History", icon: History },
  { href: "/script-templates", label: "Script Templates", icon: FileCode },
  { href: "/settings", label: "Settings", icon: Settings },
];

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  return (
    <>
      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-gray-900/50 backdrop-blur-sm md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar panel */}
      <aside
        className={
          "app-sidebar fixed inset-y-0 left-0 z-50 w-64 border-r transform transition-transform duration-300 flex flex-col md:translate-x-0 " +
          (isOpen ? "translate-x-0" : "-translate-x-full")
        }
        aria-label="Main navigation"
      >
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <span className="text-xl font-bold text-indigo-600 tracking-tight">SheetsAuto</span>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 transition-colors md:hidden"
            aria-label="Close navigation"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1" aria-label="Main">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.href}
                to={item.href}
                onClick={onClose}
                className={({ isActive }) =>
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors " +
                  (isActive
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900")
                }
                end={item.href === "/"}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-gray-100">
          <p className="text-xs text-gray-500 mb-3">Local development</p>
          <Badge className="w-full py-2" variant="warning">
            Prototype — Not production-ready
          </Badge>
        </div>
      </aside>
    </>
  );
}

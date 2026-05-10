import {
  BellRing,
  BriefcaseBusiness,
  CheckSquare2,
  LayoutDashboard,
  Scale,
  Settings,
  Sparkles
} from "lucide-react";
import { NavLink } from "react-router-dom";

import { APP_NAME, APP_NAVIGATION } from "@/lib/constants";
import { cn } from "@/lib/utils";

const icons = {
  "/dashboard": LayoutDashboard,
  "/expedientes": BriefcaseBusiness,
  "/operativa": Sparkles,
  "/tareas": CheckSquare2,
  "/alertas": BellRing,
  "/configuracion": Settings
} as const;

export function AppSidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen w-[220px] shrink-0 border-r border-[var(--sidebar-border)] bg-[var(--sidebar)] px-4 py-5 text-white lg:flex lg:flex-col">
      <div className="flex items-center gap-2.5">
        <Scale className="h-4 w-4 text-[#dbe7ef]" />
        <h1 className="text-xl font-semibold">{APP_NAME}</h1>
      </div>

      <nav className="mt-6 space-y-1.5">
        {APP_NAVIGATION.map((item) => {
          const Icon = icons[item.to];

          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "group flex items-center gap-2.5 rounded-[22px] px-3 py-2.5 transition-all duration-300",
                  isActive
                    ? "bg-white/10 text-white shadow-[0_18px_36px_rgba(0,0,0,0.16)]"
                    : "text-[var(--sidebar-muted)] hover:bg-white/6 hover:text-white"
                )
              }
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-[12px] bg-white/8 transition group-hover:bg-white/10">
                <Icon className="h-4 w-4" />
              </div>
              <p className="text-sm font-semibold">{item.label}</p>
            </NavLink>
          );
        })}
      </nav>
    </aside>
  );
}

import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { RuntimeStatus } from "./RuntimeStatus";

const NAV: { to: string; label: string; group: string }[] = [
  { to: "/", label: "Today", group: "Practice" },
  { to: "/goals", label: "Goals and plan", group: "Practice" },
  { to: "/learn", label: "Learn", group: "Practice" },
  { to: "/cards", label: "Cards", group: "Practice" },
  { to: "/exam", label: "Exam and interview", group: "Practice" },
  { to: "/labs", label: "Labs", group: "Apply" },
  { to: "/projects", label: "Projects", group: "Apply" },
  { to: "/usecases", label: "Use cases", group: "Apply" },
  { to: "/portfolio", label: "Portfolio", group: "Apply" },
  { to: "/viz", label: "Visualization studio", group: "Tools" },
  { to: "/playground", label: "Playground", group: "Tools" },
  { to: "/databases", label: "Databases", group: "Tools" },
  { to: "/rosetta", label: "Rosetta", group: "Tools" },
  { to: "/ecosystem", label: "Ecosystem", group: "Tools" },
  { to: "/progress", label: "Progress", group: "You" },
  { to: "/settings", label: "Settings", group: "You" },
];

const COLLAPSED_KEY = "dojo-nav-collapsed";
const isWide = () => window.matchMedia("(min-width: 1024px)").matches;

export function Layout() {
  const [open, setOpen] = useState(false);
  // On wide screens the sidebar is part of the page; collapsing hides it and remembers the choice.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === "1");
  useEffect(() => localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0"), [collapsed]);
  const hideNav = () => (isWide() ? setCollapsed(true) : setOpen(false));
  const showNav = () => (isWide() ? setCollapsed(false) : setOpen(true));
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const groups = [...new Set(NAV.map((n) => n.group))];
  return (
    <div className="flex min-h-full">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 btn">
        Skip to content
      </a>
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col overflow-y-auto border-r border-[var(--border)] bg-[var(--panel)] px-3 py-5 transition-transform duration-200 ${collapsed ? "lg:hidden" : "lg:sticky lg:top-0 lg:h-screen lg:translate-x-0"} ${open ? "translate-x-0" : "-translate-x-full"}`}
        aria-label="Main navigation"
      >
        <div className="mb-7 flex items-center justify-between gap-2">
          <NavLink to="/" className="display flex items-center gap-2.5 px-2 text-[1.2rem] font-bold">
            <img src="/favicon.svg" alt="" className="h-7 w-7" /> DataDojo
          </NavLink>
          <button
            className="rounded-[var(--r-ctl)] px-2 py-1 text-lg leading-none text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]"
            onClick={hideNav}
            aria-label="Hide navigation"
            title="Hide navigation"
            data-testid="nav-hide"
          >
            «
          </button>
        </div>
        <nav className="flex-1 space-y-5">
          {groups.map((g) => (
            <div key={g}>
              <div className="mb-1 px-2 text-xs font-medium text-[var(--muted)]">{g}</div>
              <ul>
                {NAV.filter((n) => n.group === g).map((n) => (
                  <li key={n.to}>
                    <NavLink
                      to={n.to}
                      end={n.to === "/"}
                      className={({ isActive }) =>
                        `relative block rounded-[var(--r-ctl)] px-2 py-1.5 text-sm transition-colors duration-150 ${isActive ? "bg-[var(--panel-2)] font-semibold before:absolute before:inset-y-1.5 before:-left-3 before:w-[3px] before:rounded-r before:bg-[var(--accent)]" : "text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]"}`
                      }
                    >
                      {n.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="mt-6 flex flex-col gap-1.5 border-t border-[var(--border)] pt-4">
          <RuntimeStatus language="python" />
          <RuntimeStatus language="r" />
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <div className="min-w-0 flex-1">
        <div className={`flex items-center gap-2 border-b border-[var(--border)] bg-[var(--panel)] px-4 py-2 ${collapsed ? "" : "lg:hidden"}`}>
          <button className="btn" onClick={showNav} aria-label="Show navigation" aria-expanded={open} data-testid="nav-show">
            Menu
          </button>
          <span className="display font-bold">DataDojo</span>
        </div>
        <main id="main" key={loc.pathname} className="page-enter mx-auto max-w-7xl px-4 pt-6 pb-16 md:px-10 md:pt-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

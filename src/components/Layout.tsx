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

export function Layout() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const groups = [...new Set(NAV.map((n) => n.group))];
  return (
    <div className="flex min-h-full">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 btn">
        Skip to content
      </a>
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col overflow-y-auto border-r border-[var(--border)] bg-[var(--panel)] px-3 py-5 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
        aria-label="Main navigation"
      >
        <NavLink to="/" className="display mb-7 flex items-center gap-2.5 px-2 text-[1.2rem] font-bold">
          <img src="/favicon.svg" alt="" className="h-7 w-7" /> DataDojo
        </NavLink>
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
        <div className="flex items-center gap-2 border-b border-[var(--border)] bg-[var(--panel)] px-4 py-2 lg:hidden">
          <button className="btn" onClick={() => setOpen(true)} aria-label="Open navigation" aria-expanded={open}>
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

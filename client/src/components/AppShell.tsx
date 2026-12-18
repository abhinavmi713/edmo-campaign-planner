import clsx from "clsx";
import { GraduationCap, History, LayoutGrid, Menu, Plus, Sparkles, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import type { User } from "@shared/domain";
import { RoleSwitcher } from "./RoleSwitcher";
import { ChatPanel } from "./chat/ChatPanel";

const NAV = [
  { href: "/", label: "Plans", icon: LayoutGrid },
  { href: "/audit", label: "Audit log", icon: History },
];

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span className="flex size-8 items-center justify-center rounded-lg bg-sand-500 text-brand-950">
        <GraduationCap className="size-4.5" />
      </span>
      <span className="leading-tight">
        <span className="block font-serif text-[15px] font-medium text-white">Connected U</span>
        <span className="block text-[11px] text-brand-300">Campaign planner</span>
      </span>
    </Link>
  );
}

export function AppShell({ user, children }: { user: User; children: React.ReactNode }) {
  const { pathname } = useLocation();
  const [chatOpen, setChatOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    setChatOpen(localStorage.getItem("chatOpen") === "1");
  }, []);

  useEffect(() => setNavOpen(false), [pathname]);

  function toggleChat() {
    setChatOpen((open) => {
      localStorage.setItem("chatOpen", open ? "0" : "1");
      return !open;
    });
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-brand-900 px-3 py-5 text-brand-100">
      <div className="px-2">
        <Brand />
      </div>
      <Link
        to="/plans/new"
        className="mx-1 mt-7 flex items-center justify-center gap-1.5 rounded-lg bg-sand-500 px-3 py-2 text-sm font-medium text-brand-950 transition hover:bg-sand-100"
      >
        <Plus className="size-4" /> New plan
      </Link>
      <nav className="mt-6 space-y-0.5" aria-label="Main">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/"
              ? pathname === "/" || (pathname.startsWith("/plans") && pathname !== "/plans/new")
              : pathname.startsWith(href);
          return (
            <Link
              key={href}
              to={href}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition",
                active
                  ? "bg-brand-800 font-medium text-white"
                  : "text-brand-200 hover:bg-brand-800/60 hover:text-white",
              )}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          );
        })}
        <button
          onClick={toggleChat}
          aria-pressed={chatOpen}
          className={clsx(
            "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition",
            chatOpen ? "bg-brand-800 font-medium text-white" : "text-brand-200 hover:bg-brand-800/60 hover:text-white",
          )}
        >
          <Sparkles className="size-4" />
          Assistant
          <span className="ml-auto rounded bg-brand-800 px-1.5 py-0.5 text-[10px] text-brand-300">
            {chatOpen ? "On" : "Off"}
          </span>
        </button>
      </nav>
      <div className="mt-auto">
        <RoleSwitcher user={user} tone="dark" />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 lg:block">{sidebar}</aside>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 bg-brand-900 px-4 lg:hidden">
        <button
          onClick={() => setNavOpen(true)}
          className="rounded-md p-1.5 text-brand-100 hover:bg-brand-800"
          aria-label="Open menu"
        >
          <Menu className="size-5" />
        </button>
        <Brand />
        <button
          onClick={toggleChat}
          aria-label="Assistant"
          aria-pressed={chatOpen}
          className={clsx(
            "ml-auto rounded-md p-1.5 transition",
            chatOpen ? "bg-sand-500 text-brand-950" : "text-brand-100 hover:bg-brand-800",
          )}
        >
          <Sparkles className="size-5" />
        </button>
      </header>

      {navOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-brand-950/50" onClick={() => setNavOpen(false)} />
          <div className="relative h-full w-64 animate-slide-up">
            {sidebar}
            <button
              onClick={() => setNavOpen(false)}
              className="absolute top-4 right-3 rounded-md p-1.5 text-brand-200 hover:bg-brand-800"
              aria-label="Close menu"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

      <div className={clsx("transition-[padding] duration-200 lg:pl-60", chatOpen && "2xl:pr-[400px]")}>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 lg:py-10">{children}</main>
      </div>
      <ChatPanel key={user.id} userId={user.id} open={chatOpen} onClose={toggleChat} />
    </div>
  );
}

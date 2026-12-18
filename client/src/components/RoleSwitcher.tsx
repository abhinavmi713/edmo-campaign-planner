import clsx from "clsx";
import { Check, ChevronsUpDown, Loader2, LogOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { api, fetcher } from "@/lib/api";
import { ROLE_LABELS, type User } from "@shared/domain";
import { useToast } from "./toast";

export function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export async function switchTo(userId: string) {
  await api("/api/auth/login", { method: "POST", body: { userId } });
  window.location.assign("/");
}

export function RoleSwitcher({ user, tone = "light" }: { user: User; tone?: "light" | "dark" }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const { data } = useSWR<{ users: User[] }>(open ? "/api/users" : null, fetcher);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function choose(next: User) {
    if (next.id === user.id) return setOpen(false);
    setPending(next.id);
    try {
      await switchTo(next.id);
    } catch (error) {
      toast("error", (error as Error).message);
      setPending(null);
    }
  }

  async function signOut() {
    setPending("signout");
    await api("/api/auth/logout", { method: "POST" });
    window.location.assign("/login");
  }

  const dark = tone === "dark";
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Switch role"
        className={clsx(
          "flex w-full items-center gap-2.5 rounded-xl p-2.5 text-left transition",
          dark ? "bg-brand-950/40 hover:bg-brand-950/60" : "border border-slate-200 bg-white hover:border-slate-300",
        )}
      >
        <span
          className={clsx(
            "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-medium",
            dark ? "bg-brand-700 text-white" : "bg-brand-900 text-white",
          )}
        >
          {initials(user.name)}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className={clsx("block truncate text-sm font-medium", dark ? "text-white" : "text-slate-900")}>
            {user.name}
          </span>
          <span className={clsx("block truncate text-xs", dark ? "text-brand-300" : "text-slate-500")}>
            {ROLE_LABELS[user.role]}
          </span>
        </span>
        <ChevronsUpDown className={clsx("size-4 shrink-0", dark ? "text-brand-300" : "text-slate-400")} />
      </button>

      {open && (
        <div
          role="menu"
          className={clsx(
            "absolute z-50 w-64 animate-fade-in rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-brand-950/15",
            dark ? "bottom-full left-0 mb-2" : "top-full left-1/2 mt-2 -translate-x-1/2",
          )}
        >
          <p className="px-2.5 pt-1.5 pb-2 text-xs text-slate-500">Switch role</p>
          {!data && <Loader2 className="mx-auto my-3 size-4 animate-spin text-slate-400" />}
          {data?.users.map((u) => (
            <button
              key={u.id}
              role="menuitem"
              onClick={() => choose(u)}
              disabled={pending !== null}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-slate-100 disabled:opacity-60"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[11px] font-medium text-slate-700">
                {initials(u.name)}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-sm text-slate-900">{u.name}</span>
                <span className="block truncate text-xs text-slate-500">
                  {ROLE_LABELS[u.role]} · {u.email}
                </span>
              </span>
              {pending === u.id ? (
                <Loader2 className="size-4 animate-spin text-slate-400" />
              ) : (
                u.id === user.id && <Check className="size-4 text-brand-700" />
              )}
            </button>
          ))}
          <div className="my-1 border-t border-slate-100" />
          <button
            role="menuitem"
            onClick={signOut}
            disabled={pending !== null}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-700 transition hover:bg-slate-100"
          >
            <LogOut className="size-4 text-slate-400" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

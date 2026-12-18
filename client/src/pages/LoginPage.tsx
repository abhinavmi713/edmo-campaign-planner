import { CheckCircle2, GraduationCap, Loader2 } from "lucide-react";
import { Navigate } from "react-router-dom";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { useSession } from "@/lib/session";
import type { User } from "@shared/domain";
import { LoginPicker } from "./LoginPicker";

const POINTS = [
  "Recommended channel mix with live registration estimates",
  "Ad copy, landing page and form drafted from your brief",
  "Safety checks and approval gates before anything launches",
];

export function LoginPage() {
  const { session } = useSession();
  const { data, error } = useSWR<{ users: User[] }>("/api/users", fetcher);
  if (session) return <Navigate to="/" replace />;
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-brand-900 p-12 text-brand-100 lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-sand-500 text-brand-950">
            <GraduationCap className="size-5" />
          </span>
          <span className="font-serif text-lg text-white">Connected University</span>
        </div>
        <div className="max-w-md">
          <h1 className="font-serif text-4xl leading-tight font-medium text-white">
            From event brief to launched campaign, with nothing slipping through.
          </h1>
          <ul className="mt-8 space-y-3">
            {POINTS.map((p) => (
              <li key={p} className="flex gap-3 text-sm text-brand-200">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-sand-500" /> {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-brand-300">Office of Admissions · Marketing</p>
        <div className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full border border-brand-700/60" />
        <div className="pointer-events-none absolute -right-8 -bottom-8 size-64 rounded-full border border-brand-700/60" />
      </section>
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex size-9 items-center justify-center rounded-lg bg-brand-900 text-sand-500">
              <GraduationCap className="size-5" />
            </span>
            <span className="font-serif text-lg text-slate-900">Connected University</span>
          </div>
          <h2 className="font-serif text-3xl font-medium text-slate-900">Sign in</h2>
          <p className="mt-2 mb-8 text-sm text-slate-600">
            Choose a demo account. Each role sees what it&apos;s allowed to.
          </p>
          {data ? (
            <LoginPicker users={data.users} />
          ) : error ? (
            <p className="text-sm text-rose-700">Couldn&apos;t load accounts. Is the API running?</p>
          ) : (
            <Loader2 className="size-5 animate-spin text-slate-400" />
          )}
          <p className="mt-8 text-xs text-slate-500">All accounts and data are fictional.</p>
        </div>
      </section>
    </main>
  );
}

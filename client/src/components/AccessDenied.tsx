import { ShieldX } from "lucide-react";
import { ROLE_LABELS, type User } from "@shared/domain";
import { RoleSwitcher } from "./RoleSwitcher";

export function AccessDenied({ user }: { user: User }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-sand-50 text-sand-700">
          <ShieldX className="size-6" />
        </div>
        <p className="text-xs font-medium tracking-wide text-rose-700 uppercase">403 Forbidden</p>
        <h1 className="mt-1 font-serif text-xl font-medium text-slate-900">
          The campaign planner is for the marketing team
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          You&apos;re signed in as {user.name} ({ROLE_LABELS[user.role]}). Admissions advisors can&apos;t view or change
          campaign plans, in the app or through the API. This attempt was recorded in the audit log.
        </p>
        <div className="mx-auto mt-6 max-w-64">
          <RoleSwitcher user={user} />
        </div>
      </div>
    </main>
  );
}

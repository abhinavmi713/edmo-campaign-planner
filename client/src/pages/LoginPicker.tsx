import { ChevronRight, Loader2 } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/toast";
import { Badge } from "@/components/ui";
import { initials, switchTo } from "@/components/RoleSwitcher";
import { ROLE_LABELS, type User } from "@shared/domain";

export function LoginPicker({ users }: { users: User[] }) {
  const toast = useToast();
  const [pending, setPending] = useState<string | null>(null);

  async function signIn(userId: string) {
    setPending(userId);
    try {
      await switchTo(userId);
    } catch (error) {
      toast("error", (error as Error).message);
      setPending(null);
    }
  }

  return (
    <div className="space-y-3">
      {users.map((user) => (
        <button
          key={user.id}
          onClick={() => signIn(user.id)}
          disabled={pending !== null}
          className="group flex w-full items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-brand-400 hover:bg-brand-50/40 focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:outline-none disabled:opacity-60"
        >
          <div className="flex size-11 items-center justify-center rounded-full bg-brand-900 text-sm font-medium text-white">
            {initials(user.name)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium text-slate-900">{user.name}</span>
              <Badge tone={user.role === "marketing" ? "green" : "amber"}>{ROLE_LABELS[user.role]}</Badge>
            </div>
            <div className="truncate text-sm text-slate-500">{user.email}</div>
          </div>
          {pending === user.id ? (
            <Loader2 className="size-5 animate-spin text-slate-400" />
          ) : (
            <ChevronRight className="size-5 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-700" />
          )}
        </button>
      ))}
    </div>
  );
}

import clsx from "clsx";
import { Check, Loader2, Send, Sparkles, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import type { ActionState, ChatMessage, ChatReply } from "@shared/chat";
import { refreshPlanData } from "../plans/usePlan";
import { useToast } from "../toast";
import { Button } from "../ui";

const SUGGESTIONS = [
  "Plan a webinar for the Online MBA on Jan 14 with $4,000",
  "Status",
  "Approve the plan",
  "Approve all drafts",
  "Launch",
];

function planIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/plans\/([^/]+)$/);
  return match && match[1] !== "new" ? match[1] : null;
}

const MAX_STORED = 200;

function storageKey(userId: string) {
  return `chat:${userId}`;
}

function loadMessages(userId: string): ChatMessage[] {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    return raw ? (JSON.parse(raw) as ChatMessage[]) : [];
  } catch {
    return [];
  }
}

function message(role: ChatMessage["role"], reply: Omit<ChatReply, "failed">): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role,
    content: reply.content,
    planId: reply.planId,
    action: reply.action,
    actionState: reply.action ? "pending" : null,
    createdAt: new Date().toISOString(),
  };
}

export function ChatPanel({ userId, open, onClose }: { userId: string; open: boolean; onClose: () => void }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadMessages(userId));
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const currentPlanId = planIdFromPath(pathname);

  useEffect(() => {
    localStorage.setItem(storageKey(userId), JSON.stringify(messages.slice(-MAX_STORED)));
  }, [userId, messages]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, open]);

  async function send(input: string) {
    if (!input.trim() || sending) return;
    setSending(true);
    setText("");
    setMessages((m) => [...m, message("user", { content: input, planId: currentPlanId, action: null })]);
    try {
      const { reply } = await api<{ reply: ChatReply }>("/api/chat", {
        method: "POST",
        body: { text: input, planId: currentPlanId },
      });
      setMessages((m) => [...m, message("assistant", reply)]);
      refreshPlanData(reply.planId);
      if (reply.planId && reply.planId !== currentPlanId) navigate(`/plans/${reply.planId}`);
    } catch (error) {
      toast("error", (error as Error).message);
      setMessages((m) => m.slice(0, -1));
      setText(input);
    } finally {
      setSending(false);
    }
  }

  function settle(id: string, actionState: ActionState) {
    setMessages((m) => m.map((x) => (x.id === id ? { ...x, actionState } : x)));
  }

  async function resolve(target: ChatMessage, decision: "confirm" | "cancel") {
    if (!target.action) return;
    if (decision === "cancel") {
      settle(target.id, "cancelled");
      setMessages((m) => [
        ...m,
        message("assistant", { content: "Cancelled. Nothing was changed.", planId: target.planId, action: null }),
      ]);
      return;
    }
    setResolving(target.id);
    try {
      const { label, ...action } = target.action;
      const { reply } = await api<{ reply: ChatReply }>("/api/chat/confirm", { method: "POST", body: { action } });
      settle(target.id, reply.failed ? "failed" : "confirmed");
      setMessages((m) => [...m, message("assistant", reply)]);
      refreshPlanData(reply.planId);
    } catch (error) {
      toast("error", (error as Error).message);
    } finally {
      setResolving(null);
    }
  }

  function clear() {
    setMessages([]);
  }

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 top-14 z-40 animate-fade-in bg-brand-950/30 lg:top-0 2xl:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label="Planning assistant"
        aria-hidden={!open}
        className={clsx(
          "fixed top-14 right-0 bottom-0 z-40 flex w-full flex-col border-l border-slate-200 bg-slate-50 shadow-2xl shadow-brand-950/20 transition-transform duration-200 sm:w-[400px] lg:top-0 2xl:shadow-none",
          open ? "translate-x-0" : "pointer-events-none invisible translate-x-full",
        )}
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200 bg-white px-4 py-3.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-brand-900 text-sand-500">
            <Sparkles className="size-4" />
          </span>
          <div className="flex-1">
            <p className="font-serif text-[15px] font-medium text-slate-900">Planning assistant</p>
            <p className="text-xs text-slate-500">Runs the planner from plain language</p>
          </div>
          {messages.length > 0 && (
            <button
              onClick={clear}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Clear conversation"
              title="Clear conversation"
            >
              <Trash2 className="size-4" />
            </button>
          )}
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100"
            aria-label="Close assistant"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
              <p className="font-serif text-base font-medium text-slate-900">Describe an event to get started</p>
              <p className="mt-1">
                I&apos;ll create the brief and recommendations. Approvals and launches always wait for your
                confirmation.
              </p>
            </div>
          )}
          {messages.map((m) => (
            <div key={m.id} className={clsx("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div
                className={clsx(
                  "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-line",
                  m.role === "user"
                    ? "rounded-br-md bg-brand-900 text-white"
                    : "rounded-bl-md border border-slate-200 bg-white text-slate-800",
                )}
              >
                {m.content}
                {m.action && (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    {m.actionState === "pending" ? (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => resolve(m, "confirm")}
                          loading={resolving === m.id}
                          disabled={resolving !== null}
                        >
                          <Check className="size-3.5" /> {m.action.label}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => resolve(m, "cancel")}
                          disabled={resolving !== null}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">
                        {m.actionState === "confirmed" && `${m.action.label}: confirmed`}
                        {m.actionState === "cancelled" && "Cancelled"}
                        {m.actionState === "failed" && "Confirmed, but it didn't go through"}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Loader2 className="size-3.5 animate-spin" /> Working…
            </div>
          )}
          <div ref={bottom} />
        </div>

        <div className="border-t border-slate-200 bg-white p-3">
          <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                disabled={sending}
                className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-800"
              >
                {s.length > 28 ? `${s.slice(0, 28)}…` : s}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
            className="flex gap-2"
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Plan a webinar for…"
              aria-label="Message the assistant"
              maxLength={1000}
              className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm focus:border-brand-600 focus:ring-3 focus:ring-brand-600/15 focus:outline-none"
            />
            <Button type="submit" disabled={!text.trim()} loading={sending} aria-label="Send">
              {!sending && <Send className="size-4" />}
            </Button>
          </form>
        </div>
      </aside>
    </>
  );
}

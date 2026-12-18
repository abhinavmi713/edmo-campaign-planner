import clsx from "clsx";
import { CheckCircle2, Rocket, Undo2 } from "lucide-react";
import { useState } from "react";
import { CHANNELS, assetLabel, planTotals, type PlanDetail } from "@shared/domain";
import { money } from "@shared/format";
import { Button, Card, Modal, ProgressBar } from "../ui";
import { ChannelIcon } from "./ChannelIcon";
import type { Act } from "./usePlan";

export function LaunchPanel({ detail, act }: { detail: PlanDetail; act: Act }) {
  const [modal, setModal] = useState<"launch" | "reopen" | null>(null);
  const [busy, setBusy] = useState(false);
  const approved = detail.assets.filter((a) => a.status === "approved").length;
  const ready = approved === detail.assets.length && detail.assets.length > 0;
  const selected = detail.options.filter((o) => o.selected);
  const totals = planTotals(detail.options);

  async function confirm() {
    setBusy(true);
    const result =
      modal === "launch"
        ? await act("/launch", { body: { confirm: true }, success: "Campaigns launched." })
        : await act("/reopen", { success: "Plan reopened. Drafts were discarded." });
    setBusy(false);
    if (result) setModal(null);
  }

  return (
    <Card className={clsx("p-5", ready && "border-brand-300 bg-brand-50/40")}>
      <div className="flex flex-wrap items-center gap-5">
        <div className="min-w-56 flex-1 space-y-1.5">
          <div className="flex justify-between text-sm">
            <span className="flex items-center gap-1.5 text-slate-600">
              {ready && <CheckCircle2 className="size-4 text-brand-700" />}
              {ready ? "Everything is approved and ready to launch" : "Assets approved"}
            </span>
            <span className="tabular font-medium text-slate-900">
              {approved} / {detail.assets.length}
            </span>
          </div>
          <ProgressBar value={approved} max={detail.assets.length} />
          <p className="text-xs text-slate-500">
            {selected.length} campaigns · {money(totals.budget)} · ~{totals.registrations} registrations
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => setModal("reopen")}>
            <Undo2 className="size-3.5" /> Reopen plan
          </Button>
          <Button
            onClick={() => setModal("launch")}
            disabled={!ready}
            title={ready ? undefined : "Approve every asset first"}
          >
            <Rocket className="size-4" /> Launch campaigns
          </Button>
        </div>
      </div>
      {!ready && (
        <p className="mt-3 text-xs text-slate-500">
          Approve {detail.assets.length - approved} more to unlock launch:{" "}
          {detail.assets
            .filter((a) => a.status !== "approved")
            .map(assetLabel)
            .join(", ")}
          .
        </p>
      )}

      <Modal
        open={modal === "launch"}
        title="Launch these campaigns?"
        onClose={() => setModal(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button onClick={confirm} loading={busy}>
              <Rocket className="size-4" /> Confirm launch
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          This goes live with the approved copy, landing page and registration form. Launching is simulated in this
          prototype, but the plan will be locked afterwards.
        </p>
        <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
          {selected.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <span className="flex items-center gap-2.5">
                <ChannelIcon channel={o.channel} size="sm" />
                {CHANNELS[o.channel].label}
              </span>
              <span className="tabular text-slate-600">
                {money(o.budget)} · ~{o.estimatedRegistrations}
              </span>
            </li>
          ))}
          <li className="flex justify-between px-4 py-2.5">
            <span>Landing page and registration form</span>
            <span className="text-slate-600">Publish</span>
          </li>
          <li className="tabular flex justify-between rounded-b-xl bg-slate-50 px-4 py-2.5 font-medium">
            <span>Total spend</span>
            <span>{money(totals.budget)}</span>
          </li>
        </ul>
      </Modal>

      <Modal
        open={modal === "reopen"}
        title="Reopen the plan?"
        onClose={() => setModal(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirm} loading={busy}>
              Reopen and discard drafts
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Reopening unlocks the brief and budgets. All {detail.assets.length} drafts, including {approved} approved,
          will be discarded and regenerated on the next approval.
        </p>
      </Modal>
    </Card>
  );
}

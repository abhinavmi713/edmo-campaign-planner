import clsx from "clsx";
import { AlertTriangle, CheckCircle2, Pencil, RefreshCw, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { checkAsset } from "@shared/checks";
import {
  AD_COPY_SPECS,
  LANDING_PAGE_SPEC,
  assetLabel,
  isFormContent,
  type Asset,
  type AssetContent,
  type CheckIssue,
  type PlanDetail,
} from "@shared/domain";
import { timestamp } from "@shared/format";
import { useToast } from "../toast";
import { Badge, Button, Card } from "../ui";
import { CopyEditor, FormEditor } from "./AssetEditors";
import { AssetPreview } from "./AssetPreview";
import { ChannelIcon } from "./ChannelIcon";
import type { Act } from "./usePlan";

function IssueList({ issues }: { issues: CheckIssue[] }) {
  if (issues.length === 0) {
    return (
      <p className="flex items-center gap-1.5 rounded-lg bg-brand-50 px-3 py-2 text-xs font-medium text-brand-800">
        <ShieldCheck className="size-4" /> All checks pass: length limits, no outcome promises
        {" and required consent fields."}
      </p>
    );
  }
  return (
    <ul className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
      {issues.map((issue, i) => (
        <li key={i} className="flex gap-1.5">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          <span>{issue.message}</span>
        </li>
      ))}
    </ul>
  );
}

function AssetCard({ asset, detail, act }: { asset: Asset; detail: PlanDetail; act: Act }) {
  const [draft, setDraft] = useState<AssetContent | null>(null);
  const [busy, setBusy] = useState<"save" | "regenerate" | "approve" | null>(null);
  const locked = detail.plan.status !== "drafting";
  const editing = draft !== null;
  const issues = editing ? checkAsset({ ...asset, content: draft }) : (detail.issues[asset.id] ?? []);
  const label = assetLabel(asset);

  async function run(kind: "save" | "regenerate" | "approve") {
    setBusy(kind);
    if (kind === "save") {
      const result = await act(`/assets/${asset.id}`, {
        method: "PATCH",
        body: { content: draft },
        success: `${label} saved.`,
      });
      if (result) setDraft(null);
    } else if (kind === "regenerate") {
      await act(`/assets/${asset.id}/regenerate`, { success: `${label} regenerated.` });
    } else {
      await act(`/assets/${asset.id}/approve`, { success: `${label} approved.` });
    }
    setBusy(null);
  }

  return (
    <Card
      className={clsx("scroll-mt-24 overflow-hidden transition", asset.status === "approved" && "border-brand-300")}
    >
      <div id={`asset-${asset.id}`} className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-4">
        <ChannelIcon channel={asset.channel} kind={asset.kind} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium text-slate-900">{label}</h3>
            {asset.status === "approved" ? (
              <Badge tone="green">
                <CheckCircle2 className="size-3" /> Approved
              </Badge>
            ) : issues.length > 0 ? (
              <Badge tone="red">
                {issues.length} issue{issues.length > 1 ? "s" : ""}
              </Badge>
            ) : (
              <Badge tone="amber">Needs review</Badge>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Version {asset.version} · {asset.generator === "llm" ? "LLM" : "Template"} · updated{" "}
            {timestamp(asset.updatedAt)}
          </p>
        </div>
        {!locked && !editing && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDraft(structuredClone(asset.content))}
              disabled={!!busy}
            >
              <Pencil className="size-3.5" /> Edit
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => run("regenerate")}
              loading={busy === "regenerate"}
              disabled={!!busy}
            >
              {busy !== "regenerate" && <RefreshCw className="size-3.5" />} Regenerate
            </Button>
            {asset.status !== "approved" && (
              <Button
                variant="success"
                size="sm"
                onClick={() => run("approve")}
                loading={busy === "approve"}
                disabled={!!busy || issues.length > 0}
                title={issues.length ? "Fix the issues before approving" : undefined}
              >
                {busy !== "approve" && <CheckCircle2 className="size-3.5" />} Approve
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="space-y-4 bg-slate-50/50 px-5 py-5">
        {editing ? (
          <>
            {isFormContent(draft) ? (
              <FormEditor value={draft} onChange={setDraft} />
            ) : (
              <CopyEditor
                specs={asset.kind === "landing_page" ? LANDING_PAGE_SPEC : AD_COPY_SPECS[asset.channel!]}
                value={draft}
                onChange={setDraft}
              />
            )}
            {asset.status === "approved" && (
              <p className="text-xs text-sand-700">Saving changes moves this asset back to draft for re-approval.</p>
            )}
            <IssueList issues={issues} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setDraft(null)} disabled={busy === "save"}>
                Cancel
              </Button>
              <Button size="sm" onClick={() => run("save")} loading={busy === "save"}>
                Save changes
              </Button>
            </div>
          </>
        ) : (
          <>
            <AssetPreview asset={asset} plan={detail.plan} pageUrl={detail.pageUrl} />
            {!locked && <IssueList issues={issues} />}
          </>
        )}
      </div>
    </Card>
  );
}

export function Drafts({ detail, act }: { detail: PlanDetail; act: Act }) {
  const toast = useToast();
  const [bulk, setBulk] = useState(false);
  const drafting = detail.plan.status === "drafting";
  const passing = detail.assets.filter((a) => a.status !== "approved" && (detail.issues[a.id] ?? []).length === 0);

  async function approvePassing() {
    setBulk(true);
    let approved = 0;
    for (const asset of passing) {
      if (await act(`/assets/${asset.id}/approve`)) approved += 1;
    }
    setBulk(false);
    if (approved) toast("success", `${approved} asset${approved > 1 ? "s" : ""} approved.`);
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl font-medium text-slate-900">
            {drafting ? "Review drafts" : "Launched assets"}
          </h2>
          {drafting && (
            <p className="text-sm text-slate-500">
              Edit or regenerate as needed. Approval stays blocked until an asset passes its checks.
            </p>
          )}
        </div>
        {drafting && passing.length > 1 && (
          <Button variant="secondary" size="sm" onClick={approvePassing} loading={bulk}>
            {!bulk && <CheckCircle2 className="size-3.5" />} Approve {passing.length} passing
          </Button>
        )}
      </div>
      {drafting && (
        <nav aria-label="Assets" className="flex flex-wrap gap-1.5">
          {detail.assets.map((asset) => {
            const failing = (detail.issues[asset.id] ?? []).length > 0;
            return (
              <a
                key={asset.id}
                href={`#asset-${asset.id}`}
                className={clsx(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition hover:border-slate-400",
                  asset.status === "approved"
                    ? "border-brand-200 bg-brand-50 text-brand-800"
                    : failing
                      ? "border-rose-200 bg-rose-50 text-rose-800"
                      : "border-slate-200 bg-white text-slate-700",
                )}
              >
                {asset.status === "approved" ? (
                  <CheckCircle2 className="size-3" />
                ) : failing ? (
                  <AlertTriangle className="size-3" />
                ) : (
                  <span className="size-1.5 rounded-full bg-sand-500" />
                )}
                {assetLabel(asset)}
              </a>
            );
          })}
        </nav>
      )}
      {detail.assets.map((asset) => (
        <AssetCard key={asset.id} asset={asset} detail={detail} act={act} />
      ))}
    </section>
  );
}

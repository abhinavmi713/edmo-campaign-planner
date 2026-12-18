import { Globe, ThumbsUp } from "lucide-react";
import { isFormContent, type Asset, type CopyContent, type FormContent, type Plan } from "@shared/domain";
import { eventWhen } from "@shared/format";

const first = (content: CopyContent, key: string) => content[key]?.[0] ?? "";
const displayUrl = (url: string) => url.replace(/^https?:\/\//, "");

function Sponsor({ label }: { label: string }) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <span className="flex size-8 items-center justify-center rounded-full bg-brand-900 text-xs font-medium text-sand-500">
        CU
      </span>
      <div className="leading-tight">
        <p className="text-sm font-semibold text-slate-900">Connected University</p>
        <p className="text-xs text-slate-500">{label}</p>
      </div>
    </div>
  );
}

function GooglePreview({ content, pageUrl }: { content: CopyContent; pageUrl: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 font-[arial,sans-serif]">
      <p className="text-xs text-slate-800">
        <span className="font-semibold">Sponsored</span> · {displayUrl(pageUrl)}
      </p>
      <p className="mt-1 text-lg leading-snug text-[#1a0dab]">
        {(content.headlines ?? []).filter(Boolean).join(" | ")}
      </p>
      <p className="mt-1 text-sm text-slate-600">{(content.descriptions ?? []).join(" ")}</p>
    </div>
  );
}

function SocialPreview({
  text,
  headline,
  cta,
  network,
}: {
  text: string;
  headline: string;
  cta: string;
  network: string;
}) {
  return (
    <div className="max-w-md rounded-xl border border-slate-200 bg-white p-4">
      <Sponsor label={`Sponsored · ${network}`} />
      <p className="text-sm whitespace-pre-line text-slate-800">{text}</p>
      <div className="mt-3 overflow-hidden rounded-lg border border-slate-200">
        <div className="flex h-36 items-center justify-center bg-brand-800 px-4 text-center font-serif text-lg font-medium text-white">
          Connected University
        </div>
        <div className="flex items-center justify-between gap-3 bg-slate-50 px-3 py-2">
          <p className="text-sm font-semibold text-slate-900">{headline}</p>
          {cta && (
            <span className="shrink-0 rounded-md bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-800">
              {cta}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function DisplayPreview({ content }: { content: CopyContent }) {
  return (
    <div className="flex max-w-md items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex w-28 shrink-0 items-center justify-center bg-brand-900 text-xs font-medium text-sand-500">
        CU
      </div>
      <div className="p-3">
        <p className="text-sm font-semibold text-slate-900">{first(content, "headline")}</p>
        <p className="text-sm text-slate-700">{first(content, "longHeadline")}</p>
        <p className="mt-1 text-xs text-slate-500">{first(content, "description")}</p>
      </div>
    </div>
  );
}

function EmailPreview({ content }: { content: CopyContent }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-4 py-3">
        <p className="text-xs text-slate-500">From: Connected University Admissions</p>
        <p className="mt-1 text-sm font-semibold text-slate-900">{first(content, "subject")}</p>
        <p className="text-xs text-slate-500">{first(content, "preheader")}</p>
      </div>
      <p className="px-4 py-3 text-sm whitespace-pre-line text-slate-700">{first(content, "body")}</p>
    </div>
  );
}

function LandingPreview({ content, plan, pageUrl }: { content: CopyContent; plan: Plan; pageUrl: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-500">
        <Globe className="size-3.5" /> {displayUrl(pageUrl)}
      </div>
      <div className="bg-brand-900 px-6 py-8 text-white">
        <p className="text-xs tracking-wide text-brand-200 uppercase">{eventWhen(plan.eventDate, plan.eventTime)}</p>
        <h3 className="mt-2 font-serif text-2xl font-medium">{first(content, "headline")}</h3>
        <p className="mt-2 max-w-xl text-sm text-brand-100">{first(content, "subheadline")}</p>
        <span className="mt-4 inline-block rounded-lg bg-sand-500 px-4 py-2 text-sm font-medium text-brand-950">
          {first(content, "cta")}
        </span>
      </div>
      <div className="grid gap-6 px-6 py-5 md:grid-cols-[1fr_220px]">
        <p className="text-sm whitespace-pre-line text-slate-700">{first(content, "body")}</p>
        <ul className="space-y-2">
          {(content.highlights ?? []).map((h, i) => (
            <li key={i} className="flex gap-2 text-sm text-slate-700">
              <ThumbsUp className="mt-0.5 size-3.5 shrink-0 text-brand-600" /> {h}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function FormPreview({ form }: { form: FormContent }) {
  return (
    <div className="max-w-md rounded-xl border border-slate-200 bg-white p-5">
      <h3 className="font-semibold text-slate-900">{form.title}</h3>
      <div className="mt-4 space-y-3">
        {form.fields.map((field) =>
          field.type === "email_consent" || field.type === "checkbox" ? (
            <label key={field.id} className="flex items-start gap-2 text-xs text-slate-600">
              <input type="checkbox" disabled className="mt-0.5" /> {field.label}
              {field.required && <span className="text-rose-500">*</span>}
            </label>
          ) : (
            <div key={field.id}>
              <p className="mb-1 text-xs font-medium text-slate-600">
                {field.label} {field.required && <span className="text-rose-500">*</span>}
              </p>
              <div className="flex h-8 items-center rounded-md border border-slate-200 bg-slate-50 px-2 text-xs text-slate-400">
                {field.type === "select" ? (field.options ?? []).join(" · ") : ""}
              </div>
            </div>
          ),
        )}
      </div>
      <span className="mt-4 inline-block rounded-lg bg-brand-900 px-4 py-2 text-sm font-medium text-white">
        {form.submitLabel}
      </span>
    </div>
  );
}

export function AssetPreview({ asset, plan, pageUrl }: { asset: Asset; plan: Plan; pageUrl: string }) {
  if (isFormContent(asset.content)) return <FormPreview form={asset.content} />;
  const content = asset.content;
  if (asset.kind === "landing_page") return <LandingPreview content={content} plan={plan} pageUrl={pageUrl} />;
  switch (asset.channel) {
    case "google_search":
      return <GooglePreview content={content} pageUrl={pageUrl} />;
    case "meta":
      return (
        <SocialPreview
          network="Facebook & Instagram"
          text={first(content, "primaryText")}
          headline={first(content, "headline")}
          cta={first(content, "cta")}
        />
      );
    case "linkedin":
      return (
        <SocialPreview
          network="LinkedIn"
          text={first(content, "introText")}
          headline={first(content, "headline")}
          cta={first(content, "cta")}
        />
      );
    case "retargeting":
      return <DisplayPreview content={content} />;
    case "email":
      return <EmailPreview content={content} />;
    default:
      return (
        <div className="max-w-md rounded-xl border border-slate-200 bg-white p-4">
          <Sponsor label="Organic post" />
          <p className="text-sm whitespace-pre-line text-slate-800">{first(content, "post")}</p>
        </div>
      );
  }
}

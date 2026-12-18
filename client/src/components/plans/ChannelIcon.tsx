import clsx from "clsx";
import { FileText, Globe, Mail, Megaphone, RotateCcw, Search, Share2, Users } from "lucide-react";
import type { AssetKind, Channel } from "@shared/domain";

const STYLES: Record<Channel, { icon: typeof Search; className: string }> = {
  google_search: { icon: Search, className: "bg-sky-100 text-sky-800" },
  meta: { icon: Users, className: "bg-indigo-100 text-indigo-800" },
  linkedin: { icon: Megaphone, className: "bg-cyan-100 text-cyan-900" },
  retargeting: { icon: RotateCcw, className: "bg-violet-100 text-violet-800" },
  email: { icon: Mail, className: "bg-sand-100 text-sand-700" },
  organic_social: { icon: Share2, className: "bg-rose-100 text-rose-800" },
};

export function ChannelIcon({
  channel,
  kind,
  size = "md",
}: {
  channel: Channel | null;
  kind?: AssetKind;
  size?: "sm" | "md";
}) {
  const style = channel
    ? STYLES[channel]
    : kind === "landing_page"
      ? { icon: Globe, className: "bg-brand-100 text-brand-800" }
      : { icon: FileText, className: "bg-slate-200 text-slate-700" };
  const Icon = style.icon;
  return (
    <span
      className={clsx(
        "flex shrink-0 items-center justify-center",
        size === "sm" ? "size-7 rounded-full" : "size-10 rounded-xl",
        style.className,
      )}
    >
      <Icon className={size === "sm" ? "size-3.5" : "size-5"} />
    </span>
  );
}

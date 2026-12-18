export type ChatAction =
  | { type: "approve_plan"; planId: string }
  | { type: "approve_assets"; planId: string; assetIds: string[] }
  | { type: "launch"; planId: string }
  | { type: "reopen"; planId: string };

export type ActionState = "pending" | "confirmed" | "cancelled" | "failed";

export interface ChatReply {
  content: string;
  planId: string | null;
  action: (ChatAction & { label: string }) | null;
  failed?: boolean;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  planId: string | null;
  action: (ChatAction & { label: string }) | null;
  actionState: ActionState | null;
  createdAt: string;
}

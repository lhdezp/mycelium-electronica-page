export type AgentProposalStatus =
  | "PENDING"
  | "PROCESSING"
  | "APPLIED"
  | "REJECTED"
  | "SUPERSEDED";

export type AgentProposalView = {
  id: string;
  action: string;
  summary: string;
  payload: Record<string, unknown>;
  status: AgentProposalStatus;
  result: {
    message?: string;
    error?: string;
    failures?: Array<{ index: number; message: string }>;
  } | null;
  createdAt: string;
};

export type AgentChatMessage = {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  createdAt: string;
  proposal: AgentProposalView | null;
  error?: boolean;
};

export type AgentThreadSummary = {
  id: string;
  title: string;
  updatedAt: string;
};

export type AgentProviderOption = {
  configId: string;
  label: string;
  provider: string;
  modelIds: string[];
  defaultModelId?: string;
};

export type AgentTurnResponse = {
  thread: AgentThreadSummary;
  message: AgentChatMessage;
};

export type ImageAssetView = {
  id: string;
  url: string | null;
  publicId: string | null;
  prompt: string | null;
};

export type ImageAttachmentView = {
  url: string;
  name?: string;
};

export type ImageChatMessage = {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  createdAt: string;
  asset: ImageAssetView | null;
  attachment: ImageAttachmentView | null;
  error?: boolean;
};

export type ImageThreadSummary = {
  id: string;
  title: string;
  updatedAt: string;
};

export type ImageTurnResponse = {
  thread: ImageThreadSummary;
  userMessage: ImageChatMessage;
  message: ImageChatMessage;
  refined: boolean;
};

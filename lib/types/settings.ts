export type WorkspaceAiProvider = {
  id: string;
  workspace_id: string;
  base_url: string | null;
  api_key_encrypted: string | null;
  api_key_last4: string | null;
  default_model: string;
  created_at: string;
  updated_at: string;
};

export type WorkspaceZernioKey = {
  id: string;
  workspace_id: string;
  label: string | null;
  api_key_encrypted: string;
  key_last4: string | null;
  status: string;
  last_error: string | null;
  last_tested_at: string | null;
  created_at: string;
  updated_at: string;
};

import sys, pathlib
p = pathlib.Path(r"D:\My_Data\Coding\Projects\Websites\Automations\Zernflow\lib\flow-engine\engine.ts")
s = p.read_text(encoding='utf-8')
old = '''import { executeAiResponse } from "./nodes/ai-response";
import { adaptMessage } from "./platform-adapter";
import { createZernioClient } from "@/lib/zernio-client";
import { requestPublicUrl } from "./request-public-url";'''
new = '''import { executeAiResponse } from "./nodes/ai-response";
import { adaptMessage } from "./platform-adapter";
import { createZernioClient } from "@/lib/zernio-client";
import { requestPublicUrl } from "./request-public-url";
import { getZernioClientForChannel } from "@/lib/zernio-keys";'''
assert old in s
s=s.replace(old,new)

old='''  // Get workspace for API key
  const { data: workspace } = await supabase
    .from("workspaces")
    .select("late_api_key_encrypted")
    .eq("id", context.workspaceId)
    .single();

  if (!workspace?.late_api_key_encrypted) return;

  const zernio = createZernioClient(workspace.late_api_key_encrypted);'''
new='''  // Resolve Zernio client for this channel (supports multiple keys)
  const zctx = await getZernioClientForChannel(context.workspaceId, context.channelId);
  let zernio = zctx?.zernio || null;
  if (!zernio) {
    // legacy fallback
    const { data: workspace } = await supabase
      .from("workspaces")
      .select("late_api_key_encrypted")
      .eq("id", context.workspaceId)
      .single();
    if (!workspace?.late_api_key_encrypted) return;
    zernio = createZernioClient(workspace.late_api_key_encrypted);
  }'''
assert old in s, 'not found send'
s=s.replace(old,new)

old='''  const { data: workspace } = await supabase
    .from("workspaces")
    .select("late_api_key_encrypted")
    .eq("id", context.workspaceId)
    .single();

  if (!workspace?.late_api_key_encrypted) return;

  const zernio = createZernioClient(workspace.late_api_key_encrypted);'''
# first occurrence after commentReply
idx = s.find("async function executeCommentReply")
assert idx!=-1
idx2 = s.find(old, idx)
assert idx2!=-1
s=s[:idx2]+'''  const zctx = await getZernioClientForChannel(context.workspaceId, context.channelId);
  let zernio = zctx?.zernio || null;
  if (!zernio) {
    const { data: workspace } = await supabase
      .from("workspaces")
      .select("late_api_key_encrypted")
      .eq("id", context.workspaceId)
      .single();
    if (!workspace?.late_api_key_encrypted) return;
    zernio = createZernioClient(workspace.late_api_key_encrypted);
  }'''+s[idx2+len(old):]

# private reply
idx = s.find("async function executePrivateReply")
idx2 = s.find(old, idx)
assert idx2!=-1
s=s[:idx2]+'''  const zctx = await getZernioClientForChannel(context.workspaceId, context.channelId);
  let zernio = zctx?.zernio || null;
  if (!zernio) {
    const { data: workspace } = await supabase
      .from("workspaces")
      .select("late_api_key_encrypted")
      .eq("id", context.workspaceId)
      .single();
    if (!workspace?.late_api_key_encrypted) return;
    zernio = createZernioClient(workspace.late_api_key_encrypted);
  }'''+s[idx2+len(old):]

p.write_text(s, encoding='utf-8')
print('ok')

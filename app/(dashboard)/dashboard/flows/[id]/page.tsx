import { notFound } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { FlowCanvas } from "@/components/flow-builder/flow-canvas";

export const dynamic = "force-dynamic";

export default async function FlowPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { workspace, supabase } = await getWorkspace();
  const { data: flow, error } = await supabase
    .from("flows")
    .select("*")
    .eq("id", id)
    .eq("workspace_id", workspace.id)
    .maybeSingle();
  if (error) throw new Error(`Unable to load flow: ${error.message}`);
  if (!flow) notFound();
  return <FlowCanvas flow={flow} />;
}

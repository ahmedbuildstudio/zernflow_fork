import { notFound } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { SequenceEditor } from "@/components/sequences/sequence-editor";

export const dynamic = "force-dynamic";

export default async function SequencePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { workspace, supabase } = await getWorkspace();
  const { data: sequence, error } = await supabase
    .from("sequences")
    .select("*")
    .eq("id", id)
    .eq("workspace_id", workspace.id)
    .maybeSingle();
  if (error) throw new Error(`Unable to load sequence: ${error.message}`);
  if (!sequence) notFound();
  return <SequenceEditor sequence={{ ...sequence, steps: (sequence.steps || []) as any }} />;
}

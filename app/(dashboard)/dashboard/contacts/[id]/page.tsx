import { notFound } from "next/navigation";
import Link from "next/link";
import { getWorkspace } from "@/lib/workspace";
import { ContactTagsEditor } from "@/components/contact-tags-editor";

export const dynamic = "force-dynamic";

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { workspace, supabase } = await getWorkspace();
  const { data: contact, error } = await supabase.from("contacts").select("*").eq("id", id).eq("workspace_id", workspace.id).maybeSingle();
  if (error) throw new Error(`Unable to load contact: ${error.message}`);
  if (!contact) notFound();
  return (
    <div className="p-8">
      <Link href="/dashboard/contacts" className="text-sm text-muted-foreground hover:text-foreground">← Back to Contacts</Link>
      <h1 className="mt-6 text-2xl font-bold">{contact.display_name || contact.email || "Contact"}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{contact.email || "No email recorded"}</p>
      <div className="mt-6 rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">Conversation history will appear here when this contact has a connected channel.</div>
      <ContactTagsEditor contactId={contact.id} workspaceId={workspace.id} />
    </div>
  );
}

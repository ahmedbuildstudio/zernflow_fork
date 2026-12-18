/**
 * Channel rows returned to the UI always include the label of the Zernio key
 * that owns them. Supabase returns the joined relation under its table name;
 * normalize it to a flat `zernio_key_label` field so every consumer agrees.
 */
export function normalizeChannelLabel<T extends Record<string, any>>(channel: T): T & { zernio_key_label: string | null } {
  const relation = channel?.workspace_zernio_keys as { label?: string | null } | { label?: string | null }[] | null | undefined;
  const label = Array.isArray(relation) ? relation[0]?.label ?? null : relation?.label ?? null;

  const { workspace_zernio_keys: _unused, ...rest } = channel as any;
  return { ...rest, zernio_key_label: label } as T & { zernio_key_label: string | null };
}

export function normalizeChannelLabels<T extends Record<string, any>>(channels: T[] | null | undefined): Array<T & { zernio_key_label: string | null }> {
  return (channels || []).map(normalizeChannelLabel);
}

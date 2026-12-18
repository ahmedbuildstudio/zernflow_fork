/**
 * Platforms whose Zernio accounts expose the DM inbox that drives flows,
 * sequences, broadcasts and the inbox. This list is deliberately unchanged:
 * publishing-only networks are kept separate below.
 */
export const DM_PLATFORMS = [
  "instagram",
  "facebook",
  "whatsapp",
  "twitter",
  "telegram",
  "bluesky",
  "reddit",
] as const;

/** Historical name kept for DM-capable callers. */
export const PLATFORMS = DM_PLATFORMS;

export type DmPlatform = (typeof DM_PLATFORMS)[number];

/**
 * Zernio accounts ZernFlow can connect for publishing only. They are stored on
 * Channels, but they have no DM inbox and must never be offered to any DM
 * automation surface.
 */
export const PUBLISHING_ONLY_PLATFORMS = ["linkedin", "tiktok"] as const;
export type PublishingOnlyPlatform = (typeof PUBLISHING_ONLY_PLATFORMS)[number];

/** Every platform a Zernio account may be synced as. */
export const CONNECTABLE_PLATFORMS = [
  ...DM_PLATFORMS,
  ...PUBLISHING_ONLY_PLATFORMS,
] as const;

export type Platform = (typeof CONNECTABLE_PLATFORMS)[number];

export const PLATFORM_LABELS: Record<Platform, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  whatsapp: "WhatsApp",
  twitter: "X / Twitter",
  telegram: "Telegram",
  bluesky: "Bluesky",
  reddit: "Reddit",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
};

export function isDmPlatform(value: unknown): value is DmPlatform {
  return typeof value === "string" && (DM_PLATFORMS as readonly string[]).includes(value);
}

/** True only for platforms with a DM inbox; use this on every DM surface. */
export function supportsDmAutomation(value: unknown): value is DmPlatform {
  return isDmPlatform(value);
}

export function isPublishingOnlyPlatform(value: unknown): value is PublishingOnlyPlatform {
  return (
    typeof value === "string" &&
    (PUBLISHING_ONLY_PLATFORMS as readonly string[]).includes(value)
  );
}

export function isSupportedPlatform(value: unknown): value is Platform {
  return (
    typeof value === "string" &&
    (CONNECTABLE_PLATFORMS as readonly string[]).includes(value)
  );
}

export function platformLabel(platform: string): string {
  return isSupportedPlatform(platform)
    ? PLATFORM_LABELS[platform]
    : platform.charAt(0).toUpperCase() + platform.slice(1);
}

/** Filter a mixed channel list down to the only ones safe for DM automation. */
export function dmChannels<T extends { platform: string }>(channels: T[] | null | undefined): T[] {
  return (channels ?? []).filter((channel) => supportsDmAutomation(channel.platform));
}

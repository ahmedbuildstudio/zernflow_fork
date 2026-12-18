import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  CONNECTABLE_PLATFORMS,
  DM_PLATFORMS,
  PLATFORM_LABELS,
  PUBLISHING_ONLY_PLATFORMS,
  isPublishingOnlyPlatform,
  isSupportedPlatform,
  platformLabel,
  supportsDmAutomation,
} from "./platforms";

/**
 * Issue #16 pinned the picker/route/constraint to PLATFORMS. Publishing-only
 * networks now widen the connectable set, but DM automation must still use the
 * unchanged DM-capable list.
 */
describe("platform allowlists", () => {
  it("labels every connectable platform", () => {
    for (const platform of CONNECTABLE_PLATFORMS) {
      expect(PLATFORM_LABELS[platform]).toBeTruthy();
    }
  });

  it("keeps the DM platform list unchanged", () => {
    expect(DM_PLATFORMS).toEqual([
      "instagram",
      "facebook",
      "whatsapp",
      "twitter",
      "telegram",
      "bluesky",
      "reddit",
    ]);
  });

  it("accepts DM and publishing-only platforms for sync/connect", () => {
    expect(isSupportedPlatform("whatsapp")).toBe(true);
    expect(isSupportedPlatform("instagram")).toBe(true);
    expect(isSupportedPlatform("linkedin")).toBe(true);
    expect(isSupportedPlatform("tiktok")).toBe(true);
    expect(isSupportedPlatform("youtube")).toBe(false);
    expect(isSupportedPlatform(undefined)).toBe(false);
  });

  it("never marks publishing-only platforms as DM-capable", () => {
    for (const platform of DM_PLATFORMS) {
      expect(supportsDmAutomation(platform)).toBe(true);
      expect(isPublishingOnlyPlatform(platform)).toBe(false);
    }
    for (const platform of PUBLISHING_ONLY_PLATFORMS) {
      expect(supportsDmAutomation(platform)).toBe(false);
      expect(isPublishingOnlyPlatform(platform)).toBe(true);
    }
    expect(supportsDmAutomation("youtube")).toBe(false);
  });

  it("uses proper brand labels and capitalises unknown platforms", () => {
    expect(platformLabel("whatsapp")).toBe("WhatsApp");
    expect(platformLabel("linkedin")).toBe("LinkedIn");
    expect(platformLabel("tiktok")).toBe("TikTok");
    expect(platformLabel("youtube")).toBe("Youtube");
  });

  it("matches the channels platform check constraint", () => {
    expect(latestChannelsPlatformConstraint()).toEqual([...CONNECTABLE_PLATFORMS].sort());
  });

  it("keeps ALL_MIGRATIONS.sql a faithful in-order copy of every migration", () => {
    const dir = migrationsDir();
    const bundle = readFileSync(join(dir, "ALL_MIGRATIONS.sql"), "utf8");
    let cursor = 0;
    for (const file of migrationFiles()) {
      const body = readFileSync(join(dir, file), "utf8").trim();
      const at = bundle.indexOf(body, cursor);
      expect(at, `${file} missing from ALL_MIGRATIONS.sql or out of order`).toBeGreaterThan(-1);
      cursor = at + body.length;
    }
  });
});

function migrationsDir(): string {
  return join(__dirname, "..", "supabase", "migrations");
}

function migrationFiles(): string[] {
  return readdirSync(migrationsDir())
    .filter((f) => /^\d+_.*\.sql$/.test(f))
    .sort();
}

/** The platform list from the newest migration that redefines the constraint. */
function latestChannelsPlatformConstraint(): string[] {
  const dir = migrationsDir();

  for (const file of [...migrationFiles()].reverse()) {
    const sql = readFileSync(join(dir, file), "utf8");
    const match = sql.match(
      /channels[\s\S]*?platform[\s\S]*?check\s*\(\s*platform\s+in\s*\(([^)]*)\)/i
    );
    if (match) {
      return match[1]
        .split(",")
        .map((v) => v.trim().replace(/^'|'$/g, ""))
        .sort();
    }
  }
  throw new Error("no migration defines the channels platform constraint");
}

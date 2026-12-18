-- LinkedIn and TikTok are publishing-only Zernio accounts that ZernFlow now
-- stores on Channels. They have no DM inbox and must never be routed through
-- DM automation, but the table's platform check has to allow the rows.
ALTER TABLE channels DROP CONSTRAINT IF EXISTS channels_platform_check;

ALTER TABLE channels ADD CONSTRAINT channels_platform_check
  CHECK (platform IN (
    'facebook', 'instagram', 'twitter', 'telegram', 'bluesky', 'reddit',
    'whatsapp', 'linkedin', 'tiktok'
  ));

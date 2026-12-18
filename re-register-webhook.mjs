// Webhook re-registration for serveo.net tunnel
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const webhookUrl = "https://f9a45da620c4142a-58-65-220-116.serveousercontent.com/api/webhooks/late";

console.log(`Webhook URL: ${webhookUrl}`);

const supabase = createClient(supabaseUrl, supabaseKey);

async function ensureWebhookRegistered() {
  const { data: workspaces, error: wsError } = await supabase
    .from('workspaces')
    .select('id');

  if (wsError) throw wsError;
  if (!workspaces || workspaces.length === 0) throw new Error('No workspaces found');

  console.log(`Found ${workspaces.length} workspaces`);

  const zernioProviderId = 'zernio';

  for (const ws of workspaces) {
    const { data: providers, error: provError } = await supabase
      .from('workspace_ai_providers')
      .select('id, workspace_id')
      .eq('workspace_id', ws.id)
      .eq('provider', zernioProviderId);

    if (provError) throw provError;

    if (providers && providers.length > 0) {
      const providerId = providers[0].id;
      console.log(`Updating webhook for workspace ${ws.id} (provider: ${providerId})`);

      const { error: updateError } = await supabase
        .from('workspace_ai_providers')
        .update({ webhook_url: webhookUrl })
        .eq('id', providerId);

      if (updateError) {
        console.error(`Error updating webhook for workspace ${ws.id}:`, updateError.message);
      } else {
        console.log(`✓ Updated webhook URL for workspace ${ws.id}`);
      }
    }
  }

  console.log('Webhook URL updated for all Zernio workspaces');
}

async function getWebhookKeys() {
  const { data: keys, error } = await supabase
    .from('workspace_zernio_keys')
    .select('id, workspace_id, last4')
    .order('id', { ascending: true });

  if (error) throw error;
  
  console.log(`Found ${keys ? keys.length : 0} Zernio keys:`);
  keys?.forEach(k => console.log(`  Key ${k.id}: last4=${k.last4}, workspace_id=${k.workspace_id}`));
  
  return keys;
}

async function main() {
  try {
    await getWebhookKeys();
    await ensureWebhookRegistered();
    console.log('Done.');
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

main();

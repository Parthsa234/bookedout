<?php
/* Copy this file to api/config.php on the server and fill it in.
   api/config.php is git-ignored and blocked from web access by api/.htaccess.
   NEVER commit real webhook URLs or keys. */
return [
    // Where leads and booking events are forwarded (POST, JSON).
    // e.g. GoHighLevel inbound webhook, Zapier/Make catch hook, HubSpot/Close via Zapier.
    'crm_webhook_url' => '',

    // Optional shared secret sent as the X-Sparq-Signature header (HMAC-SHA256 of the body)
    // so the CRM automation can verify requests really came from this site.
    'crm_webhook_secret' => '',

    // Optional: also store every submission in Supabase (table schema in DEPLOY.md).
    // Use a service-role key here ONLY because this file never reaches the browser.
    'supabase_url'   => '',   // https://xxxx.supabase.co
    'supabase_key'   => '',
    'supabase_table' => 'leads',

    // Optional local backup (JSON lines) — put it OUTSIDE public_html, e.g. /home/uXXXX/sparq-leads.jsonl
    // Strongly recommended until the CRM webhook is confirmed working.
    'backup_file' => '',

    // Hosts allowed to post to this endpoint (your production + staging domains).
    // Empty = only the same host the request was made to.
    'allowed_origins' => [],

    // Duplicate window: identical email + answers inside this many seconds are not re-sent.
    'dedupe_seconds' => 1800,
];

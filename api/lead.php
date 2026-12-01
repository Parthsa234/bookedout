<?php
/**
 * Sparq Labs — lead + booking intake endpoint (PHP 7.4+ / 8.x, runs on Hostinger shared hosting)
 *
 * POST /api/lead.php  (JSON)
 *   type: "lead"     -> qualification form completed (before the calendar)
 *   type: "booking"  -> Cal.com reported a successful booking in the browser
 *
 * Forwards to the CRM webhook (and optionally Supabase / a JSONL backup) configured in
 * api/config.php. Secrets never reach the browser. Responses are deliberately generic.
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(int $code, array $body): void {
    http_response_code($code);
    echo json_encode($body, JSON_UNESCAPED_SLASHES);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, ['ok' => false, 'error' => 'method_not_allowed']);
}

$cfgFile = __DIR__ . '/config.php';
$cfg = is_file($cfgFile) ? (require $cfgFile) : [];
if (!is_array($cfg)) $cfg = [];
$cfg += [
    'crm_webhook_url' => '', 'crm_webhook_secret' => '',
    'supabase_url' => '', 'supabase_key' => '', 'supabase_table' => 'leads',
    'backup_file' => '', 'allowed_origins' => [], 'dedupe_seconds' => 1800,
];

/* ---------- origin check (blocks cross-site form spam) ---------- */
$host = strtolower(preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''));
$origin = $_SERVER['HTTP_ORIGIN'] ?? ($_SERVER['HTTP_REFERER'] ?? '');
if ($origin !== '') {
    $oHost = strtolower((string)parse_url($origin, PHP_URL_HOST));
    $allowed = array_map('strtolower', array_merge([$host], (array)$cfg['allowed_origins']));
    if ($oHost === '' || !in_array($oHost, $allowed, true)) {
        respond(403, ['ok' => false, 'error' => 'forbidden']);
    }
}

/* ---------- simple per-IP rate limit ---------- */
$stateDir = rtrim(sys_get_temp_dir(), '/') . '/sparq-leads';
if (!is_dir($stateDir)) @mkdir($stateDir, 0700, true);
$ip = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? ($_SERVER['REMOTE_ADDR'] ?? '0');
$rlFile = $stateDir . '/rl-' . hash('sha256', $ip) . '.json';
$now = time();
$hits = array_values(array_filter((array)json_decode((string)@file_get_contents($rlFile), true), fn($t) => is_int($t) && $t > $now - 600));
if (count($hits) >= 30) respond(429, ['ok' => false, 'error' => 'rate_limited']);
$hits[] = $now;
@file_put_contents($rlFile, json_encode($hits), LOCK_EX);

/* ---------- parse ---------- */
$raw = file_get_contents('php://input', false, null, 0, 32768);
$in = json_decode((string)$raw, true);
if (!is_array($in)) respond(400, ['ok' => false, 'error' => 'bad_request']);

$str = function ($v, int $max = 200): string {
    $v = is_scalar($v) ? (string)$v : '';
    $v = trim(preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $v) ?? '');
    return mb_substr($v, 0, $max);
};

// Honeypot: bots fill the hidden "website" field. Pretend success, store nothing.
if ($str($in['website'] ?? '') !== '') {
    respond(200, ['ok' => true, 'lead_id' => $str($in['lead_id'] ?? '', 64)]);
}

$type = $str($in['type'] ?? '', 16);
if (!in_array($type, ['lead', 'booking'], true)) respond(422, ['ok' => false, 'error' => 'invalid', 'fields' => ['type']]);

$leadId = $str($in['lead_id'] ?? '', 64);
$email = strtolower($str($in['email'] ?? '', 160));
$name = $str($in['name'] ?? '', 100);
$phone = $str($in['phone'] ?? '', 30);
$btype = $str($in['business_type'] ?? '', 40);
$BTYPES = ['medspa', 'hvac', 'plumbing', 'cleaning', 'roofing', 'other-home', 'other'];

$bad = [];
if (!preg_match('/^[A-Za-z0-9-]{8,64}$/', $leadId)) $bad[] = 'lead_id';
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $bad[] = 'email';
if (mb_strlen($name) < 2) $bad[] = 'name';
if (strlen(preg_replace('/\D/', '', $phone)) < 7) $bad[] = 'phone';
if (!in_array($btype, $BTYPES, true)) $bad[] = 'business_type';
if ($str($in['country'] ?? '') === '') $bad[] = 'country';
if ($bad) respond(422, ['ok' => false, 'error' => 'invalid', 'fields' => $bad]);

$quals = [];
foreach (array_slice((array)($in['qualifiers'] ?? []), 0, 5) as $q) {
    if (!is_array($q)) continue;
    $quals[] = [
        'id' => $str($q['id'] ?? '', 40), 'question' => $str($q['question'] ?? '', 200),
        'answer' => $str($q['answer'] ?? '', 200), 'approved' => (bool)($q['approved'] ?? false),
    ];
}
$attr = [];
foreach (['utm_source','utm_medium','utm_campaign','utm_term','utm_content','gclid','fbclid','msclkid','li_fat_id','landing_page','referrer'] as $k) {
    if (!empty($in['attribution'][$k])) $attr[$k] = $str($in['attribution'][$k], 500);
}

$record = [
    'event' => $type,
    'lead_id' => $leadId,
    'received_at' => gmdate('c'),
    'name' => $name,
    'email' => $email,
    'phone' => $phone,
    'business_type' => $btype,
    'business_name' => $str($in['business_name'] ?? '', 120),
    'country' => $str($in['country'] ?? '', 60),
    'city' => $str($in['city'] ?? '', 80),
    'qualifiers' => $quals,
    'attribution' => $attr,
    'page' => $str($in['page'] ?? '', 500),
    'timezone' => $str($in['timezone'] ?? '', 60),
    'source' => 'sparq-landing',
];
if ($type === 'booking') {
    $b = (array)($in['booking'] ?? []);
    $record['booking'] = [
        'provider' => 'cal.com',
        'uid' => $str($b['uid'] ?? '', 80),
        'start' => $str($b['start'] ?? '', 40),
        'end' => $str($b['end'] ?? '', 40),
        'status' => $str($b['status'] ?? '', 30),
        'title' => $str($b['title'] ?? '', 200),
    ];
    $record['lead_previously_synced'] = (bool)($in['lead_synced'] ?? false);
}

/* ---------- duplicate handling (lead events only) ---------- */
$duplicate = false;
if ($type === 'lead') {
    $dKey = $stateDir . '/d-' . hash('sha256', $email) . '.json';
    $answers = hash('sha256', json_encode([$quals, $record['business_type'], $record['business_name'], $phone, $name]));
    $prev = json_decode((string)@file_get_contents($dKey), true);
    if (is_array($prev) && ($now - (int)($prev['t'] ?? 0)) < (int)$cfg['dedupe_seconds'] && !empty($prev['lead_id'])) {
        $duplicate = true;
        $record['lead_id'] = $leadId = (string)$prev['lead_id'];   // keep one id per person
        if (($prev['h'] ?? '') === $answers) {
            respond(200, ['ok' => true, 'lead_id' => $leadId, 'duplicate' => true]);
        }
        $record['updated_answers'] = true;
    }
}

/* ---------- deliver ---------- */
$json = json_encode($record, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
$destinations = 0; $delivered = 0;

function http_post(string $url, string $body, array $headers): bool {
    if (!preg_match('#^https://#i', $url)) return false;
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $headers, CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 4,
    ]);
    curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $err = curl_errno($ch);
    curl_close($ch);
    return !$err && $code >= 200 && $code < 300;
}

if ($cfg['crm_webhook_url'] !== '') {
    $destinations++;
    $h = ['Content-Type: application/json'];
    if ($cfg['crm_webhook_secret'] !== '') $h[] = 'X-Sparq-Signature: sha256=' . hash_hmac('sha256', $json, $cfg['crm_webhook_secret']);
    if (http_post($cfg['crm_webhook_url'], $json, $h)) $delivered++;
    else error_log("[sparq-lead] CRM webhook failed for {$type} {$leadId}");
}

if ($cfg['supabase_url'] !== '' && $cfg['supabase_key'] !== '') {
    $destinations++;
    $row = json_encode([
        'lead_id' => $leadId, 'event' => $type, 'email' => $email, 'name' => $name, 'phone' => $phone,
        'business_type' => $btype, 'country' => $record['country'], 'payload' => $record,
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    $url = rtrim($cfg['supabase_url'], '/') . '/rest/v1/' . rawurlencode($cfg['supabase_table']);
    $ok = http_post($url, $row, [
        'Content-Type: application/json', 'apikey: ' . $cfg['supabase_key'],
        'Authorization: Bearer ' . $cfg['supabase_key'], 'Prefer: return=minimal',
    ]);
    if ($ok) $delivered++; else error_log("[sparq-lead] Supabase insert failed for {$type} {$leadId}");
}

if ($cfg['backup_file'] !== '') {
    $destinations++;
    if (@file_put_contents($cfg['backup_file'], $json . "\n", FILE_APPEND | LOCK_EX) !== false) $delivered++;
    else error_log('[sparq-lead] backup write failed');
}

if ($destinations === 0) {
    error_log('[sparq-lead] no destination configured — copy api/config.example.php to api/config.php');
    respond(503, ['ok' => false, 'error' => 'unavailable']);
}
if ($delivered === 0) respond(502, ['ok' => false, 'error' => 'unavailable']);

if ($type === 'lead') {
    @file_put_contents($dKey, json_encode(['lead_id' => $leadId, 'h' => $answers, 't' => $now]), LOCK_EX);
}
respond(200, ['ok' => true, 'lead_id' => $leadId, 'duplicate' => $duplicate]);

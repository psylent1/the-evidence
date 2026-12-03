# Operations

## Release state

The public site, release checks, version snapshots, manual editorial gates and static hosting configuration are ready for an account-authorized deployment. Public reader intake starts closed. The separate operations desk monitors approved public feeds from its scheduled host. The source registry has two real policy references with explicit scopes and link-only permissions. Numeric source scores and automated accuracy monitoring await a documented audit process. The MVP uses categorical claim assessments.

## Optional private intake

Create a D1 database and a managed Turnstile widget in Cloudflare. Configure the widget for the exact public hostname that will accept submissions. Update `wrangler.jsonc` in a dedicated trusted release branch or copy it to the ignored `wrangler.local.jsonc`. Merge the following keys into that configuration, replacing the example identifiers. Use separate values for staging and production.

```json
{
  "d1_databases": [{ "binding": "DB", "database_name": "evidence-intake", "database_id": "YOUR-D1-UUID" }],
  "ratelimits": [{ "name": "INTAKE_LIMIT", "namespace_id": "1001", "simple": { "limit": 5, "period": 60 } }],
  "vars": {
    "INTAKE_ENABLED": "false",
    "INTAKE_HOSTNAME": "the-evidence.YOUR-SUBDOMAIN.workers.dev",
    "TURNSTILE_SITE_KEY": "YOUR-PUBLIC-SITE-KEY"
  }
}
```

With Wrangler already authenticated and the static site built, run:

```sh
npx wrangler d1 migrations apply evidence-intake --remote --config wrangler.local.jsonc
npx wrangler deploy --config wrangler.local.jsonc
npx wrangler secret put TURNSTILE_SECRET --config wrangler.local.jsonc
```

Enter the Turnstile secret at the secure prompt. Grant authorized editors access to the private D1 database and assign an intake owner. Before accepting public submissions, validate the optional configuration on a separate Worker and database. Exercise one normal submission and replay, repeated submissions, a wrong-origin request, duplicate grouping and the queue audit. Set `INTAKE_ENABLED` to `true` in the production configuration and redeploy when the operator is ready. Disable by redeploying with `false`. If using the default workflow while this optional intake configuration is in local use, the next Actions deploy closes intake.

The API accepts bounded JSON from the site origin, validates targets and HTTPS links, rate limits by Cloudflare connection IP, validates Turnstile server-side with hostname and action, then records input in a private D1 queue. The Worker never fetches a submitted URL. No raw IP or CAPTCHA token is stored by the application. Turnstile independently processes connection data. The edge limiter is approximate, scoped per Cloudflare location, and may also affect readers using shared networks. It is one layer against floods. Worker requests and D1 writes have separate Cloudflare free-tier quotas. Queue grouping collapses common tracking variants and exact repeats while preserving distinct explanations. Moderators judge whether documents share provenance. No votes, public queue, uploads or public moderation endpoint are provided.

[Cloudflare rate limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) · [Turnstile validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)

## Moderation procedure

Use Cloudflare's authenticated D1 console from a named, MFA-protected staff account. Give queue access only to authorized staff. The MVP relies on account access control and a manual queue. Its status audit records the reviewer string supplied by the operator. Cloudflare account access controls and logs are needed to establish who actually made the change. There is no separate moderation dashboard or API.

```sql
SELECT id, target, reason, fingerprint, received_at FROM intake
WHERE status = 'pending' ORDER BY received_at LIMIT 50;

SELECT id, url, note FROM intake
WHERE fingerprint = 'REVIEWED_FINGERPRINT' ORDER BY received_at;

UPDATE intake
SET status = 'accepted', reviewer = 'EDITOR_ID', decision = 'OUTCOME_AND_REASON'
WHERE id = 'SUBMISSION_ID' AND status = 'in-review';
```

Set `in-review` with the same pattern when taking ownership. The trigger logs status changes atomically. Treat both descriptions and links as untrusted. Review URLs in an isolated browser session without staff credentials. Do not copy reader-provided material into a public issue or commit. Authenticate potentially relevant documents with independent sources. For genuine corrections, follow the editorial process and attach the public decision to the next record version. Rights requests involving private documents need an operator-approved private contact channel before those materials can be accepted.

Provisionally retain intake text for 30 days unless needed for active review or legal preservation. Schedule a manual private D1 purge and handle exports/backups under the same retention rule before enabling intake. Repeated allegations neither affect ratings nor change published articles. If unlawful or sensitive material reaches a historical snapshot, document the removal, use a reviewed history-gate exception, and remove affected assets and versions from all deployed copies and repository history as appropriate. Preserve a public explanation that omits the removed material.

## Future verification services

Keep any source-fetch and AI process in a separate service with explicit collection rights, network restrictions, input sanitization, provenance, processing budgets and review queues. Treat each imported document as data. Production publishing credentials stay outside this service. Source quality and permission to reuse are independent assessments.

## Automated editorial desk

Run from the repository root with Node 24. The operational intake lives in a separate, git-ignored SQLite database in `.newsdesk/`. The local HTML desk shows recent source health, the last successful check and open leads. Review dispositions and every observed version remain in SQLite. A new version reopens a lead. Failures leave the last good data intact and produce a nonzero exit code.

```sh
node ops/desk.mjs poll
node ops/desk.mjs status
node ops/desk.mjs review 12 investigate "Compare the original document with the cited agency order"
node ops/desk.mjs history
```

Open `.newsdesk/index.html` to review. Use a real pending ticket number and a reason when choosing investigate or dismissed. Investigate starts editorial work. Follow the existing publication workflow to develop an article and secure independent review. Use `node ops/desk.mjs brief 12` to see the observed metadata, field-level changes and any current claim citing the exact registered source URL. For optional AI questions, run Ollama locally, set NEWSDESK_MODEL to an installed model, and run `node ops/desk.mjs brief-ai 12`. The optional model receives identifiers, date and field names. It receives no reader submissions or document bodies. It has no publication credentials.

The hourly desk reads the enabled RSS/Atom endpoints in ops/catalog.mjs and two public APIs. Inactive endpoints await a fresh successful probe. The desk retains publisher headlines, links and timestamps for internal discovery. It discards article bodies and media. Multiple editions, syndication and shared primary material require origin-level review. The Federal Register query returns its newest 25 search matches for Israel. Its metadata can refer to documents of any age. Verify legal text in the official PDF. USGS supplies its significant earthquake feed for the preceding week. Entries may be revised. Credit the U.S. Geological Survey and independently verify any event before publication. Search matches and syndicated reports provide leads only. The adapters retain identifiers, titles or numerical summaries, times and links. Source pages, full text, media and reader submissions stay outside this process. New sources require a documented API permission and a reviewed adapter.

[Federal Register API](https://www.federalregister.gov/developers/documentation/api/v1) · [USGS feed](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) · [USGS rights policy](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits)

On Windows run `./ops/install-hourly.ps1` in PowerShell to schedule checks hourly for the signed-in user. Inspect the next run and last result with `Get-ScheduledTaskInfo -TaskName 'The Evidence - hourly source checks'`. Disable with `Disable-ScheduledTask -TaskName 'The Evidence - hourly source checks'`. The machine must be available. The next successful poll catches items still in the source window. The bounded queries cannot recover everything missed during long outages. On a server use an hourly scheduler with a persistent filesystem and one poll process at a time. Back up the SQLite database with the SQLite backup API or stop writers and copy the entire .newsdesk directory. Never include it in public web assets or Git.

## Discovery feeds

New orders entries by source or report date. Popular measures recent press coverage. The desk groups punctuation-normalized matching headlines and counts distinct publisher identifiers over seven days, folding known sister editions. Differently worded coverage may be missed and generic identical titles may coincide. For reviewed reports, editors may add discovery.tags and discovery.coverage to a version. Record one publisher-family identifier, ISO date and article URL per coverage reference. Two distinct recent publishers qualify a story for Popular. Coverage affects ordering only. My interests matches comma-separated terms against headlines and available topic or place metadata, and saves preferences in the browser.

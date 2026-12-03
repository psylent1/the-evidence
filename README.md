# The Evidence

**Facts first. Evidence always.**

An English-language, evidence-first newsroom covering local, national and international news worldwide. This release ships a clearly labeled demonstration dossier and no real news reports. The name, strapline and site description live in `src/content.mts`.

## Run locally

Install Node.js 24 and npm, then run:

```sh
npm ci
npm test
npm run check
npm run build
npm run smoke
npm run dev
```

Open `http://localhost:4321`. Astro development and preview serve the static site. Use `npx wrangler dev` after building to exercise the Cloudflare routing and optional intake Worker.

## Launch on Cloudflare Workers Free

1. Sign in to a Cloudflare account and select the Workers Free plan. In Workers & Pages, register a free `workers.dev` subdomain if the account has none. Choose a unique Worker name by editing `name` in `wrangler.jsonc` if necessary.
2. From this folder, run the commands below. Substitute your Worker name and account subdomain. The first command opens Cloudflare sign-in. Set `PUBLIC_SITE_URL` before building to add canonical URLs. Current configuration serves static assets directly with intake closed.

   ```sh
   npm ci
   npx wrangler login
   npx wrangler whoami
   PUBLIC_SITE_URL=https://the-evidence.YOUR-SUBDOMAIN.workers.dev npm run build
   npm run smoke
   npx wrangler deploy --dry-run
   npm run deploy
   ```

   In PowerShell, use `$env:PUBLIC_SITE_URL = 'https://the-evidence.YOUR-SUBDOMAIN.workers.dev'` on a separate line before `npm run build`.
3. Open the URL printed by Wrangler. Check the homepage, dossier, both snapshots, and corrections log. Check that `/api/intake` returns 503 and that the evidence page describes intake as closed. Check a missing page returns 404. No paid domain, database or AI service is required for this launch.

[Cloudflare static assets configuration](https://developers.cloudflare.com/workers/static-assets/binding/) · [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)

## Publish the public repository

Create an empty **public** repository in your GitHub account, with no auto-generated README or license. From this source folder, use your GitHub credentials through Git Credential Manager, SSH or GitHub CLI. Commands for an HTTPS remote:

```sh
git init -b main
git add .
git diff --cached --stat
git commit -m "Launch The Evidence MVP"
git remote add origin https://github.com/YOUR-ACCOUNT/the-evidence.git
git push -u origin main
```

Review staged filenames before pushing. Keep dependency folders, local Worker configuration, credentials and production submission data outside Git. The Verify workflow runs on pull requests and main. Configure a ruleset for `main` that requires a pull request, a separate reviewer and the `verify` status, disallows force pushes and deletions, and limits bypass. Restrict changes to editorial data, gates, workflows and Worker code to trusted reviewers. Use named code owners once the owning team exists.

Optional deployment from GitHub Actions:

1. Create the `production` environment, limit it to `main`, and grant deployment permissions to maintainers.
2. Add the environment variables `CLOUDFLARE_ACCOUNT_ID` and `PUBLIC_SITE_URL`. Add `CLOUDFLARE_API_TOKEN` as an **environment secret** using a token scoped to the intended Cloudflare account with Workers deploy permissions. Enter credentials directly in GitHub settings.
3. From Actions, run **Deploy** on `main` after Verify passes. Keep approvals and protection on the base branch. The deployment workflow uses the default intake-closed configuration. Use the optional configuration and operating procedure in [Operations](OPERATIONS.md) to launch live intake separately.

[Cloudflare GitHub Actions guide](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)

## Publish a report

- Add a report in `src/content.mts` with named editorial sign-offs and a claim record for each material factual assertion. Attach known sources, locators, roles and provenance. Explain uncertainty and present contrary evidence where applicable. Enter only original body copy and specifically reviewed quotations. Record each reused asset in the rights registry before adding it. The demo is a separate record and stays labeled.
- Use one snapshot per change, with a date, reason and change type. A retraction should explain the decision, replace the current body as appropriate and remain discoverable through the record and corrections log. For local history checks set `PUBLICATION_BASE` to `origin/main` before running the build. CI compares existing public snapshots and registry entries against the proposed record set. Add a new registry ID when superseding a source or clearance, and append a dossier version to use it.
- Approval values, origin labels and review scopes are human attestations. Tests enforce structure and history, while editorial review establishes whether claims, citations, rights and provenance are accurate. The private operations desk monitors publisher feeds and two public APIs, tracks source revisions and prepares editor briefs. Optional local AI suggests verification questions. Human reviewers authorize publication. See [Operations](OPERATIONS.md). Build writes static HTML and does not fetch source or reader links.

Software is licensed under AGPL-3.0. See [LICENSE](LICENSE). Project text is intended for CC BY 4.0 where the publisher holds the rights. Future original factual datasets may be dedicated under CC0 where permitted. Source documents retain their own rights. The provisional publication name and artwork are outside the software license. See the on-site rights registry for current materials.

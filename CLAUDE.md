# Goshen Bible Life website: instructions for Claude Code

Static website for Goshen Bible Life International Gospel Ministry, Osogbo, Nigeria.
Live at https://goshenbiblelifeinternational.com. Owner of this work: David Adesina (Watling Web & Tech).
Read README.md (how everything works) before larger changes. MAINTENANCE.md is the plain-English guide for the Pastor.

## How the site works
- Plain Node static generator, no framework. `npm run build` → `dist/`. `npm test` = unit tests (`tests/`) + build + checks (links, images, headings, ids, alt text, CSP). Must end "All N pages passed".
- Content lives in `content/` (YAML + markdown). Templates in `src/`. Most requests from the Pastor are content edits, not template changes.
- Settings: `content/settings.yml`. Events: `content/events/*.md` (see its README). Prayer sets: `content/prayers/*.md`. Sermons: `content/sermons/`. Services: `content/programmes.yml`. Ministries: `content/ministries.yml`, each with an optional `leader:` card (Deborah Women's Ministry has Mrs Odunayo Alabi-Araoye), photos in `content/images/people/`. Gallery: `content/gallery.yml`. Faith in Action (the Pastor's youth and community initiative, end of the Ministries page): `content/community.yml`, photos in `content/images/community/`. Images: `content/images/...` (build converts to hashed WebP).
- Announcements: `content/announcements/*.md` (see its README), photos in `content/images/announcements/`. Usually written by the Pastor on his phone in the announcements editor (`/editor`, code in `src/editor/`, server in `api/`, shared rules in `src/lib/announcements-core.js`; README section 12). The editor commits straight to `main` on GitHub, so ALWAYS `git pull` before editing anything.
- Publishing is automatic: every push to `main` (and every editor post, and a nightly run) triggers `.github/workflows/publish.yml`, which tests and deploys. `npm run deploy` by hand refuses if the local copy has uncommitted changes or is behind `origin/main`.
- Editor tooling: `npm run demo` (local demo of the editor and site with a fake GitHub, http://localhost:8090/demo), `tools/editor-test.py` (browser scenarios against the demo), `tools/make-test-photos.js`, `tools/editor-admin.mjs` (invite/remove people, help number, GitHub App key; changes AWS, so needs David's go-ahead). The API never answers 403 or 404 (CloudFront turns those into the 404 page): it uses 401 and 410.
- Events move to "Past" automatically by end date (Lagos time). Dates are "YYYY-MM-DD" in quotes; times like "09:30" in quotes.
- Strict Content Security Policy: no inline styles or scripts, no third-party scripts, embeds, trackers or fonts. Keep it that way.
- Empty social links (e.g. `facebook: ""`) hide their buttons. Don't add a social link unless the church gives an official page address.

## Writing style for site content
- British English. Plain, warm, short sentences. Nigerian (WAT) times. Keep the Pastor's own wording for prayers, scriptures and declarations; fix only obvious typos.
- Check scripture references exist (e.g. a flyer once said 1 Kings 18:48, which doesn't exist). Flag anything that conflicts (two different times for one service) and ask rather than guess.
- Never invent facts: names, dates, times, photos, testimonies.
- Phones first. Most visitors are on mobile. Long material (profiles, histories) gets a short always-visible summary (2–3 sentences) with the rest folded away behind "Read more" (like the ministry `leader.story`), never a long block in the middle of a page. Shorten using only what was sent, and say what was cut. If text was drafted for the church by someone else or by AI, flag the parts that need the person's approval. Advise the Pastor kindly when a request would make a page long on a phone (MAINTENANCE.md Part 8, "Sending new words or pictures").

## Pictures
- Before adding a picture, check it for private details: bank details on screens, phone numbers that aren't the church's, home addresses, other churches' logos, children without consent. Crop or ask.
- Never add the original CAC certificate (the site uses a watermarked copy with the tax number removed).
- File names: lowercase, hyphens, no spaces; events start with the date, e.g. `2027-03-20-easter-convention.jpg`.

## Hard rules
- NEVER commit `infra/terraform.tfvars`, any `*.tfstate*`, `infra/.terraform/`, `infra/.build/`, `node_modules/`, `dist/`, `.demo/`, keys (including the GitHub App's private key), setup links, passwords or personal email addresses. The GitHub repo is PUBLIC.
- NEVER run `npm run deploy`, `terraform apply`, `terraform destroy`, `git push` (a push to `main` publishes the site), `tools/editor-admin.mjs` (except `people` and `check`) or anything that changes AWS or GitHub without David's explicit go-ahead in this conversation. Building, testing and `terraform plan` are fine.
- AWS: only ever the Goshen account 481764314957 via `--profile goshen`. Never the Hope Community Church account or profile.
- Don't change `infra/` unless asked. If `terraform plan` shows unexpected changes or any destroy/replace, stop and report.
- Don't change `siteUrl` in settings.yml.

## Keeping the handover docs up to date
The guides must always match how the site really works, because the Pastor or a new helper may have to take over using only these files.
- After every change, check whether any of these need updating, and update them in the same commit: README.md, MAINTENANCE.md, infra/README.md, deploy/README.md, content/events/README.md, content/prayers/README.md, content/announcements/README.md, and this CLAUDE.md. Editor wording changes also go in MAINTENANCE.md Part 11 (the Pastor's guide to the editor) and the editor's own Help screen.
- Update the docs when something changes HOW things work, for example: a new kind of content or a new settings field (README section 5); a change to setup, publishing or deploy messages (README sections 4 and 6); anything about accounts, costs, emails/alerts, renewals, security or handover (MAINTENANCE.md, including Part 9 "Key facts"); any infra change (infra/README.md file table, plus MAINTENANCE.md if it affects costs, alerts or key facts); an open question the Pastor has answered (remove it from this file).
- Do NOT edit the docs for routine content changes (new events, prayer sets, sermons, gallery pictures, new service times or phone numbers). The docs explain how to make those changes; they don't list the content.
- MAINTENANCE.md is for a non-technical reader: plain British English, short sentences, every technical word explained or listed in Part 10. Keep its part numbers, because README links to them.
- Never write the AWS root login email, passwords, codes or anyone's personal email into any doc.
- In your summary of each change, say which docs you updated, or "docs: no change needed" and why.

## Normal workflow for a change
1. `git pull` (the Pastor may have posted announcements). Then make the edit(s) in `content/` (or `src/` if it's a layout change).
2. `npm test` and fix anything it reports.
3. Show David a short summary of what changed (files and what visitors will see). Optionally `npm run serve` → http://localhost:8080 for him to preview.
4. After David approves: `git add` the specific files, `git commit` with a clear message, `git push`. The push publishes the site (GitHub Actions, about 2–4 minutes); check the run passed. If the push is rejected, `git pull` and push again. `npm run deploy` only if GitHub Actions can't run (needs `aws login --profile goshen`).
5. List anything still needing the Pastor's input.

## Open questions waiting on the Pastor (don't guess these)
Which number is WhatsApp; Thanksgiving time (9:30 vs 10:30); 31 Dec crossover details and 2027 theme; real photos; founding year; Yoruba labels; certificate display; Directions pin check.

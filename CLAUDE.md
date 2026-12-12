# Goshen Bible Life website: instructions for Claude Code

Static website for Goshen Bible Life International Gospel Ministry, Osogbo, Nigeria.
Live at https://goshenbiblelifeinternational.com. Owner of this work: David Adesina (Watling Web & Tech).
Read README.md (how everything works) before larger changes. MAINTENANCE.md is the plain-English guide for the Pastor.

## How the site works
- Plain Node static generator, no framework. `npm run build` → `dist/`. `npm test` = build + checks (links, images, headings, ids, alt text, CSP). Must end "All N pages passed".
- Content lives in `content/` (YAML + markdown). Templates in `src/`. Most requests from the Pastor are content edits, not template changes.
- Settings: `content/settings.yml`. Events: `content/events/*.md` (see its README). Prayer sets: `content/prayers/*.md`. Sermons: `content/sermons/`. Services: `content/programmes.yml`. Gallery: `content/gallery.yml`. Images: `content/images/...` (build converts to hashed WebP).
- Events move to "Past" automatically by end date (Lagos time). Dates are "YYYY-MM-DD" in quotes; times like "09:30" in quotes.
- Strict Content Security Policy: no inline styles or scripts, no third-party scripts, embeds, trackers or fonts. Keep it that way.
- Empty social links (e.g. `facebook: ""`) hide their buttons. Don't add a social link unless the church gives an official page address.

## Writing style for site content
- British English. Plain, warm, short sentences. Nigerian (WAT) times. Keep the Pastor's own wording for prayers, scriptures and declarations; fix only obvious typos.
- Check scripture references exist (e.g. a flyer once said 1 Kings 18:48, which doesn't exist). Flag anything that conflicts (two different times for one service) and ask rather than guess.
- Never invent facts: names, dates, times, photos, testimonies.

## Pictures
- Before adding a picture, check it for private details: bank details on screens, phone numbers that aren't the church's, home addresses, other churches' logos, children without consent. Crop or ask.
- Never add the original CAC certificate (the site uses a watermarked copy with the tax number removed).
- File names: lowercase, hyphens, no spaces; events start with the date, e.g. `2027-03-20-easter-convention.jpg`.

## Hard rules
- NEVER commit `infra/terraform.tfvars`, any `*.tfstate*`, `infra/.terraform/`, `node_modules/`, `dist/`, keys, passwords or personal email addresses. The GitHub repo is PUBLIC.
- NEVER run `npm run deploy`, `terraform apply`, `terraform destroy`, `git push` or anything that changes AWS or GitHub without David's explicit go-ahead in this conversation. Building, testing and `terraform plan` are fine.
- AWS: only ever the Goshen account 481764314957 via `--profile goshen`. Never the Hope Community Church account or profile.
- Don't change `infra/` unless asked. If `terraform plan` shows unexpected changes or any destroy/replace, stop and report.
- Don't change `siteUrl` in settings.yml.

## Normal workflow for a change
1. Make the edit(s) in `content/` (or `src/` if it's a layout change).
2. `npm test` and fix anything it reports.
3. Show David a short summary of what changed (files and what visitors will see). Optionally `npm run serve` → http://localhost:8080 for him to preview.
4. After David approves: `git add` the specific files, `git commit` with a clear message, `git push`, then `npm run deploy` (needs `aws login --profile goshen` if the session expired).
5. List anything still needing the Pastor's input.

## Open questions waiting on the Pastor (don't guess these)
Which number is WhatsApp; Thanksgiving time (9:30 vs 10:30); 31 Dec crossover details and 2027 theme; real photos; founding year; Yoruba labels; certificate display; Directions pin check.

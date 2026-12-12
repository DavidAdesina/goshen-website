# Goshen Bible Life International Gospel Ministry: website

A fast, mobile-first static website for a church in Osogbo, Osun State, Nigeria.
Built by Watling Web & Tech. **Status: draft for the Pastor to review.**

## How it works (one minute)

```
content/   ← everything the church says: edit these files to change the site
src/       ← how pages look (templates, styles, scripts, drawings)
build.js   ← turns content + src into the finished website in dist/
dist/      ← the finished website (made by the build; upload this to the host)
tools/     ← local preview server and automatic tests
deploy/    ← security headers and hosting notes
```

There is no framework and no database. The build produces plain HTML, one CSS file and two small JavaScript files.
The site works with JavaScript switched off; the scripts only add extras.

## Everyday tasks

| To… | Do this |
|---|---|
| Change service times | Edit `content/programmes.yml` |
| Change phone, WhatsApp, email, bank details, year theme | Edit `content/settings.yml` |
| Add an event | Copy any file in `content/events/`, change it, put its flyer in `content/images/events/` |
| Add prayer points | Copy a file in `content/prayers/`, change the title, scriptures, declaration and numbered points |
| Add a sermon | Copy the file in `content/sermons/` |
| Add a gallery picture | Put it in `content/images/gallery/` and add two lines to `content/gallery.yml` |
| Remove the orange "draft" strip | Set `draftNotice: false` in `content/settings.yml` |

Events move from "Coming up" to "Past programmes" by themselves once their end date has passed (in Lagos time),
both when the site is built and in the visitor's browser.

## Commands

```bash
npm install            # once
npm run build          # build the site into dist/
npm run serve          # preview at http://localhost:8080
npm test               # build + check every page (links, pictures, headings, security policy)
python3 tools/browser-test.py   # real-browser tests at phone/tablet/laptop sizes (needs the preview running)
```

If a content file has a mistake (a missing title, a badly written date, a picture that isn't there),
the build stops and names the file and the problem. Nothing broken is published.

## Design

Royal indigo, gold and flame from the church badge; hibiscus pink and palm green in the woven strips.
Indigo **adire** rings as background pattern and **aso-oke** woven strips between sections.
Each page opens with its own animated illustrated scene (`src/scenes.js`, motion in `src/assets/css/scenes.css`):
sunrise over Osogbo, the land of Goshen, adire rings, the talking drum, the vigil fire, the flourishing palm, the map pin.
Fonts: Fraunces (titles, verses) and Figtree (reading), served from the site itself.

## Performance (measured on a phone-sized screen)

- Home page: about 170 KB before scrolling, about 290 KB in total. (Most church sites are several MB.)
- Pictures are converted to WebP at 480/960/1400 px and load only when scrolled near.
- Animations use only transform and opacity, pause when off screen, and stop for visitors who ask for less motion.
  The light effects are skipped entirely in data-saver mode.

## Security

- No third-party scripts, trackers, fonts or embeds. A strict Content Security Policy blocks anything else.
- Content is escaped automatically (`src/lib/html.js`); raw HTML inside markdown is shown as text, never run.
- No forms post anywhere: prayer requests go from the visitor's phone straight to WhatsApp, so the site stores no personal data.
- Server headers (HSTS, frame blocking, etc.) are in `deploy/security-headers.json`. See `deploy/README.md`.
- `npm audit` reported 0 vulnerabilities at the time of building.

## Still to confirm with the church

See the comments marked `TO CONFIRM` in `content/settings.yml`, and the list in the project notes.

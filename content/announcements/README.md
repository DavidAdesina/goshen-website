# Announcements

Usually written by the Pastor on his phone, in the announcements editor (`/editor`, main README section 12).
Each one is saved here as one file, as a commit on GitHub, and the site publishes itself.
**Run `git pull` before changing anything here**, or you may undo something he has just posted.

You can also write or fix one by hand. The editor reads the same files.

## The file

`content/announcements/<id>.md`. The id is the file name: lowercase letters, numbers and hyphens, starting with the
posted date, e.g. `2026-12-13-thanksgiving-service.md`. It becomes the page `announcements/<id>.html`.

```markdown
---
title: "Thanksgiving service this Sunday"
posted: "2026-12-13"
showUntil: "2026-12-27"
photos:
  - file: "announcements/2026-12-13-thanksgiving-service-1a2b3c4d.jpg"
    alt: "The choir singing"
by: "Pastor"
---

The message, as the Pastor typed it.
```

Fields:

- `title`: the heading (under 100 letters; under 60 reads best on phones).
- `posted`: the date it was posted, as "YYYY-MM-DD" in quotes. A future date keeps it off the site until that day.
- `updated`: optional, set by the editor when it is changed.
- `showUntil`: optional. The last day it shows. After that it moves to "Earlier announcements" by itself.
  Leave it out to show it until it is taken down. At most two years ahead.
- `pinned: true`: optional. Shows first, marked "Important".
- `hidden: true`: optional. Taken off the website (the file stays, so it can be put back).
- `photos`: optional, up to 8. `file` is a path inside `content/images/`; `alt` describes the photo.
- `by`: who posted it. `ref`: set by the editor (it stops a double tap posting twice). Leave both as they are.

The message (under 5,000 letters) is plain text, not markdown: blank lines make paragraphs, `*bold*`, `_slanted_` and
`~crossed out~` work as in WhatsApp, and web addresses, email addresses and phone numbers become links.
Long messages fold behind "Read more" in lists.

Write every value in double quotes, as above. The editor always does, so that a colon, `#` or "yes" in a heading
can't change its meaning.

## Photos

In `content/images/announcements/`. Photos from the editor are already cleaned (made smaller, and
hidden details such as location removed). If you add one by hand, check it for private details first (CLAUDE.md,
"Pictures"). The build makes the website-sized copies.

## Checks

`npm test` checks every file the same way the editor's server does, and stops with a plain message naming the file if
one is wrong. Nothing is published until it passes.

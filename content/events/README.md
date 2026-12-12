# Events

One file per event. The file name doesn't matter to the site, but starting it with the date keeps the folder tidy.

Fields:

- `title`: the event name.
- `theme`: optional theme line.
- `start`: first day, as YYYY-MM-DD. Leave it out if the date isn't known ("Date to be confirmed" is shown).
- `end`: last day, for events over several days. Leave it out for one-day events.
- `times`: a list of times as people should read them.
- `scripture`: optional.
- `flyer`: the picture, as a path inside content/images.
- `summary`: one or two sentences.

Events move from "Coming up" to "Past programmes" by themselves once the end date has passed.
This happens when the site is built and again in the visitor's browser, so an old build never shows a past event as upcoming.

# From the app

These come from `sharkord-client-desktop`, version 0.11.0, so that the plugin looks as the app does:
`avatar.jsx`, `index.css` and the part of `shared.js` the text field needs.

`classes.txt` names every class the app has. The style of a plugin comes after the app's own, so it
has to have all of them in the same order: otherwise a `flex` from here would win over a `md:hidden`
of the app. When the app gets new classes, build it and take them over:

```bash
node scripts/classes.js ../sharkord-client-desktop/ui/dist/assets/*.css
```

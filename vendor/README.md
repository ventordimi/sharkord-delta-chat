# Taken over

`sharkord/` comes from the client of [Sharkord](https://github.com/Sharkord/sharkord) (MIT, see
`sharkord/LICENSE`), commit 1737a99c: the text field with its emoji (`message-compose`,
`tiptap-input`, `emoji-picker`), `relative-time`, `content-header`, parts of `channel-view/text`,
`shared/extensions.ts` and what they need. The files are as `sharkord-client-desktop` 0.11.0 had
them, unchanged except for `client/types.ts`, where DPDFNet is one more noise suppression.

What is around them is in `src/sharkord.jsx`, and `src/starter-kit.js` underlines `__a__`.

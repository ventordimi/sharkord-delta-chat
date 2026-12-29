# Delta Chat for Sharkord

[Русский](README.md) · English

A plugin for the Sharkord apps for [computers](https://github.com/ventordimi/sharkord-client-desktop) and
[Android](https://github.com/ventordimi/sharkord-client-mobile): chats and calls of
[Delta Chat](https://delta.chat) next to the direct messages of your servers.

## Features

- Several accounts: a new profile, an ordinary mailbox, a backup, or a code from another device.
- Messages look the same as in Sharkord: replies, attachments, voice messages, Markdown.
- Calls between two people, compatible with Delta Chat. The screen can be shared instead of the camera.
- "Saved messages" of the app and the chat with yourself are one chat.

New people are written to by an invite link: the core of Delta Chat no longer sends unencrypted mail.

## Installation

Download `delta-chat-plugin.tar.gz` from the
[releases](https://github.com/ventordimi/sharkord-delta-chat/releases), one file for Windows, Linux and
Android, and add it in the settings of the app, "Plugins". The "Delta Chat account" page then appears in the
settings.

The messages are kept in the data of the app and stay there if the plugin is removed.

## Building

Linux and Node 22:

```bash
npm ci
npm test
bash scripts/package.sh      # puts the archive into out/
```

A `v*` tag publishes a release, the version in `manifest.json` has to match it.

## License

[MIT](LICENSE). Mail and encryption are done by the core of Delta Chat (`deltachat-rpc-server`, MPL-2.0,
[source](https://github.com/chatmail/core)), it is inside the released archive.

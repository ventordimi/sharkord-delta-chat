// The app around the plugin: `app` is the same for all plugins, `host` acts for
// this one. See ui/src/extensions/README.md in sharkord-client-desktop.

export let host = null;

export const setHost = (context) => {
  host = context;
};

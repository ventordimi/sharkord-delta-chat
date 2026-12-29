// The text field of Sharkord turns both `**a**` and `__a__` into bold text. In
// Discord the second one is underlined, and so it is here.

import { markInputRule, markPasteRule } from '@tiptap/core';
import {
  starInputRegex,
  starPasteRegex,
  underscoreInputRegex,
  underscorePasteRegex
} from '@tiptap/extension-bold';
import StarterKit from '@tiptap/starter-kit';

const TYPED = { bold: starInputRegex, underline: underscoreInputRegex };
const PASTED = { bold: starPasteRegex, underline: underscorePasteRegex };

const withRules = (extension) =>
  extension.name in TYPED
    ? extension.extend({
        addInputRules() {
          return [markInputRule({ find: TYPED[this.name], type: this.type })];
        },
        addPasteRules() {
          return [markPasteRule({ find: PASTED[this.name], type: this.type })];
        }
      })
    : extension;

export default StarterKit.extend({
  addExtensions() {
    return this.parent().map(withRules);
  }
});

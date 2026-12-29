// Text of messages as HTML, the way Discord reads it: the same rules as in the
// sharkord++ plugin (by Ventor), so that a message looks the same in a chat of
// Delta Chat and on a server. The result is safe to show: all text is escaped,
// only what is written here makes elements.

import { highlight } from './highlight.js';

// longer ones come as they are, looking for marks takes too long
const MOST_LETTERS = 20_000;
// marks inside of marks
const MOST_DEPTH = 12;

const isWord = (character) => !!character && /[\p{L}\p{N}]/u.test(character);

const ESCAPED = /\\([^\p{L}\p{N}\s])/uy;
const CODE = /(`+)([\s\S]*?[^`])\1(?!`)/y;
const SPOILER = /\|\|([\s\S]+?)\|\|/y;
const BOLD = /\*\*([\s\S]+?)\*\*(?!\*)/y;
const ITALIC = /\*(?=[^\s*])((?:\*\*|\\[\s\S]|[^*\\])+?)\*(?!\*)/y;
const UNDERLINE = /__([\s\S]+?)__(?!_)/y;
const ITALIC_LOW = /_((?:__|\\[\s\S]|[^_\\])+?)_(?!_)/y;
const STRIKE = /~~([\s\S]+?)~~/y;
const LINK = /\[((?:\\.|[^\]\\\n])+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/iy;
const ADDRESS = /https?:\/\/[^\s<>]+/iy;

const trimAddress = (address) => {
  let end = address.replace(/[.,;:!?'"*_~|]+$/, '');

  while (end.endsWith(')') && !end.includes('(')) {
    end = end.slice(0, -1);
  }

  return end;
};

const parseInline = (source, depth = 0) => {
  if (depth > MOST_DEPTH) {
    return [{ type: 'text', value: source }];
  }

  const nodes = [];
  let text = '';
  let position = 0;

  const at = (pattern) => {
    pattern.lastIndex = position;

    return pattern.exec(source);
  };
  const add = (node, length) => {
    if (text) {
      nodes.push({ type: 'text', value: text });
      text = '';
    }

    nodes.push(node);
    position += length;

    return true;
  };
  const wrap = (type, pattern, isFine = () => true) => {
    const match = at(pattern);

    return (
      !!match?.[1].trim() &&
      isFine(match[1], source[position + match[0].length]) &&
      add({ type, children: parseInline(match[1], depth + 1) }, match[0].length)
    );
  };
  // snake__case__names are none
  const endsWord = (_, next) => !isWord(next);

  const parsers = {
    '\\': () => {
      const match = at(ESCAPED);

      return match && add({ type: 'text', value: match[1] }, match[0].length);
    },
    '`': () => {
      const match = at(CODE);

      return (
        match &&
        add({ type: 'code', value: match[2].replace(/^ (?=`)|(?<=`) $/g, '') }, match[0].length)
      );
    },
    '|': () => wrap('spoiler', SPOILER),
    '*': () => wrap('bold', BOLD) || wrap('italic', ITALIC, (inner) => !/\s$/.test(inner)),
    _: () =>
      !isWord(source[position - 1]) &&
      (wrap('underline', UNDERLINE, endsWord) ||
        wrap(
          'italic',
          ITALIC_LOW,
          (inner, next) => !/^\s|\s$/.test(inner) && endsWord(inner, next)
        )),
    '~': () => wrap('strike', STRIKE),
    '[': () => {
      const match = at(LINK);

      return (
        match &&
        add(
          { type: 'link', url: match[2], children: parseInline(match[1], depth + 1) },
          match[0].length
        )
      );
    },
    h: () => {
      const address = !isWord(source[position - 1]) && trimAddress(at(ADDRESS)?.[0] ?? '');

      return (
        address?.length > 'https://'.length &&
        add(
          { type: 'link', url: address, children: [{ type: 'text', value: address }] },
          address.length
        )
      );
    }
  };

  while (position < source.length) {
    const character = source[position];

    if (!Object.hasOwn(parsers, character) || !parsers[character]()) {
      text += character;
      position += 1;
    }
  }

  if (text) {
    nodes.push({ type: 'text', value: text });
  }

  return nodes;
};

const LIST_ITEM = /^(\s*)([-*]|\d{1,9}\.) +(\S.*)$/;
const RULE = /^(-{3,}|\*{3,})\s*$/;

const toLists = (items) => {
  const roots = [];
  let open = [];

  for (const { indent, isOrdered, start, text } of items) {
    const create = () => ({ type: 'list', isOrdered, start, items: [] });

    while (open.length > 1 && indent < open.at(-1).indent) {
      open.pop();
    }

    // a new one also where dots turn into numbers
    if (open.length === 0 || (open.length === 1 && isOrdered !== open[0].list.isOrdered)) {
      open = [{ indent, list: create() }];
      roots.push(open[0].list);
    }

    if (indent > open.at(-1).indent) {
      const list = create();

      open.at(-1).list.items.at(-1).lists.push(list);
      open.push({ indent, list });
    }

    open.at(-1).list.items.push({ children: parseInline(text), lists: [] });
  }

  return roots;
};

const parseLines = (source, isInQuote) => {
  const lines = source.split('\n');
  const blocks = [];
  let paragraph = [];

  const endParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: 'paragraph', children: parseInline(paragraph.join('\n')) });
      paragraph = [];
    }
  };
  // from here on, for as long as they are of a kind
  const takeWhile = (index, pattern) => {
    const end = lines.findIndex((line, at) => at >= index && !pattern.test(line));

    return lines.slice(index, end === -1 ? undefined : end);
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const heading = /^(#{1,3}) +(\S.*)$/.exec(line);
    const small = /^-# +(\S.*)$/.exec(line);

    if (!isInQuote && /^>>> ?/.test(line)) {
      const rest = [line.replace(/^>>> ?/, ''), ...lines.slice(index + 1)];

      endParagraph();
      blocks.push({ type: 'quote', blocks: parseLines(rest.join('\n'), true) });
      break;
    } else if (!isInQuote && /^>( |$)/.test(line)) {
      const quoted = takeWhile(index, /^>( |$)/);

      endParagraph();
      blocks.push({
        type: 'quote',
        blocks: parseLines(quoted.map((entry) => entry.slice(2)).join('\n'), true)
      });
      index += quoted.length - 1;
    } else if (heading) {
      endParagraph();
      blocks.push({
        type: 'heading',
        level: heading[1].length,
        children: parseInline(heading[2].trim())
      });
    } else if (small) {
      endParagraph();
      blocks.push({ type: 'small', children: parseInline(small[1].trim()) });
    } else if (RULE.test(line)) {
      endParagraph();
      blocks.push({ type: 'rule' });
    } else if (LIST_ITEM.test(line)) {
      const items = takeWhile(index, LIST_ITEM);

      endParagraph();
      blocks.push(
        ...toLists(
          items.map((entry) => {
            const [, space, mark, text] = LIST_ITEM.exec(entry);

            return {
              indent: space.replaceAll('\t', '  ').length,
              isOrdered: /\d/.test(mark),
              start: Number.parseInt(mark, 10) || 1,
              text
            };
          })
        )
      );
      index += items.length - 1;
    } else if (line.trim() === '') {
      endParagraph();
      blocks.push({ type: 'blank' });
    } else {
      paragraph.push(line);
    }
  }

  endParagraph();

  return blocks;
};

const FENCE = /(`{3,})(?:([\w+#.-]+)[ \t]*\n)?([\s\S]*?)\1/g;

const parse = (source) => {
  const text = source.replaceAll('\r\n', '\n').trim();

  if (text.length > MOST_LETTERS) {
    return [{ type: 'paragraph', children: [{ type: 'text', value: text }] }];
  }

  const blocks = [];
  let last = 0;
  const addText = (part) => part && blocks.push(...parseLines(part, false));

  for (const match of text.matchAll(FENCE)) {
    addText(text.slice(last, match.index).replace(/\n$/, ''));
    blocks.push({
      type: 'fence',
      language: match[2] ?? '',
      value: match[3].replace(/^\n|\n$/g, '')
    });
    last = match.index + match[0].length;

    if (text[last] === '\n') {
      last += 1;
    }
  }

  addText(text.slice(last));

  return blocks;
};

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (text) => text.replace(/[&<>"]/g, (character) => ENTITIES[character]);

const INLINE = { bold: 'strong', italic: 'em', underline: 'u', strike: 's' };

const inlineToHtml = (nodes) =>
  nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
          return escape(node.value).replaceAll('\n', '<br>');
        case 'code':
          return `<code>${escape(node.value)}</code>`;
        case 'link': {
          const url = escape(node.url);

          return `<a href="${url}" title="${url}" target="_blank" rel="noopener noreferrer">${inlineToHtml(node.children)}</a>`;
        }
        case 'spoiler':
          return `<span class="spoiler" role="button" tabindex="0">${inlineToHtml(node.children)}</span>`;
        default:
          return `<${INLINE[node.type]}>${inlineToHtml(node.children)}</${INLINE[node.type]}>`;
      }
    })
    .join('');

const listToHtml = ({ isOrdered, start, items }) => {
  const tag = isOrdered ? 'ol' : 'ul';
  const from = isOrdered && start > 1 ? ` start="${start}"` : '';
  const inner = items.map(
    ({ children, lists }) =>
      `<li>${inlineToHtml(children)}${lists.map((list) => listToHtml(list)).join('')}</li>`
  );

  return `<${tag}${from}>${inner.join('')}</${tag}>`;
};

const codeToHtml = ({ language, value }) => {
  const parts = highlight(value, language) ?? [['', value]];
  const code = parts
    .map(([kind, text]) => (kind ? `<i class="code-${kind}">${escape(text)}</i>` : escape(text)))
    .join('');

  // what copies it is in message.jsx
  return `<div class="code-block"><pre><code>${code}</code></pre><button type="button" class="code-copy"></button></div>`;
};

const blocksToHtml = (blocks) =>
  blocks
    .map((block) => {
      switch (block.type) {
        case 'blank':
          return '<p><br></p>';
        case 'rule':
          return '<hr>';
        case 'heading':
          return `<h${block.level}>${inlineToHtml(block.children)}</h${block.level}>`;
        case 'small':
          return `<p class="is-small">${inlineToHtml(block.children)}</p>`;
        case 'quote':
          return `<blockquote>${blocksToHtml(block.blocks)}</blockquote>`;
        case 'list':
          return listToHtml(block);
        case 'fence':
          return codeToHtml(block);
        default:
          return `<p>${inlineToHtml(block.children)}</p>`;
      }
    })
    .join('');

const known = new Map();

export const toHtml = (text) => {
  let html = known.get(text);

  if (html === undefined) {
    html = blocksToHtml(parse(text));

    if (known.size > 2000) {
      known.clear();
    }

    known.set(text, html);
  }

  return html;
};

const inlineToPlain = (nodes) =>
  nodes
    .map(({ type, value, children }) =>
      type === 'spoiler' ? '▒▒▒' : (value ?? inlineToPlain(children))
    )
    .join('');

const listToPlain = ({ items }) =>
  items
    .flatMap(({ children, lists }) => [inlineToPlain(children), ...lists.map(listToPlain)])
    .join(' ');

const blocksToPlain = (all) =>
  all
    .map(({ blocks, items, value, children }) => {
      if (blocks) {
        return blocksToPlain(blocks);
      }

      return items ? listToPlain({ items }) : (value ?? inlineToPlain(children ?? []));
    })
    .join(' ');

// one line of it without marks, for a quote or a notification
export const toPlain = (text) => blocksToPlain(parse(text)).replace(/\s+/g, ' ').trim();

// large when there is nothing else, as in the client
export const isEmojiOnly = (text) =>
  text.length <= 60 &&
  /^(\p{Extended_Pictographic}|\p{Emoji_Component}|\s)+$/u.test(text) &&
  /\p{Extended_Pictographic}/u.test(text);

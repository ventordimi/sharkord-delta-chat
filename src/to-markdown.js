// The text field holds HTML, Delta Chat sends plain text. What was formatted
// goes out the way people write it by hand, which other programs show as it is.

const escapeText = (text) => text.replace(/\u00a0/g, ' ');

const longestRun = (text) =>
  Math.max(0, ...[...text.matchAll(/`+/g)].map(([ticks]) => ticks.length));

const quoteCode = (text) => {
  const fence = '`'.repeat(longestRun(text) + 1);
  const space = text.startsWith('`') || text.endsWith('`') ? ' ' : '';

  return `${fence}${space}${text}${space}${fence}`;
};

// marks do not hold next to a space: `** a**` is no bold text
const wrap = (text, mark) => {
  const [, before, inner, after] = text.match(/^(\s*)([\s\S]*?)(\s*)$/);

  return inner ? `${before}${mark}${inner}${mark}${after}` : text;
};

const inlineOf = (node) => [...node.childNodes].map(toInline).join('');

const toInline = (node) => {
  if (node.nodeType === 3) {
    return escapeText(node.data);
  }

  if (node.nodeType !== 1) {
    return '';
  }

  const text = () => inlineOf(node);

  switch (node.tagName) {
    case 'BR':
      return '\n';
    case 'STRONG':
    case 'B':
      return wrap(text(), '**');
    case 'EM':
    case 'I':
      return wrap(text(), '*');
    case 'S':
    case 'DEL':
      return wrap(text(), '~~');
    case 'U':
      return wrap(text(), '__');
    case 'CODE':
      return quoteCode(node.textContent);
    case 'IMG':
      return node.getAttribute('alt') ?? '';
    case 'A': {
      const href = node.getAttribute('href') ?? '';
      const label = text();

      return !href || label === href || `https://${label}` === href ? label : `[${label}](${href})`;
    }
    default:
      return text();
  }
};

const indent = (text, first, others) =>
  text
    .split('\n')
    .map((line, index) => (index === 0 ? first : others) + line)
    .join('\n');

const toList = (list) => {
  const start = Number(list.getAttribute('start') ?? 1);

  return [...list.children]
    .map((item, index) => {
      const mark = list.tagName === 'OL' ? `${start + index}. ` : '- ';

      return indent(blocksOf(item, '\n'), mark, ' '.repeat(mark.length));
    })
    .join('\n');
};

const toBlock = (node) => {
  switch (node.tagName) {
    case 'H1':
    case 'H2':
    case 'H3':
    case 'H4':
    case 'H5':
    case 'H6':
      // there are three sizes
      return `${'#'.repeat(Math.min(3, Number(node.tagName[1])))} ${inlineOf(node)}`;
    case 'BLOCKQUOTE':
      return indent(blocksOf(node, '\n'), '> ', '> ');
    case 'PRE': {
      const code = node.textContent.replace(/\n$/, '');
      const language = node.querySelector('code')?.className.match(/language-(\S+)/)?.[1] ?? '';
      const fence = '`'.repeat(Math.max(3, longestRun(code) + 1));

      return `${fence}${language}\n${code}\n${fence}`;
    }
    case 'UL':
    case 'OL':
      return toList(node);
    case 'HR':
      return '---';
    default:
      return inlineOf(node);
  }
};

const isBlock = ({ tagName }) => /^(P|DIV|H[1-6]|BLOCKQUOTE|PRE|UL|OL|HR)$/.test(tagName ?? '');

// paragraphs of the text field are lines, one press of enter each
const blocksOf = (parent, separator) => {
  const nodes = [...parent.childNodes];

  if (!nodes.some(isBlock)) {
    return inlineOf(parent);
  }

  return nodes.map((node) => (isBlock(node) ? toBlock(node) : toInline(node))).join(separator);
};

export const elementToMarkdown = (element) => blocksOf(element, '\n').replace(/\s+$/, '');

export const toMarkdown = (html) =>
  elementToMarkdown(new DOMParser().parseFromString(html, 'text/html').body);

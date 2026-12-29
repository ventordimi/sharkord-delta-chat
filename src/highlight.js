// Colours for code in messages, taken over from the sharkord++ plugin (by Ventor).
//
// A small scanner: a list of [class, sticky regex, flag] rules per language, tried at every position. Unknown languages get a
// generic C-like / hash-comment rule set; a block without a language is left plain (as in Discord). Blocks over HL_MAX are not coloured.
const HL_MAX = 30000;
const hlWords = (s, flags = 'y') =>
  new RegExp(`\\b(?:${s.trim().split(/\s+/).join('|')})\\b`, flags);
const HL_NUM =
  /\b(?:0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)[a-zA-Z]{0,3}\b|\.\d+\b/y;
const HL_DQ = /"(?:\\[\s\S]|[^"\\\n])*"?/y;
const HL_SQ = /'(?:\\[\s\S]|[^'\\\n])*'?/y;
const HL_BT = /`(?:\\[\s\S]|[^`\\])*`?/y;
const HL_LC = /\/\/[^\n]*/y;
const HL_BC = /\/\*[\s\S]*?(?:\*\/|$)/y;
const HL_HASH = /#[^\n]*/y;
const HL_FN = /[A-Za-z_$][\w$]*(?=\s*\()/y;
const HL_TYPE = /[A-Z][A-Za-z0-9_]*\b/y;
const HL_ANNO = /@[A-Za-z_][\w.]*/y;
const HL_PY_STR =
  /[rRbBfFuU]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?)/y;

const HL_KW = {
  js: 'break case catch class const continue debugger default delete do else export extends finally for from function if import in instanceof let new of return static super switch this throw try typeof var void while with yield async await get set as',
  ts: 'interface type enum implements namespace declare abstract readonly private public protected keyof is infer satisfies override',
  py: 'and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case',
  java: 'abstract assert break case catch class continue default do else enum extends final finally for if implements import instanceof interface native new package private protected public return static strictfp super switch synchronized this throw throws transient try volatile while var record sealed permits non-sealed',
  kt: 'as break class continue do else for fun if in interface is object package return super this throw try typealias val var when while by catch constructor data enum finally import init inner lateinit open override private protected public sealed suspend companion internal abstract final const operator infix inline',
  cs: 'abstract as base break case catch checked class const continue default delegate do else enum event explicit extern finally fixed for foreach goto if implicit in interface internal is lock namespace new operator out override params private protected public readonly ref return sealed sizeof stackalloc static struct switch this throw try typeof unchecked unsafe using virtual volatile while var async await record init get set partial yield',
  c: 'auto break case const continue default do else enum extern for goto if inline register return sizeof static struct switch typedef union volatile while restrict',
  cpp: 'class namespace template typename public private protected virtual override new delete this using try catch throw operator constexpr nullptr final explicit friend mutable noexcept static_cast dynamic_cast reinterpret_cast const_cast decltype concept requires co_await co_return co_yield',
  go: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var',
  rs: 'as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait type unsafe use where while macro_rules',
  php: 'abstract and array as break case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile extends final finally fn for foreach function global if implements include include_once instanceof interface isset list namespace new or print private protected public require require_once return static switch throw trait try unset use var while xor yield match readonly',
  rb: 'alias and begin break case class def defined do else elsif end ensure for if in module next not or redo rescue retry return self super then undef unless until when while yield require require_relative attr_accessor attr_reader attr_writer puts',
  lua: 'and break do else elseif end for function goto if in local not or repeat return then until while',
  swift:
    'class deinit enum extension func import init inout let operator private protocol public static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch is rethrows throw throws try Self self super fileprivate internal open final lazy weak async await actor',
  dart: 'abstract as assert async await break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory final finally for Function get hide if implements import in interface is late library mixin new on operator part required rethrow return set show static super switch sync this throw try typedef var void while with yield',
  scala:
    'abstract case catch class def do else extends final finally for forSome if implicit import lazy match new object override package private protected return sealed super this throw trait try type val var while with yield given using enum export then',
  sh: 'if then else elif fi for while until do done case esac in function select time return exit break continue local export readonly declare unset shift trap',
  sql: 'select from where and or not insert into values update set delete create table alter drop index view join inner left right outer full cross on as group by order having limit offset union all distinct null is in like between exists case when then else end primary key foreign references default unique check constraint with returning begin commit rollback transaction database schema grant revoke asc desc add column if truncate replace using natural',
  docker:
    'FROM RUN CMD LABEL EXPOSE ENV ADD COPY ENTRYPOINT VOLUME USER WORKDIR ARG ONBUILD STOPSIGNAL HEALTHCHECK SHELL AS',
  generic:
    'if else elif for foreach while do switch case default break continue return function func fn def class struct enum interface import export from package namespace using include require let var const val new delete try catch except finally throw raise lambda yield async await public private protected static final abstract override then end begin loop in is not and or'
};
const HL_LIT = {
  js: 'true false null undefined NaN Infinity',
  py: 'True False None',
  java: 'true false null',
  cs: 'true false null',
  c: 'true false NULL nullptr',
  go: 'true false nil iota',
  rs: 'true false',
  php: 'true false null TRUE FALSE NULL',
  rb: 'true false nil',
  lua: 'true false nil',
  swift: 'true false nil',
  sh: 'true false',
  generic: 'true false null nil none None True False undefined'
};
const HL_TY = {
  js: 'console window document Math JSON Object Array String Number Boolean Promise Map Set WeakMap Symbol Error Date RegExp require module exports process Buffer globalThis',
  ts: 'any unknown never void number string boolean object bigint symbol',
  py: 'print len range int str float list dict set tuple bool open type isinstance enumerate zip map filter sorted sum min max abs self cls super object Exception bytes input',
  java: 'int long short byte char float double boolean void String Integer Long Double Boolean List Map Set Object System Math Optional Stream',
  kt: 'Int Long Short Byte Char Float Double Boolean Unit Any Nothing String List Map Set Array',
  cs: 'int long short byte char float double decimal bool void string object dynamic Task List Dictionary Console',
  c: 'char double float int long short signed unsigned void bool size_t FILE uint8_t uint16_t uint32_t uint64_t int8_t int16_t int32_t int64_t std string vector map set cout cin endl',
  go: 'int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 uintptr float32 float64 complex64 complex128 string bool byte rune error any',
  rs: 'i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str String Vec Option Result Box Rc Arc HashMap HashSet Some None Ok Err',
  swift: 'Int Double Float Bool String Character Array Dictionary Set Optional Void Any AnyObject',
  sh: 'echo cd ls cat grep sed awk cp mv rm mkdir chmod chown sudo apt yum npm git docker curl wget kill ps source alias printf read test pwd touch tar ssh scp find sort head tail xargs make pip python node',
  sql: 'int integer varchar text boolean date timestamp serial bigint decimal float char count sum avg min max now coalesce'
};

const hlRe = (words, ci) => hlWords(words, ci ? 'iy' : 'y');

const hlCLike = (lang, o = {}) => {
  const kw = [HL_KW[lang] || '', o.kw || ''].join(' ');
  const rules = [];
  if (o.hash) rules.push(['com', HL_HASH]);
  if (o.dashes) rules.push(['com', /--(?:\[\[[\s\S]*?(?:\]\]|$)|[^\n]*)/y]);
  if (!o.noSlash) rules.push(['com', HL_LC], ['com', HL_BC]);
  if (o.dashesSql) rules.push(['com', /--[^\n]*/y], ['com', HL_BC]);
  if (o.pre) rules.push(['kw', /#\s*[a-z]+\b/y, 'bol']);
  if (o.php) rules.push(['kw', /<\?(?:php|=)?|\?>/y], ['var', /\$[A-Za-z_]\w*/y]);
  if (o.shVars) rules.push(['var', /\$(?:\{[^}\n]*\}|[A-Za-z_]\w*|[0-9@#?*$!-])/y]);
  rules.push(['str', o.pyStr ? HL_PY_STR : HL_DQ]);
  if (o.rust) rules.push(['str', /'(?:\\[\s\S][^'\n]*|[^'\\\n])'/y], ['ty', /'[A-Za-z_]\w*/y]);
  else if (!o.noSq) rules.push(['str', HL_SQ]);
  if (o.bt) rules.push(['str', HL_BT]);
  rules.push(['num', HL_NUM]);
  if (o.anno) rules.push(['an', HL_ANNO]);
  if (o.ruby) rules.push(['var', /@{1,2}[A-Za-z_]\w*/y], ['lit', /:[A-Za-z_]\w*[?!]?/y]);
  if (o.flags) rules.push(['attr', /--?[A-Za-z][\w-]*/y, 'ws']);
  if (kw.trim()) rules.push(['kw', hlRe(kw, o.ci)]);
  if (HL_LIT[o.lit || lang]) rules.push(['lit', hlRe(HL_LIT[o.lit || lang], o.ci)]);
  const ty = [HL_TY[lang] || '', o.ty || ''].join(' ');
  if (ty.trim()) rules.push(['ty', hlRe(ty, o.ci)]);
  if (o.macro) rules.push(['fn', /[A-Za-z_]\w*!/y]);
  rules.push(['fn', HL_FN]);
  if (!o.noCaps) rules.push(['ty', HL_TYPE]);
  return rules;
};

const HL_JSON = [
  ['prop', /"(?:\\[\s\S]|[^"\\\n])*"(?=\s*:)/y],
  ['str', HL_DQ],
  ['com', HL_LC],
  ['com', HL_BC],
  ['num', /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/y],
  ['lit', hlWords('true false null')]
];

const HL_YAML = [
  ['com', /#[^\n]*/y, 'ws'],
  ['kw', /(?:---|\.\.\.)(?=\s|$)/y, 'bol'],
  [
    'prop',
    /(?:"[^"\n]*"|'[^'\n]*'|[^\s#:'"\-\[\]{},&*!|>%@`][^:#\n]*?)(?=[ \t]*:(?:[ \t]|$))/y,
    'key'
  ],
  ['str', HL_DQ],
  ['str', HL_SQ],
  ['var', /[&*][\w-]+/y],
  ['ty', /![\w!<>:./-]*/y],
  ['kw', /[|>][+-]?\d?(?=[ \t]*(?:#.*)?$)/y, 'eol'],
  ['lit', /\b(?:true|false|null|yes|no|on|off|True|False|Null|~)\b/y],
  ['num', /[+-]?(?:0x[\da-fA-F]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)(?=\s|$|[,\]}])/y]
];

const HL_INI = [
  ['com', /[#;][^\n]*/y, 'bol'],
  ['ty', /\[[^\]\n]+\]/y, 'bol'],
  ['prop', /[\w.\-"']+(?=[ \t]*[=:])/y],
  ['str', HL_DQ],
  ['str', HL_SQ],
  ['num', HL_NUM],
  ['lit', hlWords('true false yes no on off null', 'iy')]
];

const HL_CSS = [
  ['com', HL_BC],
  ['str', HL_DQ],
  ['str', HL_SQ],
  ['kw', /@[A-Za-z-]+/y],
  ['num', /#[0-9a-fA-F]{3,8}\b/y],
  ['num', /-?(?:\d+\.?\d*|\.\d+)[a-zA-Z%]{0,4}(?![\w-])/y],
  ['prop', /-{0,2}[a-zA-Z][\w-]*(?=\s*:(?!:))/y],
  ['kw', /!important\b/y],
  ['ty', /[.#][A-Za-z_][\w-]*/y],
  ['fn', /[A-Za-z_-][\w-]*(?=\()/y]
];

const HL_TAG_INNER = [
  ['tag', /<\/?[\w:.-]+/y],
  ['attr', /[\w:.@-]+(?=\s*=)/y],
  ['str', HL_DQ],
  ['str', HL_SQ],
  ['tag', /\/?>/y]
];
const HL_XML = [
  ['com', /<!--[\s\S]*?(?:-->|$)/y],
  ['kw', /<![A-Za-z][^>]*>|<\?[\s\S]*?(?:\?>|$)/y],
  ['tag', /<\/?[A-Za-z][^>]*>?/y, '', HL_TAG_INNER],
  ['lit', /&#?\w+;/y]
];

const HL_MD = [
  ['kw', /#{1,6} [^\n]*/y, 'bol'],
  ['com', />[^\n]*/y, 'bol'],
  ['str', /`[^`\n]+`/y],
  ['var', /\*\*[^*\n]+\*\*|__[^_\n]+__/y],
  ['fn', /\[[^\]\n]*\]\([^)\n]*\)/y],
  ['kw', /(?:[-*+]|\d+\.)(?= )/y, 'bol']
];

const HL_ALIAS = {
  py: 'py',
  python: 'py',
  python3: 'py',
  py3: 'py',
  pyw: 'py',
  gyp: 'py',
  js: 'js',
  javascript: 'js',
  mjs: 'js',
  cjs: 'js',
  node: 'js',
  jsx: 'jsx',
  ts: 'ts',
  typescript: 'ts',
  tsx: 'ts',
  json: 'json',
  jsonc: 'json',
  json5: 'json',
  jsonl: 'json',
  java: 'java',
  kt: 'kt',
  kotlin: 'kt',
  kts: 'kt',
  cs: 'cs',
  csharp: 'cs',
  'c#': 'cs',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  'c++': 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  hh: 'cpp',
  ino: 'cpp',
  go: 'go',
  golang: 'go',
  rs: 'rs',
  rust: 'rs',
  php: 'php',
  rb: 'rb',
  ruby: 'rb',
  lua: 'lua',
  swift: 'swift',
  dart: 'dart',
  scala: 'scala',
  sc: 'scala',
  sh: 'sh',
  bash: 'sh',
  zsh: 'sh',
  shell: 'sh',
  console: 'sh',
  fish: 'sh',
  ps1: 'ps',
  powershell: 'ps',
  pwsh: 'ps',
  bat: 'bat',
  cmd: 'bat',
  sql: 'sql',
  mysql: 'sql',
  pgsql: 'sql',
  postgres: 'sql',
  postgresql: 'sql',
  sqlite: 'sql',
  plsql: 'sql',
  yml: 'yaml',
  yaml: 'yaml',
  toml: 'ini',
  ini: 'ini',
  properties: 'ini',
  conf: 'ini',
  cfg: 'ini',
  env: 'ini',
  dotenv: 'ini',
  html: 'xml',
  htm: 'xml',
  xml: 'xml',
  svg: 'xml',
  xhtml: 'xml',
  xaml: 'xml',
  vue: 'xml',
  mxml: 'xml',
  css: 'css',
  scss: 'css',
  less: 'css',
  sass: 'css',
  md: 'md',
  markdown: 'md',
  diff: 'diff',
  patch: 'diff',
  dockerfile: 'docker',
  docker: 'docker',
  makefile: 'sh',
  make: 'sh',
  mk: 'sh'
};

const hlRulesFor = (alias) => {
  switch (alias) {
    case 'py':
      return hlCLike('py', { noSlash: true, hash: true, pyStr: true, anno: true, lit: 'py' });
    case 'js':
    case 'jsx':
      return hlCLike('js', { bt: true, lit: 'js' });
    case 'ts':
      return hlCLike('js', { bt: true, anno: true, kw: HL_KW.ts, ty: HL_TY.ts, lit: 'js' });
    case 'java':
      return hlCLike('java', { anno: true });
    case 'kt':
      return hlCLike('kt', { anno: true, bt: true, lit: 'java', ty: HL_TY.kt });
    case 'cs':
      return hlCLike('cs', { pre: true });
    case 'c':
      return hlCLike('c', { pre: true });
    case 'cpp':
      return hlCLike('c', { pre: true, kw: HL_KW.cpp });
    case 'go':
      return hlCLike('go', { bt: true, noSq: true, noCaps: true, lit: 'go' }).concat([
        ['ty', HL_TYPE]
      ]);
    case 'rs':
      return hlCLike('rs', { rust: true, macro: true, anno: false });
    case 'php':
      return hlCLike('php', { hash: true, php: true, lit: 'php' });
    case 'rb':
      return hlCLike('rb', { noSlash: true, hash: true, ruby: true, lit: 'rb' });
    case 'lua':
      return hlCLike('lua', { noSlash: true, dashes: true, lit: 'lua', noCaps: true });
    case 'swift':
      return hlCLike('swift', { anno: true });
    case 'dart':
      return hlCLike('dart', { anno: true, lit: 'java' });
    case 'scala':
      return hlCLike('scala', { anno: true, lit: 'java' });
    case 'sh':
      return hlCLike('sh', {
        noSlash: true,
        hash: true,
        shVars: true,
        flags: true,
        bt: true,
        lit: 'sh',
        noCaps: true
      });
    case 'ps':
      return hlCLike('sh', {
        noSlash: true,
        hash: true,
        shVars: true,
        flags: true,
        ci: true,
        lit: 'sh',
        noCaps: true,
        kw: 'param foreach function begin process end switch trap try catch finally'
      });
    case 'bat':
      return hlCLike('sh', {
        noSlash: true,
        shVars: true,
        ci: true,
        noCaps: true,
        kw: 'echo set if else for in do goto call exit rem not exist errorlevel setlocal endlocal pause'
      }).concat([['com', /(?:rem\b|::)[^\n]*/iy]]);
    case 'sql':
      return hlCLike('sql', {
        noSlash: true,
        dashesSql: true,
        ci: true,
        noCaps: true,
        lit: 'generic',
        noSq: false
      });
    case 'docker':
      return hlCLike('docker', {
        noSlash: true,
        hash: true,
        shVars: true,
        flags: true,
        noCaps: true,
        lit: 'sh'
      });
    case 'json':
      return HL_JSON;
    case 'yaml':
      return HL_YAML;
    case 'ini':
      return HL_INI;
    case 'css':
      return HL_CSS.concat([['com', HL_LC]]);
    case 'xml':
      return HL_XML;
    case 'md':
      return HL_MD;
    default:
      return hlCLike('generic', { hash: true, bt: true, anno: true, lit: 'generic' });
  }
};

const hlCache = new Map();
const hlGetRules = (alias) => {
  let r = hlCache.get(alias);
  if (!r) {
    r = hlRulesFor(alias);
    hlCache.set(alias, r);
  }
  return r;
};

const hlFlagOk = (flag, src, i) => {
  if (!flag) return true;
  let j = i;
  while (j > 0 && src[j - 1] !== '\n') j--;
  const head = src.slice(j, i);
  if (flag === 'bol') return /^[ \t]*$/.test(head);
  if (flag === 'key') return /^[ \t]*(?:-[ \t]+)*$/.test(head);
  if (flag === 'ws') return i === 0 || /\s/.test(src[i - 1]);
  if (flag === 'eol') return true;
  return true;
};

// -> [[class, text], ...]
const hlScan = (src, rules) => {
  const out = [];
  const push = (cls, text) => {
    const last = out[out.length - 1];
    if (last && last[0] === cls) last[1] += text;
    else out.push([cls, text]);
  };
  const word = /[\w$]+/y;
  let i = 0;
  while (i < src.length) {
    let hit = null;
    for (const r of rules) {
      if (r[2] && !hlFlagOk(r[2], src, i)) continue;
      const re = r[1];
      re.lastIndex = i;
      const m = re.exec(src);
      if (m && m[0].length) {
        hit = { cls: r[0], text: m[0], inner: r[3] };
        break;
      }
    }
    if (hit) {
      if (hit.inner) for (const p of hlScan(hit.text, hit.inner)) push(p[0], p[1]);
      else push(hit.cls, hit.text);
      i += hit.text.length;
    } else {
      word.lastIndex = i;
      const m = word.exec(src);
      const len = m ? m[0].length : 1;
      push('', src.substr(i, len));
      i += len;
    }
  }
  return out;
};

const hlDiff = (src) =>
  src.split('\n').map((line, n, all) => {
    let cls = '';
    if (/^(?:\+\+\+|---) /.test(line) || /^(?:diff|index) /.test(line)) cls = 'kw';
    else if (line.startsWith('@@')) cls = 'fn';
    else if (line.startsWith('+')) cls = 'add';
    else if (line.startsWith('-')) cls = 'del';
    return [cls, line + (n < all.length - 1 ? '\n' : '')];
  });

const PLAIN = /^(?:text|txt|plain|plaintext|none|ansi|log|output|raw)$/;

// [[kind, text], …], or null for what stays as it is
export const highlight = (source, language) => {
  const key = language.toLowerCase();

  if (!key || PLAIN.test(key) || source.length > HL_MAX) {
    return null;
  }

  const alias = Object.hasOwn(HL_ALIAS, key) ? HL_ALIAS[key] : 'generic';

  return alias === 'diff' ? hlDiff(source) : hlScan(source, hlGetRules(alias));
};

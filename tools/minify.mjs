/**
 * MIRANIMA — tiny CSS/JS minifiers (development tool, used by tools/build.mjs).
 *
 * No new dependency: the site's styles and scripts are small, and a conservative
 * minifier is enough. The sources (styles/*.css, *.js) stay readable; build.mjs
 * writes the minified copies (*.min.css, *.min.js) that the pages actually load.
 *
 * CSS: block comments are removed, runs of whitespace collapse to one space, and
 * spaces around { } ; , > ~ and after : are removed. Strings are copied
 * verbatim, so `content: ""` and `font-variation-settings: "opsz" 40` survive.
 * Spaces inside calc()/clamp()/min()/max() (around + and -) are kept: they are
 * required by CSS, so + is deliberately NOT in the punctuation set below —
 * a selector combinator keeps its spaces instead, which is always valid.
 *
 * JS: comments are removed and each line is trimmed; newlines are kept, so
 * automatic semicolon insertion behaves exactly as in the source. The scanner
 * understands ' " ` strings (with escapes and ${} interpolation kept as part
 * of the template literal) and never mistakes // inside a string — e.g. the
 * https:// URLs in site.config.js — for a comment. It does not try to parse
 * regex literals: none of the site's scripts uses one (checked when this tool
 * was added; re-check before relying on it for a file that does).
 */
export function minifyCSS(source) {
  /* Pull strings out first so the punctuation cleanup can never touch them. */
  const strings = [];
  let s = '';
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '"' || c === "'") {
      const start = i;
      i++;
      while (i < source.length && source[i] !== c) {
        if (source[i] === '\\') i++;
        i++;
      }
      strings.push(source.slice(start, i + 1));
      s += `\u0000${strings.length - 1}\u0000`;
      continue;
    }
    if (c === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end === -1 ? source.length - 1 : end + 1;
      continue;
    }
    s += c;
  }
  s = s
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,>~])\s*/g, '$1')
    .replace(/:\s+/g, ':')
    .replace(/;}/g, '}')
    .trim();
  return s.replace(/\u0000(\d+)\u0000/g, (_, n) => strings[Number(n)]);
}

export function minifyJS(source) {
  let out = '';
  let i = 0;
  const n = source.length;
  while (i < n) {
    const c = source[i];
    if (c === '"' || c === "'" || c === '`') {
      /* String or template literal: copy verbatim, honouring escapes. */
      const quote = c;
      out += c;
      i++;
      let depth = 0; // ${ } nesting inside a template literal
      while (i < n) {
        const ch = source[i];
        out += ch;
        if (ch === '\\') {
          if (i + 1 < n) { out += source[i + 1]; i += 2; continue; }
        } else if (quote === '`' && ch === '$' && source[i + 1] === '{') {
          out += source[i + 1];
          i += 2;
          depth++;
          continue;
        } else if (quote === '`' && depth > 0 && ch === '}') {
          depth--;
        } else if (depth === 0 && ch === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (c === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end === -1 ? n : end + 2;
      continue;
    }
    if (c === '/' && source[i + 1] === '/') {
      const end = source.indexOf('\n', i + 2);
      i = end === -1 ? n : end; // keep the newline: it ends the statement
      continue;
    }
    out += c;
    i++;
  }
  /* Trim each line and drop blank lines. Newlines stay, so ASI is unchanged. */
  return out.split('\n').map((line) => line.trim()).filter(Boolean).join('\n') + '\n';
}

const entities: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…",
  mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
  copy: "©", reg: "®", trade: "™", laquo: "«", raquo: "»", times: "×", divide: "÷",
};

function decodeEntities(value: string): string {
  let output = "";
  let cursor = 0;
  while (cursor < value.length) {
    const amp = value.indexOf("&", cursor);
    if (amp < 0) { output += value.slice(cursor); break; }
    output += value.slice(cursor, amp);
    const semicolon = value.indexOf(";", amp + 1);
    if (semicolon < 0 || semicolon - amp > 32) { output += "&"; cursor = amp + 1; continue; }
    const entity = value.slice(amp + 1, semicolon);
    if (Object.hasOwn(entities, entity)) output += entities[entity];
    else if (/^#(?:x[0-9A-Fa-f]+|[0-9]+)$/.test(entity)) {
      const hex = entity[1].toLowerCase() === "x";
      const point = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      output += point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : "�";
    } else output += value.slice(amp, semicolon + 1);
    cursor = semicolon + 1;
  }
  return output;
}

type HtmlTag = { name: string; attributes: Record<string, string>; closing: boolean; selfClosing: boolean; end: number };

function readTag(input: string, start: number): HtmlTag | null {
  let cursor = start + 1;
  let closing = false;
  if (input[cursor] === "/") { closing = true; cursor++; }
  while (/\s/.test(input[cursor] || "")) cursor++;
  const nameStart = cursor;
  while (/[A-Za-z0-9]/.test(input[cursor] || "")) cursor++;
  if (cursor === nameStart) return null;
  const name = input.slice(nameStart, cursor).toLowerCase();
  const attributes: Record<string, string> = {};
  let selfClosing = false;
  while (cursor < input.length) {
    while (/\s/.test(input[cursor] || "")) cursor++;
    if (input[cursor] === ">") return { name, attributes, closing, selfClosing, end: cursor + 1 };
    if (input[cursor] === "/" && input[cursor + 1] === ">") { selfClosing = true; return { name, attributes, closing, selfClosing, end: cursor + 2 }; }
    if (closing) { cursor++; continue; }
    const attributeStart = cursor;
    while (/[A-Za-z0-9_:@.-]/.test(input[cursor] || "")) cursor++;
    if (cursor === attributeStart) { cursor++; continue; }
    const attributeName = input.slice(attributeStart, cursor).toLowerCase();
    while (/\s/.test(input[cursor] || "")) cursor++;
    let value = "";
    if (input[cursor] === "=") {
      cursor++;
      while (/\s/.test(input[cursor] || "")) cursor++;
      const quote = input[cursor];
      if (quote === '"' || quote === "'") {
        cursor++;
        const end = input.indexOf(quote, cursor);
        if (end < 0) return null;
        value = input.slice(cursor, end);
        cursor = end + 1;
      } else {
        const valueStart = cursor;
        while (cursor < input.length && !/[\s>]/.test(input[cursor])) cursor++;
        value = input.slice(valueStart, cursor);
      }
    }
    if (!Object.hasOwn(attributes, attributeName)) attributes[attributeName] = decodeEntities(value);
  }
  return null;
}

function safeUrl(value: string | undefined, link = false): string {
  const url = value?.trim().replace(/[\u0000-\u0020]+/g, " ") || "";
  if (!url) return "";
  if (/^(?:https?:)?\/\//i.test(url) || url.startsWith("/") || url.startsWith("#")) return url;
  if (link && /^mailto:/i.test(url)) return url;
  if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(url)) return "";
  return url;
}

function destination(value: string): string {
  return `<${value.replace(/</g, "%3C").replace(/>/g, "%3E")}>`;
}

function markdownText(value: string): string {
  return decodeEntities(value).replace(/\\/g, "\\\\").replace(/</g, "\\<").replace(/>/g, "\\>").replace(/([`*_[\]])/g, "\\$1").replace(/~~/g, "\\~\\~");
}

function label(value: string | undefined): string {
  return decodeEntities(value || "").replace(/\s+/g, " ").replace(/([\[\]])/g, "\\$1").trim();
}

/** 将导出的常见 HTML 转为可渲染的 Markdown；不保留原始 HTML、脚本或事件属性。 */
export function htmlToMarkdown(input: string): string {
  if (!input) return "";
  let cursor = 0;
  const lowerInput = input.toLowerCase();
  let output = "";
  let preformatted = 0;
  const links: string[] = [];
  const lists: { ordered: boolean; next: number }[] = [];
  const block = () => {
    output = output.replace(/[ \t]+$/g, "");
    if (!output) return;
    output = output.replace(/\n*$/g, "") + "\n\n";
  };
  const line = () => {
    if (output && !output.endsWith("\n")) output += "\n";
  };

  while (cursor < input.length) {
    const lt = input.indexOf("<", cursor);
    if (lt < 0) {
      const text = input.slice(cursor);
      output += preformatted ? decodeEntities(text) : markdownText(text).replace(/\s+/g, " ");
      break;
    }
    const text = input.slice(cursor, lt);
    output += preformatted ? decodeEntities(text) : markdownText(text).replace(/\s+/g, " ");
    cursor = lt;
    if (input.startsWith("<!--", cursor)) {
      const end = input.indexOf("-->", cursor + 4);
      cursor = end < 0 ? input.length : end + 3;
      continue;
    }
    if (input.startsWith("<!", cursor) || input.startsWith("<?", cursor)) {
      const end = input.indexOf(">", cursor + 2);
      cursor = end < 0 ? input.length : end + 1;
      continue;
    }
    const tag = readTag(input, cursor);
    if (!tag) { output += preformatted ? "<" : "\\<"; cursor++; continue; }
    cursor = tag.end;
    const name = tag.name;

    if (!tag.closing && ["script", "style"].includes(name)) {
      const close = lowerInput.indexOf(`</${name}`, cursor);
      if (close < 0) { cursor = input.length; break; }
      const end = input.indexOf(">", close + name.length + 2);
      cursor = end < 0 ? input.length : end + 1;
      continue;
    }
    if (["script", "style"].includes(name)) continue;
    if (preformatted && name !== "pre") continue;

    if (name === "pre") {
      if (tag.closing) {
        if (preformatted) { output += "\n```\n\n"; preformatted--; }
      } else {
        block(); output += "```\n"; preformatted++;
      }
      continue;
    }
    if (preformatted) continue;

    if (name === "br") { output += "  \n"; continue; }
    if (name === "hr") { block(); output += "---\n\n"; continue; }
    if (/^h[1-6]$/.test(name)) {
      if (tag.closing) block();
      else { block(); output += `${"#".repeat(Number(name[1]))} `; }
      continue;
    }
    if (["p", "div", "section", "article", "header", "footer", "figure", "figcaption", "aside", "main", "table", "blockquote"].includes(name)) {
      if (name === "p" && !tag.closing && output.endsWith("> ")) continue;
      if (name === "blockquote" && !tag.closing) { block(); output += "> "; } else block();
      continue;
    }
    if (["strong", "b", "em", "i", "del", "s", "strike", "code"].includes(name)) {
      const marker = ["strong", "b"].includes(name) ? "**" : ["em", "i"].includes(name) ? "*" : ["del", "s", "strike"].includes(name) ? "~~" : "`";
      output += marker;
      continue;
    }
    if (name === "a") {
      if (tag.closing) {
        const href = links.pop();
        if (href) output += `](${destination(href)})`;
      } else {
        const href = safeUrl(tag.attributes.href, true);
        links.push(href);
        if (href) output += "[";
      }
      continue;
    }
    if (name === "img") {
      const src = safeUrl(tag.attributes.src);
      if (src) output += `![${label(tag.attributes.alt)}](${destination(src)})`;
      continue;
    }
    if (name === "ul" || name === "ol") {
      if (tag.closing) {
        const index = lists.map((list) => list.ordered).lastIndexOf(name === "ol");
        if (index >= 0) lists.splice(index, 1);
        line();
      } else {
        line();
        lists.push({ ordered: name === "ol", next: 1 });
      }
      continue;
    }
    if (name === "li") {
      if (tag.closing) { line(); continue; }
      line();
      const list = lists[lists.length - 1];
      const depth = Math.max(0, lists.length - 1);
      output += `${"  ".repeat(depth)}${list?.ordered ? `${list.next++}.` : "-"} `;
      continue;
    }
    if (name === "tr") { line(); continue; }
    if (name === "td" || name === "th") {
      if (!tag.closing && output && !output.endsWith("\n")) output += " | ";
      continue;
    }
  }
  return output
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

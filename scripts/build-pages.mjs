import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const DOCS_DIR = path.join(ROOT_DIR, "docs");
const NOTES_DIR = path.join(ROOT_DIR, "notes");
const NOTES_SCREENSHOTS_DIR = path.join(NOTES_DIR, "screenshots");
const NOTES_ARTIFACTS_DIR = path.join(NOTES_DIR, "artifacts");
const SITE_DIR = path.join(ROOT_DIR, "_site");
const FORK_BLOB_BASE = "https://github.com/domesticmouse/agentsview/blob/main/";
const PAGES_BASE = "https://domesticmouse.github.io/agentsview-tutorial/";

function artifactSlug(filename) {
  return filename
    .replace(/\.md$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function relativeRouteHref(fromUrlDir, targetUrlPath, fragment = "") {
  const relative = path.posix.relative(fromUrlDir, targetUrlPath);
  const base = relative ? `${relative}/` : "./";
  return `${base}${fragment}`;
}

function relativeFileHref(fromUrlDir, targetFilePath, fragment = "") {
  const relative = path.posix.relative(fromUrlDir, targetFilePath);
  return `${relative}${fragment}`;
}

const ALERT_TYPES = new Set(["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]);

const ALERT_LABELS = {
  NOTE: "Note",
  TIP: "Tip",
  IMPORTANT: "Important",
  WARNING: "Warning",
  CAUTION: "Caution",
};

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttr(text) {
  return escapeHtml(text);
}

function slugifyHeading(rawText, slugCounts) {
  const plain = rawText
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_~]/g, "")
    .trim()
    .toLowerCase();

  let base = plain
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (!base) {
    base = "section";
  }

  const seen = slugCounts.get(base) ?? 0;
  slugCounts.set(base, seen + 1);
  return seen === 0 ? base : `${base}-${seen}`;
}

function rewriteHref(rawHref, sourcePage) {
  if (!rawHref || rawHref.startsWith("#")) {
    return rawHref;
  }

  if (sourcePage.isArtifact && rawHref.startsWith("file://")) {
    const match = rawHref.match(/^file:\/\/\/.*?\/agentsview\/([^#]+)(#.*)?$/);
    if (match) {
      return `${FORK_BLOB_BASE}${match[1]}${match[2] ?? ""}`;
    }
  }

  if (rawHref.startsWith(PAGES_BASE)) {
    const rest = rawHref.slice(PAGES_BASE.length);
    const hashIdx = rest.indexOf("#");
    const routePath = hashIdx >= 0 ? rest.slice(0, hashIdx) : rest;
    const fragment = hashIdx >= 0 ? rest.slice(hashIdx) : "";
    const trimmed = routePath.replace(/^\/+|\/+$/g, "");
    const normalizedRoute = trimmed ? `/${trimmed}/` : "/";
    return relativeRouteHref(sourcePage.urlDir, normalizedRoute, fragment);
  }

  if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(rawHref)) {
    return rawHref;
  }

  const hashIdx = rawHref.indexOf("#");
  const pathPart = hashIdx >= 0 ? rawHref.slice(0, hashIdx) : rawHref;
  const fragment = hashIdx >= 0 ? rawHref.slice(hashIdx) : "";

  if (!pathPart) {
    return fragment;
  }

  const sourceDir = path.posix.dirname(sourcePage.relSource);
  const resolvedSource = path.posix.normalize(path.posix.join(sourceDir, pathPart));

  if (resolvedSource === "README.md") {
    return relativeRouteHref(sourcePage.urlDir, "/", fragment);
  }

  if (resolvedSource.startsWith("docs/") && resolvedSource.endsWith(".md")) {
    const slug = resolvedSource.slice("docs/".length, -".md".length);
    return relativeRouteHref(sourcePage.urlDir, `/${slug}/`, fragment);
  }

  if (resolvedSource.startsWith("notes/screenshots/")) {
    const assetName = resolvedSource.slice("notes/screenshots/".length);
    return relativeFileHref(sourcePage.urlDir, `/screenshots/${assetName}`, fragment);
  }

  if (resolvedSource.startsWith("notes/artifacts/") && resolvedSource.endsWith(".md")) {
    const artifactName = resolvedSource.slice("notes/artifacts/".length);
    return relativeRouteHref(
      sourcePage.urlDir,
      `/artifacts/${artifactSlug(artifactName)}/`,
      fragment
    );
  }

  if (sourcePage.isArtifact) {
    const repoRelPath = path.posix.normalize(path.posix.join("docs/designs", pathPart));
    if (!repoRelPath.startsWith("..")) {
      return `${FORK_BLOB_BASE}${repoRelPath}${fragment}`;
    }
  }

  return rawHref;
}

function renderInline(text, sourcePage, sharedPlaceholders = null) {
  const isRoot = sharedPlaceholders === null;
  const placeholders = sharedPlaceholders ?? [];
  const stash = (html) => {
    const idx = placeholders.length;
    placeholders.push(html);
    return `\u0000PH${idx}\u0000`;
  };

  let out = String(text);

  // Code spans first so markers inside backticks stay literal.
  out = out.replace(/(`+)([\s\S]*?)\1/g, (_, _ticks, code) => {
    const trimmed =
      code.length >= 2 && code.startsWith(" ") && code.endsWith(" ")
        ? code.slice(1, -1)
        : code;
    return stash(`<code>${escapeHtml(trimmed)}</code>`);
  });

  // Escaped punctuation
  out = out.replace(/\\([\\`*_{}[\]()#+\-.!|>])/g, (_, ch) =>
    stash(escapeHtml(ch))
  );

  // Inline Markdown images ![alt](href)
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+(?:\s+"[^"]*")?)\)/g, (_, alt, rawTarget) => {
    const spaceIdx = rawTarget.search(/\s+"/);
    const rawHref = spaceIdx >= 0 ? rawTarget.slice(0, spaceIdx) : rawTarget;
    const title =
      spaceIdx >= 0 ? rawTarget.slice(spaceIdx).trim().slice(1, -1) : "";
    const src = rewriteHref(rawHref, sourcePage);
    const titleAttr = title ? ` title="${escapeAttr(title)}"` : "";
    return stash(
      `<img src="${escapeAttr(src)}" alt="${escapeAttr(alt)}"${titleAttr} loading="lazy">`
    );
  });

  // Markdown links [label](href)
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+(?:\s+"[^"]*")?)\)/g, (_, label, rawTarget) => {
    const spaceIdx = rawTarget.search(/\s+"/);
    const rawHref = spaceIdx >= 0 ? rawTarget.slice(0, spaceIdx) : rawTarget;
    const title =
      spaceIdx >= 0 ? rawTarget.slice(spaceIdx).trim().slice(1, -1) : "";
    const href = rewriteHref(rawHref, sourcePage);
    const isExternal = /^https?:\/\//i.test(href);
    const relAttr = isExternal ? ' rel="noopener noreferrer"' : "";
    const titleAttr = title ? ` title="${escapeAttr(title)}"` : "";
    return stash(
      `<a href="${escapeAttr(href)}"${titleAttr}${relAttr}>${renderInline(label, sourcePage, placeholders)}</a>`
    );
  });

  // Bare autolinks <https://...>
  out = out.replace(/<(https?:\/\/[^>\s]+)>/g, (_, url) =>
    stash(
      `<a href="${escapeAttr(url)}" rel="noopener noreferrer">${escapeHtml(url)}</a>`
    )
  );

  out = escapeHtml(out);

  // Bold and italic
  out = out.replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, "$1<em>$2</em>");

  // Restore placeholders only at the root call so nested link labels preserve outer code spans.
  if (isRoot) {
    let prev;
    do {
      prev = out;
      out = out.replace(/\u0000PH(\d+)\u0000/g, (_, idx) => {
        const value = placeholders[Number(idx)];
        if (value === undefined) {
          throw new Error(`Missing inline placeholder ${idx}`);
        }
        return value;
      });
    } while (out !== prev);
  }

  return out;
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);

  const cells = [];
  let cur = "";
  let inCode = false;
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === "\\" && i + 1 < trimmed.length) {
      cur += ch + trimmed[i + 1];
      i += 1;
      continue;
    }
    if (ch === "`") {
      inCode = !inCode;
      cur += ch;
      continue;
    }
    if (ch === "|" && !inCode) {
      cells.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function parseTableAlignments(separatorLine) {
  const cells = splitTableRow(separatorLine);
  if (cells.length === 0) return null;
  const alignments = [];
  for (const cell of cells) {
    if (!/^:?-{3,}:?$/.test(cell)) return null;
    if (cell.startsWith(":") && cell.endsWith(":")) alignments.push("center");
    else if (cell.endsWith(":")) alignments.push("right");
    else if (cell.startsWith(":")) alignments.push("left");
    else alignments.push("");
  }
  return alignments;
}

function isHorizontalRule(line) {
  return /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line);
}

function matchListLine(line) {
  const ul = line.match(/^(\s*)([-*+]\s+)(.*)$/);
  if (ul) {
    return {
      indent: ul[1].length,
      contentIndent: ul[1].length + ul[2].length,
      ordered: false,
      start: 1,
      content: ul[3],
    };
  }
  const ol = line.match(/^(\s*)((\d+)\.\s+)(.*)$/);
  if (ol) {
    return {
      indent: ol[1].length,
      contentIndent: ol[1].length + ol[2].length,
      ordered: true,
      start: Number(ol[3]),
      content: ol[4],
    };
  }
  return null;
}

function isBlockStart(lines, idx) {
  const line = lines[idx];
  if (!line.trim()) return true;
  if (/^\s{0,3}```/.test(line)) return true;
  if (/^\s{0,3}#{1,6}\s+/.test(line)) return true;
  if (/^\s{0,3}>/.test(line)) return true;
  if (isHorizontalRule(line)) return true;
  if (/^\s{0,3}!\[[^\]]*\]\([^)\s]+(?:\s+"[^"]*")?\)\s*$/.test(line)) return true;
  if (matchListLine(line)) return true;
  if (
    line.includes("|") &&
    idx + 1 < lines.length &&
    parseTableAlignments(lines[idx + 1])
  ) {
    return true;
  }
  return false;
}

function parseBlocks(markdown, sourcePage, state) {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Fenced code blocks & Mermaid diagrams
    const fenceMatch = line.match(/^(\s{0,3})```([^\s`]*)(?:\s+(.*))?$/);
    if (fenceMatch) {
      const lang = (fenceMatch[2] || "").toLowerCase();
      const codeLines = [];
      i += 1;
      while (i < lines.length && !/^\s{0,3}```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;

      const rawCode = codeLines.join("\n");
      if (lang === "mermaid") {
        state.mermaidCount += 1;
        blocks.push(`<div class="mermaid">${escapeHtml(rawCode)}</div>`);
      } else {
        const langLabel = lang ? lang : "text";
        blocks.push(
          `<div class="code-block">` +
            `<div class="code-toolbar">` +
            `<span class="code-lang">${escapeHtml(langLabel)}</span>` +
            `<button type="button" class="copy-button" aria-label="Copy ${escapeAttr(langLabel)} snippet">Copy</button>` +
            `</div>` +
            `<pre><code class="language-${escapeAttr(langLabel)}">${escapeHtml(rawCode)}</code></pre>` +
            `</div>`
        );
      }
      continue;
    }

    // ATX Headings
    const headingMatch = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const rawText = headingMatch[2];
      const id = slugifyHeading(rawText, state.slugCounts);
      state.headingIds.add(id);

      if (level === 1 && !state.title) {
        state.title = rawText.replace(/`([^`]*)`/g, "$1").trim();
      }
      if (level === 2 || level === 3) {
        state.toc.push({
          level,
          id,
          html: renderInline(rawText, sourcePage),
        });
      }

      blocks.push(
        `<h${level} id="${escapeAttr(id)}">` +
          `${renderInline(rawText, sourcePage)}` +
          `<a class="heading-anchor" href="#${escapeAttr(id)}" aria-label="Link to ${escapeAttr(rawText.replace(/`([^`]*)`/g, "$1"))}">#</a>` +
          `</h${level}>`
      );
      i += 1;
      continue;
    }

    // Horizontal rule
    if (isHorizontalRule(line)) {
      blocks.push("<hr>");
      i += 1;
      continue;
    }

    // Blockquotes and GitHub-style alerts
    if (/^\s{0,3}>/.test(line)) {
      const quoteLines = [];
      while (i < lines.length && /^\s{0,3}>/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s{0,3}>\s?/, ""));
        i += 1;
      }
      const alertMatch =
        quoteLines.length > 0
          ? quoteLines[0].match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/)
          : null;

      if (alertMatch && ALERT_TYPES.has(alertMatch[1])) {
        const type = alertMatch[1];
        const restFirst = alertMatch[2] ? [alertMatch[2]] : [];
        const innerMd = [...restFirst, ...quoteLines.slice(1)].join("\n");
        const innerHtml = parseBlocks(innerMd, sourcePage, state);
        blocks.push(
          `<div class="callout callout-${type.toLowerCase()}" role="note" aria-label="${ALERT_LABELS[type]}">` +
            `<p class="callout-title">${ALERT_LABELS[type]}</p>` +
            `${innerHtml}` +
            `</div>`
        );
      } else {
        const innerHtml = parseBlocks(quoteLines.join("\n"), sourcePage, state);
        blocks.push(`<blockquote>${innerHtml}</blockquote>`);
      }
      continue;
    }

    // GFM Tables
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      parseTableAlignments(lines[i + 1])
    ) {
      const headers = splitTableRow(line);
      const alignments = parseTableAlignments(lines[i + 1]);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      state.tableCount += 1;
      const captionId = `table-${state.tableCount}`;
      const headCells = headers
        .map((cell, idx) => {
          const align = alignments[idx] ? ` style="text-align:${alignments[idx]}"` : "";
          return `<th scope="col"${align}>${renderInline(cell, sourcePage)}</th>`;
        })
        .join("");

      const bodyRows = rows
        .map((row) => {
          const cells = headers
            .map((_, idx) => {
              const align = alignments[idx] ? ` style="text-align:${alignments[idx]}"` : "";
              return `<td${align}>${renderInline(row[idx] ?? "", sourcePage)}</td>`;
            })
            .join("");
          return `<tr>${cells}</tr>`;
        })
        .join("");

      blocks.push(
        `<div tabindex="0" role="region" aria-label="Data table ${state.tableCount}" id="${captionId}" class="table-wrapper">` +
          `<table><thead><tr>${headCells}</tr></thead><tbody>${bodyRows}</tbody></table>` +
          `</div>`
      );
      continue;
    }

    // Ordered & Unordered Lists (with nested lists and fenced code blocks)
    const firstList = matchListLine(line);
    if (firstList) {
      const { html, nextIndex } = parseList(lines, i, firstList.indent, firstList.ordered, sourcePage, state);
      blocks.push(html);
      i = nextIndex;
      continue;
    }

    // Standalone image figure
    const imgMatch = line.match(/^\s{0,3}!\[([^\]]*)\]\(([^)\s]+(?:\s+"[^"]*")?)\)\s*$/);
    if (imgMatch) {
      const alt = imgMatch[1];
      const rawTarget = imgMatch[2];
      const spaceIdx = rawTarget.search(/\s+"/);
      const rawHref = spaceIdx >= 0 ? rawTarget.slice(0, spaceIdx) : rawTarget;
      const title =
        spaceIdx >= 0 ? rawTarget.slice(spaceIdx).trim().slice(1, -1) : "";
      const src = rewriteHref(rawHref, sourcePage);
      const caption = title || alt;
      blocks.push(
        `<figure class="screenshot">` +
          `<a href="${escapeAttr(src)}" target="_blank" rel="noopener noreferrer">` +
          `<img src="${escapeAttr(src)}" alt="${escapeAttr(alt)}" loading="lazy">` +
          `</a>` +
          (caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : "") +
          `</figure>`
      );
      i += 1;
      continue;
    }

    // Paragraph
    const paraLines = [line.trim()];
    i += 1;
    while (i < lines.length && !isBlockStart(lines, i)) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push(`<p>${renderInline(paraLines.join(" "), sourcePage)}</p>`);
  }

  return blocks.join("\n");
}

function parseList(lines, startIndex, baseIndent, ordered, sourcePage, state) {
  const tag = ordered ? "ol" : "ul";
  const first = matchListLine(lines[startIndex]);
  const startAttr = ordered && first && first.start !== 1 ? ` start="${first.start}"` : "";
  const items = [];
  let i = startIndex;

  while (i < lines.length) {
    const cur = matchListLine(lines[i]);
    if (!cur || cur.indent !== baseIndent || cur.ordered !== ordered) {
      break;
    }

    const itemLines = [cur.content];
    i += 1;

    while (i < lines.length) {
      const next = lines[i];
      if (!next.trim()) {
        // Peek past blank lines to see if the list item continues indented
        let peek = i + 1;
        while (peek < lines.length && !lines[peek].trim()) peek += 1;
        if (peek < lines.length && lines[peek].search(/\S/) > baseIndent) {
          const nextMatch = matchListLine(lines[peek]);
          if (!nextMatch || nextMatch.indent > baseIndent) {
            itemLines.push("");
            i += 1;
            continue;
          }
        }
        break;
      }

      const nextList = matchListLine(next);
      if (nextList) {
        if (nextList.indent <= baseIndent) {
          break;
        }
        itemLines.push(next.slice(Math.min(cur.contentIndent, next.search(/\S/))));
        i += 1;
        continue;
      }

      const leadSpaces = next.search(/\S/);
      if (leadSpaces > baseIndent) {
        itemLines.push(next.slice(Math.min(cur.contentIndent, leadSpaces)));
        i += 1;
        continue;
      }

      if (isBlockStart(lines, i)) {
        break;
      }

      itemLines.push(next.trim());
      i += 1;
    }

    const innerMd = itemLines.join("\n");
    const hasNestedBlock =
      itemLines.some(
        (ln) =>
          /^\s*(?:[-*+]\s+|\d+\.\s+|```|>)/.test(ln) ||
          /^\s{0,3}!\[[^\]]*\]\([^)\s]+(?:\s+"[^"]*")?\)\s*$/.test(ln)
      ) || itemLines.includes("");

    if (hasNestedBlock) {
      items.push(`<li>${parseBlocks(innerMd, sourcePage, state)}</li>`);
    } else {
      items.push(`<li>${renderInline(itemLines.join(" "), sourcePage)}</li>`);
    }

    let peek = i;
    while (peek < lines.length && !lines[peek].trim()) peek += 1;
    const upcoming = peek < lines.length ? matchListLine(lines[peek]) : null;
    if (upcoming && upcoming.indent === baseIndent && upcoming.ordered === ordered) {
      i = peek;
    }
  }

  return {
    html: `<${tag}${startAttr}>${items.join("\n")}</${tag}>`,
    nextIndex: i,
  };
}

function buildHtmlDocument({ page, bodyHtml, title, toc }) {
  const isHome = page.urlDir === "/";
  const isTutorial = page.urlDir === "/tutorial/";
  const homeHref = relativeRouteHref(page.urlDir, "/");
  const tutorialHref = relativeRouteHref(page.urlDir, "/tutorial/");
  const artifactBanner = page.isArtifact
    ? `<div class="artifact-banner" role="note">Preserved run-through artifact: <code>${escapeHtml(page.artifactFilename)}</code> · <a href="${escapeAttr(tutorialHref)}">Back to Full Tutorial</a></div>`
    : "";

  const tocItems = toc
    .map(
      (item) =>
        `<li class="toc-item toc-level-${item.level}"><a href="#${escapeAttr(item.id)}">${item.html}</a></li>`
    )
    .join("\n");

  const tocAside =
    toc.length > 0
      ? `<aside class="toc" aria-label="On this page">
          <p class="toc-heading">On this page</p>
          <ol class="toc-list">
            ${tocItems}
          </ol>
        </aside>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>${escapeHtml(title)} · AgentsView for Antigravity</title>
  <style>
    :root {
      --bg-light: #ffffff;
      --bg-dark: #0d1117;
      --surface-light: #f6f8fa;
      --surface-dark: #161b22;
      --text-light: #1f2328;
      --text-dark: #e6edf3;
      --muted-light: #59636e;
      --muted-dark: #9198a1;
      --border-light: #d1d9e0;
      --border-dark: #30363d;
      --accent-light: #0969da;
      --accent-dark: #58a6ff;
      --code-bg-light: #eff1f3;
      --code-bg-dark: #1f242c;
      --note-light: #0969da;
      --note-dark: #58a6ff;
      --tip-light: #1a7f37;
      --tip-dark: #3fb950;
      --important-light: #8250df;
      --important-dark: #a371f7;
      --warning-light: #9a6700;
      --warning-dark: #d29922;
      --caution-light: #cf222e;
      --caution-dark: #f85149;

      --bg: var(--bg-light);
      --surface: var(--surface-light);
      --text: var(--text-light);
      --muted: var(--muted-light);
      --border: var(--border-light);
      --accent: var(--accent-light);
      --code-bg: var(--code-bg-light);
      --note: var(--note-light);
      --tip: var(--tip-light);
      --important: var(--important-light);
      --warning: var(--warning-light);
      --caution: var(--caution-light);

      @media (prefers-color-scheme: dark) {
        --bg: var(--bg-dark);
        --surface: var(--surface-dark);
        --text: var(--text-dark);
        --muted: var(--muted-dark);
        --border: var(--border-dark);
        --accent: var(--accent-dark);
        --code-bg: var(--code-bg-dark);
        --note: var(--note-dark);
        --tip: var(--tip-dark);
        --important: var(--important-dark);
        --warning: var(--warning-dark);
        --caution: var(--caution-dark);
      }

      @supports (color: light-dark(white, black)) {
        --bg: light-dark(var(--bg-light), var(--bg-dark));
        --surface: light-dark(var(--surface-light), var(--surface-dark));
        --text: light-dark(var(--text-light), var(--text-dark));
        --muted: light-dark(var(--muted-light), var(--muted-dark));
        --border: light-dark(var(--border-light), var(--border-dark));
        --accent: light-dark(var(--accent-light), var(--accent-dark));
        --code-bg: light-dark(var(--code-bg-light), var(--code-bg-dark));
        --note: light-dark(var(--note-light), var(--note-dark));
        --tip: light-dark(var(--tip-light), var(--tip-dark));
        --important: light-dark(var(--important-light), var(--important-dark));
        --warning: light-dark(var(--warning-light), var(--warning-dark));
        --caution: light-dark(var(--caution-light), var(--caution-dark));
      }

      color-scheme: light dark;
      accent-color: var(--accent);
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    html {
      scroll-behavior: smooth;
      scroll-padding-block-start: 4.5rem;
    }

    @media (prefers-reduced-motion: reduce) {
      html { scroll-behavior: auto; }
    }

    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.65;
      text-rendering: optimizeLegibility;
    }

    :focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    .skip-link {
      position: absolute;
      inset-block-start: -100px;
      inset-inline-start: 1rem;
      z-index: 50;
      padding: 0.5rem 0.875rem;
      background: var(--surface);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 6px;
      text-decoration: none;
      font-weight: 600;
    }

    .skip-link:focus {
      inset-block-start: 0.75rem;
    }

    .site-header {
      position: sticky;
      inset-block-start: 0;
      z-index: 20;
      background: var(--surface);
      border-block-end: 1px solid var(--border);
    }

    .header-inner {
      max-inline-size: 76rem;
      margin-inline: auto;
      padding-block: 0.75rem;
      padding-inline: 1.25rem;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem 1.5rem;
    }

    .site-brand {
      font-weight: 700;
      font-size: 1rem;
      color: var(--text);
      text-decoration: none;
      letter-spacing: -0.01em;
    }

    .site-nav ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1rem;
      align-items: center;
    }

    .site-nav a {
      color: var(--muted);
      text-decoration: none;
      padding-block: 0.25rem;
      padding-inline: 0.25rem;
      border-block-end: 2px solid transparent;
      font-size: 0.95rem;
    }

    .site-nav a:hover {
      color: var(--text);
    }

    .site-nav a[aria-current="page"] {
      color: var(--text);
      font-weight: 700;
      border-block-end-color: var(--accent);
    }

    .page-shell {
      max-inline-size: 76rem;
      margin-inline: auto;
      padding-block: 2rem 3.5rem;
      padding-inline: 1.25rem;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 2.5rem;
      align-items: start;
    }

    @media (min-width: 66rem) {
      .page-shell.has-toc {
        grid-template-columns: minmax(0, 1fr) 16.5rem;
      }
    }

    .content {
      min-inline-size: 0;
    }

    .content h1, .content h2, .content h3, .content h4 {
      line-height: 1.25;
      margin-block-start: 2rem;
      margin-block-end: 0.75rem;
      font-weight: 700;
      letter-spacing: -0.015em;
    }

    .content h1 {
      margin-block-start: 0;
      font-size: clamp(1.75rem, 3vw, 2.35rem);
      padding-block-end: 0.5rem;
      border-block-end: 1px solid var(--border);
    }

    .content h2 {
      font-size: clamp(1.35rem, 2.2vw, 1.65rem);
      padding-block-end: 0.35rem;
      border-block-end: 1px solid var(--border);
    }

    .content h3 {
      font-size: 1.15rem;
    }

    .heading-anchor {
      margin-inline-start: 0.45rem;
      color: var(--muted);
      text-decoration: none;
      font-weight: 400;
      opacity: 0.45;
    }

    h1:hover .heading-anchor,
    h2:hover .heading-anchor,
    h3:hover .heading-anchor,
    .heading-anchor:focus-visible {
      opacity: 1;
      color: var(--accent);
    }

    a {
      color: var(--accent);
      text-underline-offset: 0.18em;
    }

    p, ul, ol, blockquote, .callout, .code-block, .table-wrapper, .mermaid {
      margin-block: 1rem;
    }

    ul, ol {
      padding-inline-start: 1.5rem;
    }

    li + li {
      margin-block-start: 0.35rem;
    }

    li > p:first-child {
      margin-block-start: 0;
    }

    li > p:last-child {
      margin-block-end: 0;
    }

    hr {
      border: 0;
      border-block-start: 1px solid var(--border);
      margin-block: 2rem;
    }

    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.875em;
      background: var(--code-bg);
      padding-block: 0.12em;
      padding-inline: 0.36em;
      border-radius: 4px;
    }

    .code-block {
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--surface);
      overflow: hidden;
    }

    .code-toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-block: 0.35rem;
      padding-inline: 0.75rem;
      border-block-end: 1px solid var(--border);
      font-size: 0.78rem;
      color: var(--muted);
    }

    .code-lang {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      text-transform: lowercase;
    }

    .copy-button {
      background: transparent;
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 5px;
      padding-block: 0.15rem;
      padding-inline: 0.55rem;
      font-size: 0.75rem;
      cursor: pointer;
    }

    .copy-button:hover {
      border-color: var(--accent);
      color: var(--accent);
    }

    .code-block pre {
      margin: 0;
      padding: 0.9rem 1rem;
      overflow-x: auto;
      line-height: 1.5;
    }

    .code-block pre code {
      background: transparent;
      padding: 0;
      font-size: 0.86rem;
    }

    blockquote {
      margin-inline: 0;
      padding-block: 0.2rem;
      padding-inline-start: 1rem;
      border-inline-start: 3px solid var(--border);
      color: var(--muted);
    }

    .callout {
      padding: 0.75rem 1rem;
      background: var(--surface);
      border: 1px solid var(--border);
      border-inline-start-width: 4px;
      border-radius: 6px;
    }

    .callout-title {
      margin: 0 0 0.35rem;
      font-weight: 700;
      font-size: 0.92rem;
    }

    .callout > :last-child {
      margin-block-end: 0;
    }

    .callout-note { border-inline-start-color: var(--note); }
    .callout-note .callout-title { color: var(--note); }
    .callout-tip { border-inline-start-color: var(--tip); }
    .callout-tip .callout-title { color: var(--tip); }
    .callout-important { border-inline-start-color: var(--important); }
    .callout-important .callout-title { color: var(--important); }
    .callout-warning { border-inline-start-color: var(--warning); }
    .callout-warning .callout-title { color: var(--warning); }
    .callout-caution { border-inline-start-color: var(--caution); }
    .callout-caution .callout-title { color: var(--caution); }

    .table-wrapper {
      overflow: auto;
      max-inline-size: 100%;
      container-type: inline-size;
      border: 1px solid var(--border);
      border-radius: 8px;
    }

    table {
      inline-size: 100%;
      border-collapse: separate;
      border-spacing: 0;
      font-size: 0.92rem;
    }

    thead {
      position: sticky;
      inset-block-start: 0;
      z-index: 1;
      background: var(--surface);
    }

    th, td {
      padding-block: 0.6rem;
      padding-inline: 0.8rem;
      border-block-end: 1px solid var(--border);
      border-inline-end: 1px solid var(--border);
      vertical-align: top;
      text-align: start;
    }

    th:last-child, td:last-child {
      border-inline-end: 0;
    }

    tbody tr:last-child td {
      border-block-end: 0;
    }

    .mermaid {
      padding: 1rem;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--surface);
      overflow-x: auto;
      text-align: center;
    }

    .screenshot {
      margin: 1.5rem 0;
      padding: 0.75rem;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--surface);
    }

    .screenshot a {
      display: block;
    }

    .screenshot img {
      display: block;
      max-inline-size: 100%;
      block-size: auto;
      margin-inline: auto;
      border-radius: 4px;
    }

    .screenshot figcaption {
      margin-block-start: 0.6rem;
      color: var(--muted);
      font-size: 0.88rem;
      text-align: center;
    }

    .artifact-banner {
      margin-block-end: 1.5rem;
      padding: 0.75rem 1rem;
      border: 1px solid var(--border);
      border-inline-start: 4px solid var(--accent);
      border-radius: 6px;
      background: var(--surface);
      font-size: 0.92rem;
    }

    .toc {
      position: sticky;
      inset-block-start: 4.5rem;
      padding: 1rem;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      font-size: 0.86rem;
      max-block-size: calc(100dvh - 6rem);
      overflow: auto;
    }

    .toc-heading {
      margin: 0 0 0.5rem;
      font-weight: 700;
      font-size: 0.82rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--muted);
    }

    .toc-list {
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .toc-item {
      margin-block: 0.3rem;
    }

    .toc-level-3 {
      padding-inline-start: 0.85rem;
      font-size: 0.82rem;
    }

    .toc-item a {
      color: var(--muted);
      text-decoration: none;
    }

    .toc-item a:hover {
      color: var(--accent);
      text-decoration: underline;
    }

    .site-footer {
      border-block-start: 1px solid var(--border);
      padding-block: 1.5rem;
      padding-inline: 1.25rem;
      text-align: center;
      color: var(--muted);
      font-size: 0.88rem;
    }

    .sr-only {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    @media (forced-colors: active) {
      .site-nav a[aria-current="page"] {
        border-block-end: 3px solid Highlight;
      }
      .callout, .code-block, .table-wrapper, .toc, .mermaid, .screenshot, .artifact-banner {
        border: 1px solid CanvasText;
      }
    }
  </style>
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to main content</a>

  <header class="site-header">
    <div class="header-inner">
      <a class="site-brand" href="${escapeAttr(homeHref)}">AgentsView for Antigravity</a>
      <nav class="site-nav" aria-label="Primary">
        <ul>
          <li><a href="${escapeAttr(homeHref)}"${isHome ? ' aria-current="page"' : ""}>Overview</a></li>
          <li><a href="${escapeAttr(tutorialHref)}"${isTutorial ? ' aria-current="page"' : ""}>Full Tutorial</a></li>
          <li><a href="https://github.com/kenn-io/agentsview" rel="noopener noreferrer">Upstream Repo</a></li>
        </ul>
      </nav>
    </div>
  </header>

  <div class="page-shell${toc.length > 0 ? " has-toc" : ""}">
    <main id="main-content" class="content">
      ${artifactBanner}
      ${bodyHtml}
    </main>
    ${tocAside}
  </div>

  <footer class="site-footer">
    <p>Built from Markdown sources via <code>scripts/build-pages.mjs</code>.</p>
  </footer>

  <div id="copy-status" class="sr-only" aria-live="polite"></div>

  <script>
    const copyStatus = document.getElementById("copy-status");
    document.querySelectorAll(".copy-button").forEach((button) => {
      button.addEventListener("click", async () => {
        const pre = button.closest(".code-block")?.querySelector("pre code");
        if (!pre) return;
        try {
          await navigator.clipboard.writeText(pre.textContent || "");
          const prev = button.textContent;
          button.textContent = "Copied";
          if (copyStatus) copyStatus.textContent = "Code copied to clipboard.";
          setTimeout(() => {
            button.textContent = prev;
          }, 1500);
        } catch {
          button.textContent = "Failed";
        }
      });
    });
  </script>

  <script type="module">
    const diagrams = Array.from(document.querySelectorAll(".mermaid"));
    if (diagrams.length > 0) {
      diagrams.forEach((el) => {
        el.dataset.source = el.textContent || "";
      });
      const { default: mermaid } = await import(
        "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs"
      );
      const darkMedia = window.matchMedia("(prefers-color-scheme: dark)");
      const renderDiagrams = async () => {
        mermaid.initialize({
          startOnLoad: false,
          theme: darkMedia.matches ? "dark" : "default",
          securityLevel: "strict",
        });
        for (const el of diagrams) {
          el.removeAttribute("data-processed");
          el.textContent = el.dataset.source || "";
        }
        await mermaid.run({ nodes: diagrams });
      };
      await renderDiagrams();
      darkMedia.addEventListener("change", () => {
        renderDiagrams();
      });
    }
  </script>
</body>
</html>
`;
}

async function collectPages() {
  const pages = [
    {
      relSource: "README.md",
      absSource: path.join(ROOT_DIR, "README.md"),
      urlDir: "/",
      outFile: path.join(SITE_DIR, "index.html"),
    },
  ];

  const docEntries = await readdir(DOCS_DIR, { withFileTypes: true });
  for (const entry of docEntries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    const slug = entry.name.slice(0, -".md".length);
    pages.push({
      relSource: `docs/${entry.name}`,
      absSource: path.join(DOCS_DIR, entry.name),
      urlDir: `/${slug}/`,
      outFile: path.join(SITE_DIR, slug, "index.html"),
    });
  }

  const artifactEntries = await readdir(NOTES_ARTIFACTS_DIR, { withFileTypes: true });
  for (const entry of artifactEntries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    const slug = artifactSlug(entry.name);
    pages.push({
      relSource: `notes/artifacts/${entry.name}`,
      absSource: path.join(NOTES_ARTIFACTS_DIR, entry.name),
      urlDir: `/artifacts/${slug}/`,
      outFile: path.join(SITE_DIR, "artifacts", slug, "index.html"),
      isArtifact: true,
      artifactFilename: entry.name,
    });
  }
  return pages;
}

async function copyScreenshots() {
  const outScreenshotsDir = path.join(SITE_DIR, "screenshots");
  await mkdir(outScreenshotsDir, { recursive: true });
  const entries = await readdir(NOTES_SCREENSHOTS_DIR, { withFileTypes: true });
  const assetPaths = new Set();
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isFile()) continue;
    await copyFile(
      path.join(NOTES_SCREENSHOTS_DIR, entry.name),
      path.join(outScreenshotsDir, entry.name)
    );
    assetPaths.add(`/screenshots/${entry.name}`);
  }
  return assetPaths;
}

function verifyGeneratedLinks(renderedPages, assetPaths) {
  const validRoutes = new Map();
  for (const p of renderedPages) {
    const allIds = new Set(p.headingIds);
    const idRegex = /\bid="([^"]+)"/g;
    let idMatch;
    while ((idMatch = idRegex.exec(p.html)) !== null) {
      allIds.add(idMatch[1]);
    }
    validRoutes.set(p.page.urlDir, allIds);
    validRoutes.set(`${p.page.urlDir}index.html`, allIds);
  }

  let linkCount = 0;
  let imageCount = 0;
  const failures = [];

  for (const { page, html } of renderedPages) {
    const hrefRegex = /<a\b[^>]*\bhref="([^"]*)"/g;
    let match;
    while ((match = hrefRegex.exec(html)) !== null) {
      const href = match[1];
      if (!href) continue;

      if (href.startsWith("file://")) {
        failures.push(`${page.relSource}: forbidden file:// link (${href})`);
        continue;
      }

      if (/^https?:\/\//i.test(href) || href.startsWith("mailto:")) {
        continue;
      }

      linkCount += 1;
      const hashIdx = href.indexOf("#");
      const rawPath = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
      const fragment = hashIdx >= 0 ? href.slice(hashIdx + 1) : "";

      const normalizedPath =
        !rawPath || rawPath === "./"
          ? page.urlDir
          : path.posix.normalize(path.posix.join(page.urlDir, rawPath));

      if (assetPaths.has(normalizedPath)) {
        continue;
      }

      let resolvedRoute = normalizedPath;
      if (!resolvedRoute.endsWith("/") && !resolvedRoute.endsWith(".html")) {
        resolvedRoute += "/";
      }

      const targetIds = validRoutes.get(resolvedRoute);
      if (!targetIds) {
        failures.push(
          `${page.relSource}: broken internal link "${href}" (resolved route "${resolvedRoute}")`
        );
        continue;
      }

      if (fragment && !targetIds.has(fragment)) {
        failures.push(
          `${page.relSource}: broken anchor "#${fragment}" in link "${href}"`
        );
      }
    }

    const imgRegex = /<img\b[^>]*\bsrc="([^"]*)"/g;
    let imgMatch;
    while ((imgMatch = imgRegex.exec(html)) !== null) {
      const src = imgMatch[1];
      if (!src) continue;
      if (src.startsWith("file://")) {
        failures.push(`${page.relSource}: forbidden file:// image src (${src})`);
        continue;
      }
      if (/^https?:\/\//i.test(src) || src.startsWith("data:")) {
        continue;
      }
      imageCount += 1;
      const resolvedAsset = path.posix.normalize(path.posix.join(page.urlDir, src));
      if (!assetPaths.has(resolvedAsset)) {
        failures.push(
          `${page.relSource}: broken image src "${src}" (resolved "${resolvedAsset}")`
        );
      }
    }
  }

  if (failures.length > 0) {
    throw new Error(`Link verification failed:\n- ${failures.join("\n- ")}`);
  }

  return { linkCount, imageCount };
}

async function main() {
  await rm(SITE_DIR, { recursive: true, force: true });
  await mkdir(SITE_DIR, { recursive: true });
  await writeFile(path.join(SITE_DIR, ".nojekyll"), "", "utf8");

  const assetPaths = await copyScreenshots();
  const pages = await collectPages();
  const renderedPages = [];
  let totalMermaid = 0;

  for (const page of pages) {
    const markdown = await readFile(page.absSource, "utf8");
    const state = {
      title: "",
      toc: [],
      slugCounts: new Map(),
      headingIds: new Set(),
      mermaidCount: 0,
      tableCount: 0,
    };

    const bodyHtml = parseBlocks(markdown, page, state);
    const fullHtml = buildHtmlDocument({
      page,
      bodyHtml,
      title: state.title || page.relSource,
      toc: state.toc,
    });

    await mkdir(path.dirname(page.outFile), { recursive: true });
    await writeFile(page.outFile, fullHtml, "utf8");
    totalMermaid += state.mermaidCount;
    renderedPages.push({ page, html: fullHtml, headingIds: state.headingIds });
  }

  const { linkCount, imageCount } = verifyGeneratedLinks(renderedPages, assetPaths);
  console.log(
    `Built ${renderedPages.length} HTML pages in _site/ (${assetPaths.size} screenshots copied, ${imageCount} image refs, ${linkCount} internal links, ${totalMermaid} Mermaid diagrams, 0 broken).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

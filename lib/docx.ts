/**
 * مولّد Word (DOCX) خفيف ينفّذ داخل المتصفح دون أي خادم أو مكتبة ثقيلة:
 * يحوّل Markdown الملاحظات إلى مستند Word عربي (RTL) بعناوين ونقاط وفقرات.
 */

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

interface RunStyle {
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  color?: string;
}

function runXml(text: string, style: RunStyle = {}): string {
  if (!text) return "";
  const props: string[] = [];
  if (style.bold) props.push("<w:b/><w:bCs/>");
  if (style.italic) props.push("<w:i/><w:iCs/>");
  if (style.code) {
    props.push(
      '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="20"/><w:szCs w:val="20"/>',
    );
  }
  if (style.color) props.push(`<w:color w:val="${style.color}"/>`);
  if (!style.code) props.push("<w:rtl/>");
  return `<w:r><w:rPr>${props.join("")}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
}

/** يحوّل سطر Markdown إلى runs (عريض/مائل/كود) مع إبقاء النص كما هو تقريبًا. */
export function inlineDocxRuns(text: string, base: RunStyle = {}): string {
  let working = text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label: string, url: string) =>
      label === url ? label : `${label} (${url})`,
    )
    .replace(/\$\$?([^$\n]+)\$\$?/g, "$1");

  const parts: string[] = [];
  const pattern = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(working)) !== null) {
    if (match.index > last) parts.push(runXml(working.slice(last, match.index), base));
    const token = match[0];
    if (token.startsWith("**")) parts.push(runXml(token.slice(2, -2), { ...base, bold: true }));
    else if (token.startsWith("`")) parts.push(runXml(token.slice(1, -1), { ...base, code: true }));
    else parts.push(runXml(token.slice(1, -1), { ...base, italic: true }));
    last = match.index + token.length;
  }
  if (last < working.length) parts.push(runXml(working.slice(last), base));
  return parts.join("");
}

function paragraphXml(
  runsOrText: string,
  options: { style?: string; indent?: number; color?: string; italic?: boolean; plainRuns?: boolean } = {},
): string {
  const props = ["<w:bidi/>"];
  if (options.style) props.push(`<w:pStyle w:val="${options.style}"/>`);
  if (options.indent) props.push(`<w:ind w:right="${options.indent}"/>`);
  const runs = options.plainRuns
    ? runsOrText
    : inlineDocxRuns(runsOrText, { color: options.color, italic: options.italic });
  return `<w:p><w:pPr>${props.join("")}</w:pPr>${runs}</w:p>`;
}

const HEADING_STYLES: Record<number, string> = { 1: "Heading1", 2: "Heading2", 3: "Heading3" };

function isTableSeparator(line: string): boolean {
  return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line);
}

/** يحوّل نص Markdown إلى عناصر <w:body> لملف Word. */
export function markdownToDocxBody(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const output: string[] = [];
  let index = 0;

  while (index < lines.length) {
    const raw = lines[index];
    const line = raw.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      index += 1;
      continue;
    }

    // code fence
    if (/^```/.test(trimmed)) {
      index += 1;
      while (index < lines.length && !/^```/.test(lines[index].trim())) {
        output.push(paragraphXml(lines[index], { plainRuns: false }));
        index += 1;
      }
      index += 1;
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(trimmed.replace(/\s+/g, "")) && trimmed.replace(/\s/g, "").length >= 3) {
      index += 1;
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = Math.min(heading[1].length, 3);
      output.push(paragraphXml(heading[2].trim(), { style: HEADING_STYLES[level] }));
      index += 1;
      continue;
    }

    // جدول Markdown: نحوّله إلى أسطر منسّقة (الخلية | الخلية)
    if (trimmed.startsWith("|") && trimmed.includes("|", 1)) {
      const rows: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith("|")) {
        const row = lines[index].trim();
        index += 1;
        if (isTableSeparator(row)) continue;
        const cells = row.replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
        rows.push(cells.join("  |  "));
      }
      for (const row of rows) output.push(paragraphXml(row, { indent: 240 }));
      continue;
    }

    const bullet = line.match(/^(\s*)[-*+]\s+(.*)$/);
    if (bullet) {
      const depth = Math.min(2, Math.floor(bullet[1].replace(/\t/g, "  ").length / 2));
      output.push(
        paragraphXml(`•  ${bullet[2]}`, { indent: 300 + depth * 320 }),
      );
      index += 1;
      continue;
    }

    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      output.push(
        paragraphXml(quote[1], { indent: 240, color: "555F6E", italic: true }),
      );
      index += 1;
      continue;
    }

    const ordered = line.match(/^(\s*)(\d+)[.)]\s+(.*)$/);
    if (ordered) {
      output.push(paragraphXml(`${ordered[2]}.  ${ordered[3]}`, { indent: 300 }));
      index += 1;
      continue;
    }

    output.push(paragraphXml(line.trim()));
    index += 1;
  }

  return output.join("") || "<w:p/>";
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

const DOCUMENT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults>
<w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault>
</w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:color w:val="1B2A9A"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:color w:val="1B2A9A"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
</w:styles>`;

/** ينشئ ملف DOCX كاملًا (Blob) من Markdown. */
export async function buildDocxBlob(markdown: string): Promise<Blob> {
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${markdownToDocxBody(
    markdown,
  )}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="720" w:footer="720" w:gutter="0"/><w:bidi/></w:sectPr></w:body></w:document>`;

  zip.file("[Content_Types].xml", CONTENT_TYPES);
  zip.folder("_rels")?.file(".rels", ROOT_RELS);
  zip.folder("word")?.file("document.xml", documentXml);
  zip.folder("word")?.file("styles.xml", STYLES);
  zip.folder("word")?.folder("_rels")?.file("document.xml.rels", DOCUMENT_RELS);

  return zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

/**
 * Math markup normalizer.
 *
 * Language models frequently emit LaTeX that Markdown cannot render as-is:
 * mismatched `$`, Arabic words inside `\text{}`, `\(...\)` delimiters, unit
 * exponents like `cm^2`, or several `$` in a row. This module repairs that
 * markup before it reaches `react-markdown` + KaTeX.
 *
 * The output always uses `$...$` for inline math and a `$$` fence for display
 * math, so it can be consumed with `singleDollarTextMath: false` and stray
 * dollars can never swallow a paragraph.
 */

const ARABIC_PATTERN = /[\u0600-\u06ff\u0750-\u077f]/;
const PRESENTATION_FORMS = /[\uFB50-\uFDFF\uFE70-\uFEFF]+/g;

const SUPERSCRIPT_DIGITS: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "-": "⁻",
};

const LATEX_TO_UNICODE: Array<[RegExp, string]> = [
  [/\\alpha\b/g, "α"],
  [/\\beta\b/g, "β"],
  [/\\gamma\b/g, "γ"],
  [/\\delta\b/g, "δ"],
  [/\\Delta\b/g, "Δ"],
  [/\\epsilon\b/g, "ε"],
  [/\\theta\b/g, "θ"],
  [/\\lambda\b/g, "λ"],
  [/\\mu\b/g, "μ"],
  [/\\pi\b/g, "π"],
  [/\\rho\b/g, "ρ"],
  [/\\sigma\b/g, "σ"],
  [/\\phi\b/g, "φ"],
  [/\\omega\b/g, "ω"],
  [/\\Omega\b/g, "Ω"],
  [/\\times\b/g, "×"],
  [/\\cdot\b/g, "·"],
  [/\\pm\b/g, "±"],
  [/\\mp\b/g, "∓"],
  [/\\leq?\b/g, "≤"],
  [/\\geq?\b/g, "≥"],
  [/\\neq?\b/g, "≠"],
  [/\\approx\b/g, "≈"],
  [/\\propto\b/g, "∝"],
  [/\\infty\b/g, "∞"],
  [/\\sum\b/g, "Σ"],
  [/\\int\b/g, "∫"],
  [/\\partial\b/g, "∂"],
  [/\\nabla\b/g, "∇"],
  [/\\rightarrow\b/g, "→"],
  [/\\to\b/g, "→"],
  [/\\leftarrow\b/g, "←"],
  [/\\degree\b/g, "°"],
  [/\\%/g, "%"],
];

function normalizeSource(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(PRESENTATION_FORMS, (run) => run.normalize("NFKC"))
    .replace(/\u200b|\u200e|\u200f/g, "");
}

function collapseSpaces(value: string): string {
  return value.replace(/[ \t\u00a0]+/g, " ").trim();
}

function cleanMathBody(value: string): string {
  return collapseSpaces(value)
    .replace(/\\text\s*\{([^{}]*)\}/g, (_match, inner: string) => {
      const trimmed = collapseSpaces(inner);
      if (!trimmed) return " ";
      return `\\text{${trimmed}}`;
    })
    .replace(/\\[a-zA-Z]+\s*$/g, (command) => command.trim());
}

/** Converts a math body that contains Arabic into readable plain text. */
function toPlainMath(value: string): string {
  let output = value
    .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "($1)/($2)")
    .replace(/\\sqrt\s*\{([^{}]*)\}/g, "√($1)");

  for (const [pattern, replacement] of LATEX_TO_UNICODE) {
    output = output.replace(pattern, replacement);
  }

  return collapseSpaces(
    output
      .replace(/\\text\s*\{/g, "")
      .replace(/\\[a-zA-Z]+/g, "")
      .replace(/[{}]/g, "")
      .replace(/\s*\^\s*/g, "^")
      .replace(/\s*_\s*/g, "_"),
  );
}

function hasMathSyntax(value: string): boolean {
  return /[\\^_=+*/<>≤≥≠±×÷∑∫√∂∇→←↔≈∝∞]/.test(value);
}

function looksLikeMath(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 320) return false;
  if (hasMathSyntax(trimmed)) return true;
  if (ARABIC_PATTERN.test(trimmed)) return false;
  if (trimmed.split(/\s+/).length > 1) return false;
  if (/[\u0370-\u03ff\u2200-\u22ff]/.test(trimmed)) return true;
  if (/^[A-Za-z][A-Za-z0-9'′]*$/.test(trimmed)) return true;

  return false;
}

function toSuperscript(value: string): string {
  return value
    .split("")
    .map((char) => SUPERSCRIPT_DIGITS[char] ?? char)
    .join("");
}

/** `cm ^ 2` / `x^{3}` outside math becomes `cm²` / `x³`. */
function applyUnitExponents(text: string): string {
  return text.replace(
    /(?<![\\\w])([A-Za-zµμ]{1,6})\s*\^\s*\{?(-?\d{1,2})\}?(?![\w^])/g,
    (_match, base: string, exponent: string) => `${base}${toSuperscript(exponent)}`,
  );
}

function renderInlineMath(inner: string): string {
  const body = cleanMathBody(inner);
  if (!body) return "";
  if (ARABIC_PATTERN.test(body)) return toPlainMath(body);
  return `$$${body}$$`;
}

function renderDisplayMath(inner: string, isBlock: boolean): string {
  const body = cleanMathBody(inner);
  if (!body) return "";
  if (ARABIC_PATTERN.test(body)) return `\n\n${toPlainMath(body)}\n\n`;
  if (!isBlock) return `$$${body}$$`;
  return `\n\n$$\n${body}\n$$\n\n`;
}

/** Replaces single-dollar math and neutralizes stray or currency dollars. */
function processSingleDollars(segment: string): string {
  if (!segment.includes("$")) return applyUnitExponents(segment);

  let output = "";
  let plain = "";
  let index = 0;

  const flushPlain = () => {
    if (!plain) return;
    output += applyUnitExponents(plain);
    plain = "";
  };

  while (index < segment.length) {
    const char = segment[index];

    if (char === "\\" && segment[index + 1] === "$") {
      plain += "\\$";
      index += 2;
      continue;
    }

    if (char !== "$") {
      plain += char;
      index += 1;
      continue;
    }

    const closing = segment.indexOf("$", index + 1);
    const inner = closing === -1 ? "" : segment.slice(index + 1, closing);
    const isSingleLinePair = closing !== -1 && inner.trim().length > 0 && !inner.includes("\n");

    if (!isSingleLinePair) {
      plain += "\\$";
      index += 1;
      continue;
    }

    flushPlain();

    if (looksLikeMath(inner)) {
      output += renderInlineMath(inner);
    } else {
      // Not math (currency, prose): keep the words and show the dollars literally.
      output += `\\$${inner}\\$`;
    }

    index = closing + 1;
  }

  flushPlain();
  return output;
}

function splitOutsideCode(text: string): string {
  return text
    .split(/(```[\s\S]*?```)/)
    .map((part) => {
      if (part.startsWith("```")) return part;
      return part
        .split(/(\$\$[\s\S]*?\$\$)/)
        .map((chunk) => {
          const display = chunk.match(/^\$\$([\s\S]*)\$\$$/);
          if (!display) return processSingleDollars(chunk);
          const body = display[1] ?? "";
          return renderDisplayMath(body, body.includes("\n"));
        })
        .join("");
    })
    .join("");
}

function convertBracketDelimiters(text: string): string {
  const withDisplay = text.replace(/\\\[([\s\S]*?)\\\]/g, (_match, body: string) => {
    const cleaned = cleanMathBody(body);
    return cleaned ? `\n\n$$\n${cleaned}\n$$\n\n` : "";
  });

  return withDisplay.replace(/\\\(([\s\S]*?)\\\)/g, (_match, body: string) => {
    const cleaned = cleanMathBody(body);
    if (!cleaned) return "";
    if (ARABIC_PATTERN.test(cleaned)) return toPlainMath(cleaned);
    return `$$${cleaned}$$`;
  });
}

/**
 * Repairs LaTeX/math markup in model output. Safe to run more than once.
 */
export function normalizeMath(input: string): string {
  if (!input) return "";

  const text = convertBracketDelimiters(normalizeSource(input))
    .replace(/\${3,}/g, "$$")
    .replace(/\$\$\s*\$\$/g, "");

  return splitOutsideCode(text)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

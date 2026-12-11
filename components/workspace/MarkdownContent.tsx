"use client";

import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { Lightbulb } from "lucide-react";
import { normalizeMath } from "@/lib/latex";
import { cn } from "@/lib/utils";

interface HastNode {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const SKIPPED_ELEMENTS = new Set(["code", "pre", "a"]);
const TERM_PATTERN_SOURCE =
  /(\([A-Za-z][A-Za-z0-9\s'’\-–&/+.,:;]{0,79}\))/g;

function isSkipped(node: HastNode): boolean {
  if (!node.tagName) return false;

  const rawClass = node.properties?.className;
  const classes = Array.isArray(rawClass)
    ? rawClass.map(String)
    : typeof rawClass === "string"
      ? rawClass.split(/\s+/)
      : [];

  if (
    classes.some(
      (name) =>
        name === "katex" ||
        name.startsWith("katex-") ||
        name === "math" ||
        name === "math-inline" ||
        name === "math-display",
    )
  ) {
    return true;
  }

  if (node.tagName === "annotation") return true;

  return SKIPPED_ELEMENTS.has(node.tagName);
}

function splitTextNode(value: string): HastNode[] {
  if (!value.includes("(")) {
    return [{ type: "text", value }];
  }

  const pattern = new RegExp(TERM_PATTERN_SOURCE.source, "g");
  const output: HastNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(value)) !== null) {
    if (match.index > cursor) {
      output.push({ type: "text", value: value.slice(cursor, match.index) });
    }
    output.push({
      type: "element",
      tagName: "span",
      properties: { className: ["inline-term"] },
      children: [{ type: "text", value: match[1] }],
    });
    cursor = match.index + match[1].length;
  }

  if (cursor < value.length) {
    output.push({ type: "text", value: value.slice(cursor) });
  }

  return output.length ? output : [{ type: "text", value }];
}

function transformChildren(node: HastNode): HastNode[] {
  const children = node.children ?? [];
  const result: HastNode[] = [];

  for (const child of children) {
    if (child.type === "element" && child.tagName && isSkipped(child)) {
      result.push(child);
      continue;
    }

    if (child.type === "text" && typeof child.value === "string") {
      result.push(...splitTextNode(child.value));
      continue;
    }

    if (child.children) {
      child.children = transformChildren(child);
    }
    result.push(child);
  }

  return result;
}

function rehypeHighlightTerms() {
  return (tree: HastNode) => {
    tree.children = transformChildren(tree);
  };
}

const components: Components = {
  h1: ({ children }) => <h3>{children}</h3>,
  h2: ({ children }) => <h3>{children}</h3>,
  h3: ({ children }) => <h3>{children}</h3>,
  h4: ({ children }) => <h4>{children}</h4>,
  p: ({ children }) => <p>{children}</p>,
  a: ({ href, children }) => (
    <a
      href={href}
      target={href?.startsWith("http") ? "_blank" : undefined}
      rel={href?.startsWith("http") ? "noreferrer noopener" : undefined}
    >
      {children}
    </a>
  ),
  code: ({ className, children }) => {
    const isBlock =
      Boolean(className && className.includes("language-")) ||
      String(children).includes("\n");
    return (
      <code className={isBlock ? "font-mono" : undefined}>{children}</code>
    );
  },
  pre: ({ children }) => <pre>{children}</pre>,
  blockquote: ({ children }) => (
    <blockquote className="my-4 flex gap-2.5 rounded-xl border border-gold/20 bg-gold/[0.045] p-3.5 text-[0.92em] leading-7 text-amber-100/80">
      <Lightbulb className="mt-1 h-4 w-4 shrink-0 text-gold-light" />
      <div className="min-w-0 flex-1 [&_p]:my-0">{children}</div>
    </blockquote>
  ),
  table: ({ children }) => (
    <div className="my-4 overflow-x-auto rounded-xl border border-white/[0.07]">
      <table>{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead>{children}</thead>,
  tbody: ({ children }) => <tbody>{children}</tbody>,
  tr: ({ children }) => <tr>{children}</tr>,
  th: ({ children }) => <th>{children}</th>,
  td: ({ children }) => <td>{children}</td>,
  hr: () => <hr />,
  input: ({ checked, type }) =>
    type === "checkbox" ? (
      <input
        type="checkbox"
        checked={Boolean(checked)}
        readOnly
        className="me-2 inline-block align-middle accent-emerald-500"
      />
    ) : null,
  img: ({ src, alt }) =>
    typeof src === "string" ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt ?? ""} className="my-4 max-w-full rounded-xl" />
    ) : null,
  sup: ({ children }) => <sup className="text-[0.7em] text-slate-500">{children}</sup>,
  sub: ({ children }) => <sub className="text-[0.7em] text-slate-500">{children}</sub>,
};

interface MarkdownContentProps {
  content: string;
  compact?: boolean;
  className?: string;
  dir?: "rtl" | "ltr";
}

export function MarkdownContent({
  content,
  compact = false,
  className,
  dir = "rtl",
}: MarkdownContentProps) {
  const normalized = normalizeMath(content);

  return (
    <div className={cn("md", compact && "md-compact", className)} dir={dir} lang={dir === "rtl" ? "ar" : undefined}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: false }]]}
        rehypePlugins={[
          rehypeHighlightTerms,
          [rehypeKatex, { strict: false, errorColor: "#a8251c", maxSize: 24, maxExpand: 1200 }],
        ]}
        components={components}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
}

/**
 * Copies the pdf.js worker + character maps into /public so that PDF parsing
 * can run entirely in the browser, without a CDN and without server storage.
 * Runs automatically after install, before dev, and before build.
 */
import { access, cp, copyFile, mkdir } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const pdfjsRoot = path.join(root, "node_modules", "pdfjs-dist");
const publicRoot = path.join(root, "public");

async function exists(target) {
  try {
    await access(target, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function copyFileIfPresent(from, to, label) {
  if (!(await exists(from))) {
    console.warn(`[pdf-assets] skipped ${label} (source not found yet)`);
    return;
  }
  await copyFile(from, to);
  console.log(`[pdf-assets] copied ${label}`);
}

async function copyDirIfPresent(from, to, label) {
  if (!(await exists(from))) {
    console.warn(`[pdf-assets] skipped ${label} (source not found yet)`);
    return;
  }
  await cp(from, to, { recursive: true });
  console.log(`[pdf-assets] copied ${label}`);
}

if (!(await exists(pdfjsRoot))) {
  console.log("[pdf-assets] pdfjs-dist is not installed yet — nothing to copy.");
  process.exit(0);
}

await mkdir(publicRoot, { recursive: true });

await copyFileIfPresent(
  path.join(pdfjsRoot, "build", "pdf.worker.min.mjs"),
  path.join(publicRoot, "pdf.worker.min.mjs"),
  "pdf.worker.min.mjs",
);

await mkdir(path.join(publicRoot, "pdfjs"), { recursive: true });
await copyDirIfPresent(
  path.join(pdfjsRoot, "cmaps"),
  path.join(publicRoot, "pdfjs", "cmaps"),
  "cmaps/",
);
await copyDirIfPresent(
  path.join(pdfjsRoot, "standard_fonts"),
  path.join(publicRoot, "pdfjs", "standard_fonts"),
  "standard_fonts/",
);

// Some pdf.js builds ship optional WASM decoders (e.g. JPEG2000). Copy them
// when available so image-heavy text PDFs keep working offline.
if (await exists(path.join(pdfjsRoot, "wasm"))) {
  await copyDirIfPresent(
    path.join(pdfjsRoot, "wasm"),
    path.join(publicRoot, "pdfjs", "wasm"),
    "wasm/",
  );
}

import { parsePDFInfo } from "../src/parse-pdfinfo.ts";

import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

test("parse spots2.pdf output", () => {
  const input = fs.readFileSync(
    path.join(import.meta.dirname, "fixture/ghostpdl/spots2.txt"),
    "utf-8"
  );

  const result = parsePDFInfo(input);
  assert.notStrictEqual(result, null);
  if (result === null) throw new Error("result satisfies never");

  // Metadata
  assert.strictEqual(result.metadata.filename, null);
  assert.strictEqual(result.metadata.numPages, 1n);
  assert.strictEqual(result.metadata.title, null);
  assert.strictEqual(result.metadata.author, null);
  assert.strictEqual(result.metadata.subject, null);
  assert.strictEqual(result.metadata.keywords, null);
  assert.strictEqual(result.metadata.creator, null);
  assert.strictEqual(
    result.metadata.producer,
    "GPL Ghostscript GIT PRERELEASE 10.01.0"
  );
  assert.strictEqual(result.metadata.creationDate, "D:20230222123140Z00'00'");
  assert.strictEqual(result.metadata.modDate, "D:20230222123140Z00'00'");
  assert.strictEqual(result.metadata.trapped, null);

  // Pages
  assert.strictEqual(result.pages.length, 1);

  const page1 = result.pages[0];
  assert.strictEqual(page1.userUnit, null);
  assert.deepStrictEqual(page1.mediaBox, [0n, 0n, 612n, 792n]);
  assert.strictEqual(page1.cropBox, null);
  assert.strictEqual(page1.bleedBox, null);
  assert.strictEqual(page1.trimBox, null);
  assert.strictEqual(page1.artBox, null);
  assert.strictEqual(page1.rotate, null);
  assert.strictEqual(page1.usesTransparencyFeatures, false);
  assert.strictEqual(page1.containsAnnotations, false);
  assert.deepStrictEqual(page1.spotColors, [
    "MuddyCyan",
    "MuddyMagenta",
    "MuddyBlack",
  ]);
  assert.strictEqual(page1.fonts.length, 0);
});

test("parse annots.pdf output", () => {
  const input = fs.readFileSync(
    path.join(import.meta.dirname, "fixture/ghostpdl/annots.txt"),
    "utf-8"
  );

  const result = parsePDFInfo(input);
  assert.notStrictEqual(result, null);
  if (result === null) throw new Error("result satisfies never");

  // Metadata
  assert.strictEqual(result.metadata.filename, null);
  assert.strictEqual(result.metadata.numPages, 6n);
  assert.strictEqual(result.metadata.title, "Microsoft Word - Links.doc");
  assert.strictEqual(result.metadata.author, "August D. Coby");
  assert.strictEqual(result.metadata.subject, null);
  assert.strictEqual(result.metadata.keywords, null);
  assert.strictEqual(result.metadata.creator, "ADOBEPS4.DRV Version 4.24");
  assert.strictEqual(result.metadata.producer, "Acrobat Distiller 4.0 for Windows");
  assert.strictEqual(result.metadata.creationDate, "D:20000420231130Z");
  assert.strictEqual(result.metadata.modDate, "D:20120208094057-08'00'");
  assert.strictEqual(result.metadata.trapped, null);

  // Pages
  assert.strictEqual(result.pages.length, 6);

  // Page 1
  const page1 = result.pages[0];
  assert.strictEqual(page1.userUnit, null);
  assert.deepStrictEqual(page1.mediaBox, [0n, 0n, 612n, 792n]);
  assert.deepStrictEqual(page1.cropBox, [0n, 0n, 612n, 792n]);
  assert.strictEqual(page1.bleedBox, null);
  assert.strictEqual(page1.trimBox, null);
  assert.strictEqual(page1.artBox, null);
  assert.strictEqual(page1.rotate, 0n);
  assert.strictEqual(page1.usesTransparencyFeatures, false);
  assert.strictEqual(page1.containsAnnotations, true);
  assert.deepStrictEqual(page1.spotColors, []);
  assert.strictEqual(page1.fonts.length, 2);
  assert.strictEqual(page1.fonts[0].baseFont, "IBKJPF+ArialMT");
  assert.strictEqual(page1.fonts[0].subtype, "TrueType");
  assert.strictEqual(page1.fonts[0].embedded, true);
  assert.strictEqual(page1.fonts[0].hasToUnicode, false);
  assert.strictEqual(page1.fonts[1].baseFont, "Arial");
  assert.strictEqual(page1.fonts[1].subtype, "TrueType");
  assert.strictEqual(page1.fonts[1].embedded, false);
  assert.strictEqual(page1.fonts[1].hasToUnicode, false);

  // Page 6 (last page)
  const page6 = result.pages[5];
  assert.strictEqual(page6.rotate, 0n);
  assert.strictEqual(page6.containsAnnotations, true);
  assert.strictEqual(page6.fonts.length, 2);
  assert.strictEqual(page6.fonts[0].baseFont, "Helvetica-Bold");
  assert.strictEqual(page6.fonts[0].subtype, "Type1");
  assert.strictEqual(page6.fonts[0].embedded, false);
  assert.strictEqual(page6.fonts[1].baseFont, "Helvetica");
  assert.strictEqual(page6.fonts[1].subtype, "Type1");
  assert.strictEqual(page6.fonts[1].embedded, false);
});
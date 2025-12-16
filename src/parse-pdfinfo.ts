// Code and line numbers correspond to commit 15380b6cd1b0c047782764fafe9bcae25b778049.

type Int = BigInt;
type Float = number;

type Metadata = {
  /**
   * Not a typical "filename". While the source code can output a string value
   * when `ctx->filename` is set via `pdfi_open_pdf_file`, this never happens
   * when using `gs -dPDFINFO` because it goes through the PostScript path.
   *
   * Call graph comparison:
   *
   * ```
   * gs -dPDFINFO (PostScript path):
   *   psi/zpdfops.c:zPDFstream
   *     -> pdfi_set_input_stream     // ctx->filename is NOT set
   *       -> pdfi_init_file
   *         -> pdfi_output_metadata  // outputs "File has N pages"
   *
   * gpdf (standalone PDF interpreter, requires PCL build):
   *   pdf/pdftop.c:pdf_impl_process_file
   *     -> pdfi_process_pdf_file
   *       -> pdfi_open_pdf_file      // ctx->filename IS set here
   *         -> pdfi_set_input_stream
   *           -> pdfi_init_file
   *             -> pdfi_output_metadata  // outputs "<filename> has N pages"
   * ```
   *
   * Additionally, if the filename string were literally "File", it would be
   * indistinguishable from null (limitation of Ghostscript output format).
   */
  filename: string | null;
  numPages: Int;
  title: string | null;
  author: string | null;
  subject: string | null;
  keywords: string | null;
  creator: string | null;
  producer: string | null;
  creationDate: string | null;
  modDate: string | null;
  trapped: string | null;
};

function parseInfoString(
  input: string,
  key: string
): [string, string | null] {
  /*
   * ```pdf/ghostpdf.c#L74
   * outprintf(ctx->memory, "%s: %s\n", Key, Cstr);
   * ```
   */
  const regex = new RegExp(`^${key}: (.*)\\n`);
  const match = input.match(regex);
  if (match) {
    return [input.slice(match[0].length), match[1]];
  }
  return [input, null];
}

function parseMetadata(input: string): [string, Readonly<Metadata>] | null {
  let rest = input;

  /*
   * ```pdf/ghostpdf.c#L89-L96
   * if (ctx->filename != NULL)
   *     outprintf(ctx->memory, "\n        %s has %"PRIi64" ", ctx->filename, ctx->num_pages);
   * else
   *     outprintf(ctx->memory, "\n        File has %"PRIi64" ", ctx->num_pages);
   *
   * if (ctx->num_pages > 1)
   *     outprintf(ctx->memory, "pages\n\n");
   * else
   *     outprintf(ctx->memory, "page.\n\n");
   * ```
   */
  let filename: string | null = null;
  let numPages: Int = 0n;

  // Try to match without filename first to avoid "File" being parsed as filename
  const noFilenameMatch = rest.match(/^\n {8}File has (-?\d+) (pages|page\.)\n\n/);
  if (noFilenameMatch) {
    filename = null;
    numPages = BigInt(noFilenameMatch[1]);
    rest = rest.slice(noFilenameMatch[0].length);
  } else {
    const filenameMatch = rest.match(/^\n {8}(.+) has (-?\d+) (pages|page\.)\n\n/);
    if (filenameMatch) {
      filename = filenameMatch[1];
      numPages = BigInt(filenameMatch[2]);
      rest = rest.slice(filenameMatch[0].length);
    } else {
      return null;
    }
  }

  /*
   * ```pdf/ghostpdf.c#L102
   * code = dump_info_string(ctx, ctx->Info, "Title");
   * ```
   */
  let title: string | null;
  [rest, title] = parseInfoString(rest, "Title");

  /*
   * ```pdf/ghostpdf.c#L108
   * code = dump_info_string(ctx, ctx->Info, "Author");
   * ```
   */
  let author: string | null;
  [rest, author] = parseInfoString(rest, "Author");

  /*
   * ```pdf/ghostpdf.c#L114
   * code = dump_info_string(ctx, ctx->Info, "Subject");
   * ```
   */
  let subject: string | null;
  [rest, subject] = parseInfoString(rest, "Subject");

  /*
   * ```pdf/ghostpdf.c#L120
   * code = dump_info_string(ctx, ctx->Info, "Keywords");
   * ```
   */
  let keywords: string | null;
  [rest, keywords] = parseInfoString(rest, "Keywords");

  /*
   * ```pdf/ghostpdf.c#L126
   * code = dump_info_string(ctx, ctx->Info, "Creator");
   * ```
   */
  let creator: string | null;
  [rest, creator] = parseInfoString(rest, "Creator");

  /*
   * ```pdf/ghostpdf.c#L132
   * code = dump_info_string(ctx, ctx->Info, "Producer");
   * ```
   */
  let producer: string | null;
  [rest, producer] = parseInfoString(rest, "Producer");

  /*
   * ```pdf/ghostpdf.c#L138
   * code = dump_info_string(ctx, ctx->Info, "CreationDate");
   * ```
   */
  let creationDate: string | null;
  [rest, creationDate] = parseInfoString(rest, "CreationDate");

  /*
   * ```pdf/ghostpdf.c#L144
   * code = dump_info_string(ctx, ctx->Info, "ModDate");
   * ```
   */
  let modDate: string | null;
  [rest, modDate] = parseInfoString(rest, "ModDate");

  /*
   * ```pdf/ghostpdf.c#L157
   * outprintf(ctx->memory, "Trapped: %s\n\n", Cstr);
   * ```
   */
  let trapped: string | null = null;
  const trappedMatch = rest.match(/^Trapped: (.*)\n\n/);
  if (trappedMatch) {
    trapped = trappedMatch[1];
    rest = rest.slice(trappedMatch[0].length);
  }

  /*
   * ```pdf/ghostpdf.c#L165
   * outprintf(ctx->memory, "\n");
   * ```
   */
  if (!rest.startsWith("\n")) {
    return null;
  }
  rest = rest.slice(1);

  return [
    rest,
    {
      filename,
      numPages,
      title,
      author,
      subject,
      keywords,
      creator,
      producer,
      creationDate,
      modDate,
      trapped,
    },
  ];
}

type Box = readonly [
  (
    | Int
    | Float
    /*
     * ```pdf/ghostpdf.c#197
     * outprintf(ctx->memory, "NAN");
     * ```
     */
    | Error
  ),
  Int | Float | Error,
  Int | Float | Error,
  Int | Float | Error,
];
type MaybeBox =
  | Box
  /*
   * ```pdf/ghostpdf.c#L183
   * outprintf(ctx->memory, "Error - %s does not contain 4 values.\n", Key);
   * ```
   */
  | Error

function parseBoxValue(s: string): Int | Float | Error {
  if (s === "NAN") {
    return new Error("NAN");
  }
  // Check if it's a float (contains decimal point)
  if (s.includes(".")) {
    return parseFloat(s);
  }
  // Otherwise it's an integer
  return BigInt(s);
}

function parseBox(
  input: string,
  boxName: string
): [string, MaybeBox | null] {
  let rest = input;

  /*
   * ```pdf/ghostpdf.c#L183
   * outprintf(ctx->memory, "Error - %s does not contain 4 values.\n", Key);
   * ```
   */
  const errorRegex = new RegExp(`^Error - ${boxName} does not contain 4 values\\.\\n`);
  const errorMatch = rest.match(errorRegex);
  if (errorMatch) {
    return [rest.slice(errorMatch[0].length), new Error(`${boxName} does not contain 4 values`)];
  }

  /*
   * ```pdf/ghostpdf.c#L186
   * outprintf(ctx->memory, " %s: [", Key);
   * ```
   *
   * ```pdf/ghostpdf.c#L189-L198
   * if (i != 0)
   *     outprintf(ctx->memory, " ");
   * if (code == 0) {
   *     if (pdfi_type_of(a->values[i]) == PDF_INT)
   *         outprintf(ctx->memory, "%"PRIi64"", ((pdf_num *)a->values[i])->value.i);
   *     else
   *         outprintf(ctx->memory, "%f", ((pdf_num *)a->values[i])->value.d);
   * } else {
   *     outprintf(ctx->memory, "NAN");
   * }
   * ```
   *
   * ```pdf/ghostpdf.c#L200
   * outprintf(ctx->memory, "]");
   * ```
   */
  const boxRegex = new RegExp(
    ` ${boxName}: \\[(NAN|-?\\d+(?:\\.\\d+)?) (NAN|-?\\d+(?:\\.\\d+)?) (NAN|-?\\d+(?:\\.\\d+)?) (NAN|-?\\d+(?:\\.\\d+)?)\\]`
  );
  const boxMatch = rest.match(boxRegex);
  if (boxMatch) {
    const v1 = parseBoxValue(boxMatch[1]);
    const v2 = parseBoxValue(boxMatch[2]);
    const v3 = parseBoxValue(boxMatch[3]);
    const v4 = parseBoxValue(boxMatch[4]);
    return [rest.slice(boxMatch[0].length), [v1, v2, v3, v4] as const];
  }
  return [rest, null];
}

type Font = {
  baseFont: string;
  subtype: string;
  /*
   * Type0 fonts have null for embedded (16 spaces in output)
   * ```pdf/ghostpdf.c#L258
   * outprintf(ctx->memory, "                ");
   * ```
   */
  embedded: boolean | null;
  hasToUnicode: boolean;
  descendants: Font | null;
};

function parseFontEntry(input: string): [string, Readonly<Font>] | null {
  let rest = input;

  /*
   * ```pdf/ghostpdf.c#L218-L223
   * outprintf(ctx->memory, "%s", str);
   * if (len < 32 && space_name) {
   *     for (i = 0; i < 32 - len;i++)
   *         outprintf(ctx->memory, " ");
   * } else
   *     outprintf(ctx->memory, "    ");
   * ```
   */
  const baseFontMatch = rest.match(/^(\S+)(\s+)/);
  if (!baseFontMatch) {
    return null;
  }
  const baseFont = baseFontMatch[1];
  rest = rest.slice(baseFontMatch[0].length);

  /*
   * ```pdf/ghostpdf.c#L234-L236
   * outprintf(ctx->memory, "%s", str);
   * for (i = 0; i < 16 - len;i++)
   *     outprintf(ctx->memory, " ");
   * ```
   */
  const subtypeMatch = rest.match(/^(\S+)(\s+)/);
  if (!subtypeMatch) {
    return null;
  }
  const subtype = subtypeMatch[1];
  rest = rest.slice(subtypeMatch[0].length);

  /*
   * ```pdf/ghostpdf.c#L245-L258
   * if (!type0) {
   *     ...
   *     if (obj == PDF_FALSE_OBJ)
   *         outprintf(ctx->memory, "Not embedded    ");
   *     else
   *         outprintf(ctx->memory, "Embedded        ");
   *     ...
   * } else
   *     outprintf(ctx->memory, "                ");
   * ```
   */
  let embedded: boolean | null = null;
  if (rest.startsWith("Embedded        ")) {
    embedded = true;
    rest = rest.slice(16);
  } else if (rest.startsWith("Not embedded    ")) {
    embedded = false;
    rest = rest.slice(16);
  } else if (rest.startsWith("                ")) {
    // Type0 font - no embedded info
    embedded = null;
    rest = rest.slice(16);
  } else {
    return null;
  }

  /*
   * ```pdf/ghostpdf.c#L260-L270
   * if (obj == PDF_TRUE_OBJ)
   *     outprintf(ctx->memory, "Has ToUnicode    ");
   * else
   *     outprintf(ctx->memory, "No ToUnicode     ");
   * ...
   * else
   *     outprintf(ctx->memory, "No ToUnicode    ");
   * ```
   */
  let hasToUnicode = false;
  if (rest.startsWith("Has ToUnicode")) {
    hasToUnicode = true;
    // Skip "Has ToUnicode" and trailing spaces (U+0020, not newlines)
    rest = rest.replace(/^Has ToUnicode */, "");
  } else if (rest.startsWith("No ToUnicode")) {
    hasToUnicode = false;
    // Skip "No ToUnicode" and trailing spaces (U+0020, not newlines)
    rest = rest.replace(/^No ToUnicode */, "");
  } else {
    return null;
  }

  /*
   * ```pdf/ghostpdf.c#L280-L282
   * outprintf(ctx->memory, "\n            Descendants: [");
   * (void)dump_font(ctx, (pdf_dict *)desc, false);
   * outprintf(ctx->memory, "]");
   * ```
   */
  let descendants: Font | null = null;
  const descendantsMatch = rest.match(/^\n {12}Descendants: \[/);
  if (descendantsMatch) {
    rest = rest.slice(descendantsMatch[0].length);
    const descendantResult = parseFontEntry(rest);
    if (descendantResult === null) {
      return null;
    }
    rest = descendantResult[0];
    descendants = descendantResult[1];
    /*
     * ```pdf/ghostpdf.c#L282
     * outprintf(ctx->memory, "]");
     * ```
     */
    if (!rest.startsWith("]")) {
      return null;
    }
    rest = rest.slice(1);
  }

  return [rest, { baseFont, subtype, embedded, hasToUnicode, descendants }];
}

function parseFont(input: string): [string, Readonly<Font>] | null {
  /*
   * ```pdf/ghostpdf.c#L422-L423
   * outprintf(ctx->memory, "        ");
   * (void)dump_font(ctx, font_dict, true);
   * ```
   */
  let rest = input;
  if (rest.startsWith("        ")) {
    rest = rest.slice(8);
  }
  return parseFontEntry(rest);
}

type Page = {
  userUnit: Float | null;
  mediaBox: MaybeBox | null;
  cropBox: MaybeBox | null;
  bleedBox: MaybeBox | null;
  trimBox: MaybeBox | null;
  artBox: MaybeBox | null;
  rotate: Int | null;
  usesTransparencyFeatures: boolean;
  containsAnnotations: boolean;
  spotColors: readonly string[];
  fonts: readonly Font[];
};

function parsePage(input: string): [string, Readonly<Page>] | null {
  let rest = input;

  /*
   * ```pdf/ghostpdf.c#L317
   * outprintf(ctx->memory, " UserUnit: %f ", f);
   * ```
   */
  let userUnit: Float | null = null;
  const userUnitMatch = rest.match(/^ UserUnit: ([\d.]+) /);
  if (userUnitMatch) {
    userUnit = parseFloat(userUnitMatch[1]);
    rest = rest.slice(userUnitMatch[0].length);
  }

  /*
   * ```pdf/ghostpdf.c#L323
   * code = pdfi_dump_box(ctx, page_dict, "MediaBox");
   * ```
   */
  let mediaBox: MaybeBox | null;
  [rest, mediaBox] = parseBox(rest, "MediaBox");

  /*
   * ```pdf/ghostpdf.c#L331
   * code = pdfi_dump_box(ctx, page_dict, "CropBox");
   * ```
   */
  let cropBox: MaybeBox | null;
  [rest, cropBox] = parseBox(rest, "CropBox");

  /*
   * ```pdf/ghostpdf.c#L339
   * code = pdfi_dump_box(ctx, page_dict, "BleedBox");
   * ```
   */
  let bleedBox: MaybeBox | null;
  [rest, bleedBox] = parseBox(rest, "BleedBox");

  /*
   * ```pdf/ghostpdf.c#L347
   * code = pdfi_dump_box(ctx, page_dict, "TrimBox");
   * ```
   */
  let trimBox: MaybeBox | null;
  [rest, trimBox] = parseBox(rest, "TrimBox");

  /*
   * ```pdf/ghostpdf.c#L355
   * code = pdfi_dump_box(ctx, page_dict, "ArtBox");
   * ```
   */
  let artBox: MaybeBox | null;
  [rest, artBox] = parseBox(rest, "ArtBox");

  /*
   * ```pdf/ghostpdf.c#L365
   * outprintf(ctx->memory, "    Rotate = %d ", (int)f);
   * ```
   */
  let rotate: Int | null = null;
  const rotateMatch = rest.match(/^ {4}Rotate = (-?\d+) /);
  if (rotateMatch) {
    rotate = BigInt(rotateMatch[1]);
    rest = rest.slice(rotateMatch[0].length);
  }

  /*
   * ```pdf/ghostpdf.c#L377
   * outprintf(ctx->memory, "     Page uses transparency features");
   * ```
   */
  let usesTransparencyFeatures = false;
  if (rest.startsWith("     Page uses transparency features")) {
    usesTransparencyFeatures = true;
    rest = rest.slice("     Page uses transparency features".length);
  }

  /*
   * ```pdf/ghostpdf.c#L386
   * outprintf(ctx->memory, "     Page contains Annotations");
   * ```
   */
  let containsAnnotations = false;
  if (rest.startsWith("     Page contains Annotations")) {
    containsAnnotations = true;
    rest = rest.slice("     Page contains Annotations".length);
  }

  /*
   * ```pdf/ghostpdf.c#L396
   * outprintf(ctx->memory, "\n    Page Spot colors: \n");
   * ```
   *
   * ```pdf/ghostpdf.c#L403
   * outprintf(ctx->memory, "        '%s'\n", str);
   * ```
   */
  const spotColors: string[] = [];
  if (rest.startsWith("\n    Page Spot colors: \n")) {
    rest = rest.slice("\n    Page Spot colors: \n".length);
    while (rest.startsWith("        '")) {
      const spotMatch = rest.match(/^ {8}'(.*?)'\n/);
      if (!spotMatch) {
        return null;
      }
      spotColors.push(spotMatch[1]);
      rest = rest.slice(spotMatch[0].length);
    }
  }

  /*
   * ```pdf/ghostpdf.c#L418
   * outprintf(ctx->memory, "\n    Fonts used: \n");
   * ```
   *
   * ```pdf/ghostpdf.c#L422-L424
   * outprintf(ctx->memory, "        ");
   * (void)dump_font(ctx, font_dict, true);
   * outprintf(ctx->memory, "\n");
   * ```
   */
  const fonts: Font[] = [];
  if (rest.startsWith("\n    Fonts used: \n")) {
    rest = rest.slice("\n    Fonts used: \n".length);
    // Parse each font (indented with 8 spaces)
    while (rest.startsWith("        ")) {
      const fontResult = parseFont(rest);
      if (fontResult === null) {
        return null;
      }
      rest = fontResult[0];
      fonts.push(fontResult[1]);
      if (!rest.startsWith("\n")) {
        return null;
      }
      rest = rest.slice(1);
    }
  }

  /*
   * ```pdf/ghostpdf.c#L435
   * outprintf(ctx->memory, "\n\n");
   * ```
   */
  if (!rest.startsWith("\n\n")) {
    return null;
  }
  rest = rest.slice(2);

  return [
    rest,
    {
      userUnit,
      mediaBox,
      cropBox,
      bleedBox,
      trimBox,
      artBox,
      rotate,
      usesTransparencyFeatures,
      containsAnnotations,
      spotColors,
      fonts,
    },
  ];
}

type PDFInfo = {
  metadata: Readonly<Metadata>;
  pages: readonly Page[];
};

export function parsePDFInfo(input: string): Readonly<PDFInfo> | null {
  let rest = input;

  const metadataResult = parseMetadata(rest);
  if (metadataResult === null) {
    return null;
  }
  rest = metadataResult[0];
  const metadata = metadataResult[1];

  /*
   * ```pdf/ghostpdf.c#L952-L962
   * for (i=0;i < ctx->num_pages;i++) {
   *     ...
   *     if (ctx->args.pdfinfo)
   *         code = pdfi_output_page_info(ctx, i);
   * ```
   * 
   * ```pdf/ghostpdf.c#L313
   * outprintf(ctx->memory, "Page %"PRIi64"", page_num + 1);
   * ```
   */
  const pages: Page[] = [];
  while (rest.match(/^Page \d+/)) {
    const pageHeaderMatch = rest.match(/^Page \d+/);
    if (!pageHeaderMatch) {
      return null;
    }
    rest = rest.slice(pageHeaderMatch[0].length);

    const pageResult = parsePage(rest);
    if (pageResult === null) {
      return null;
    }
    rest = pageResult[0];
    pages.push(pageResult[1]);
  }

  return { metadata, pages };
}
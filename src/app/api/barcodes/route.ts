import { readFileSync } from "node:fs";
import { join } from "node:path";
import bwipjs from "bwip-js/node";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

const barcodeFontsDirectory = join(process.cwd(), "public", "fonts", "barcode");
bwipjs.loadFont(
  "Arimo",
  readFileSync(join(barcodeFontsDirectory, "Arimo", "Arimo.ttf")),
);
bwipjs.loadFont(
  "Cousine",
  readFileSync(join(barcodeFontsDirectory, "Cousine", "Cousine.ttf")),
);
bwipjs.loadFont(
  "Roboto",
  readFileSync(join(barcodeFontsDirectory, "Roboto", "Roboto.ttf")),
);
bwipjs.loadFont(
  "Lora",
  readFileSync(join(barcodeFontsDirectory, "Lora", "Lora.ttf")),
);
bwipjs.loadFont(
  "Carlito",
  readFileSync(join(barcodeFontsDirectory, "Carlito", "Carlito.ttf")),
);
bwipjs.loadFont(
  "OpenSans",
  readFileSync(join(barcodeFontsDirectory, "OpenSans", "OpenSans.ttf")),
);
bwipjs.loadFont(
  "Montserrat",
  readFileSync(join(barcodeFontsDirectory, "Montserrat", "Montserrat.ttf")),
);
bwipjs.loadFont(
  "Tinos",
  readFileSync(join(barcodeFontsDirectory, "Tinos", "Tinos.ttf")),
);
bwipjs.loadFont(
  "Inconsolata",
  readFileSync(join(barcodeFontsDirectory, "Inconsolata", "Inconsolata.ttf")),
);

const formats = new Map(bwipjs.symbolList.map((format) => [format.bcid, format]));
const noStoreHeaders = { "Cache-Control": "private, no-store" };
const reservedOptions = new Set([
  "backgroundcolor",
  "barcolor",
  "bcid",
  "includecheckintext",
  "includetext",
  "scale",
  "text",
  "textfont",
  "textyoffset",
]);
const supportedTextFonts = new Set([
  "Arimo",
  "Carlito",
  "Cousine",
  "Inconsolata",
  "Lora",
  "Montserrat",
  "OpenSans",
  "OCR-A",
  "OCR-B",
  "Roboto",
  "Tinos",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function barcodeCategory(bcid: string) {
  if (
    /qrcode|datamatrix|pdf417|aztec|hanxin|maxicode|dotcode|codeone|gridmatrix|micropdf|codablock|ultracode|vericode|d3aqr/i.test(
      bcid,
    )
  ) {
    return "2D and stacked";
  }
  if (/post|mail|planet|fimb|kix|rm4scc|auspost|japanpost|korea/i.test(bcid)) {
    return "Postal";
  }
  if (/ean|upc|isbn|ismn|issn|gs1|databar|sscc|hibc|pzn/i.test(bcid)) {
    return "Retail and logistics";
  }
  if (/code|codabar|2of5|itf|pharma|msi|plessey/i.test(bcid)) {
    return "Linear";
  }
  return "Specialty";
}

async function authorizationError() {
  const session = await auth();
  if (!session?.user.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { emailVerified: true },
  });
  if (!user?.emailVerified) {
    return NextResponse.json(
      { error: "Verified account required" },
      { status: 403 },
    );
  }
  return null;
}

function parseOptionTokens(
  value: string,
  rejectReservedOptions = false,
): Record<string, string | number | boolean> | null {
  if (value.length > 512) return null;
  const parsed: Record<string, string | number | boolean> = Object.create(null);
  for (const token of value.trim().split(/\s+/).filter(Boolean)) {
    if (token.length > 128) return null;
    const separator = token.indexOf("=");
    const name = separator < 0 ? token : token.slice(0, separator);
    const rawValue = separator < 0 ? null : token.slice(separator + 1);
    if (
      !/^[a-z][a-z0-9_]*$/i.test(name) ||
      (rejectReservedOptions && reservedOptions.has(name.toLowerCase()))
    ) {
      return null;
    }
    if (rawValue === null) {
      parsed[name] = true;
    } else if (/^(true|false)$/i.test(rawValue)) {
      parsed[name] = rawValue.toLowerCase() === "true";
    } else if (rawValue.trim() !== "" && Number.isFinite(Number(rawValue))) {
      parsed[name] = Number(rawValue);
    } else {
      parsed[name] = rawValue;
    }
  }
  return parsed;
}

function barcodeRenderErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message.trim() : "";
  const bwippError = message.match(/^bwipp\.[^:]+:\s*(.*)$/i);
  if (bwippError) {
    const details = bwippError[1].trim();
    if (/check.?digit|checksum/i.test(details)) {
      return "The check digit doesn't match. Check the barcode value and try again.";
    }
    if (/too (?:long|large)|exceeds? (?:the )?(?:maximum|limit)/i.test(details)) {
      return "This value is too long for the selected barcode format. Shorten it and try again.";
    }
    if (/invalid.?option|not a realtype/i.test(details)) {
      return "The selected barcode format has incompatible settings. Choose another format and try again.";
    }
    return details ||
      "This value doesn't match the selected barcode format. Check it and try again.";
  }
  if (
    !message ||
    /^(?:TypeError|ReferenceError|RangeError):|Cannot read properties|is not defined/i.test(
      message,
    )
  ) {
    return "This value could not be encoded for the selected barcode format. Check the data and try again.";
  }
  return message;
}

export async function GET() {
  const denied = await authorizationError();
  if (denied) return denied;

  return NextResponse.json(
    {
      formats: bwipjs.symbolList.map(({ bcid, desc, text }) => ({
        bcid,
        description: desc,
        example: text,
        category: barcodeCategory(bcid),
      })),
    },
    { headers: noStoreHeaders },
  );
}

export async function POST(request: Request) {
  const denied = await authorizationError();
  if (denied) return denied;

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 8192) {
    return NextResponse.json(
      { error: "Barcode request is too large." },
      { status: 413, headers: noStoreHeaders },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Send a valid JSON barcode request." },
      { status: 400, headers: noStoreHeaders },
    );
  }

  if (!isRecord(body)) {
    return NextResponse.json(
      { error: "Barcode request must be an object." },
      { status: 400, headers: noStoreHeaders },
    );
  }

  const bcid = typeof body.bcid === "string" ? body.bcid : "";
  const text = typeof body.text === "string" ? body.text : "";
  const format = formats.get(bcid);
  const scale = body.scale;
  const output = body.output;
  const includeText = true;
  const textFont = body.textFont === undefined ? "OCR-B" : body.textFont;
  const barColor = body.barColor;
  const backgroundColor = body.backgroundColor;
  if (
    (body.advancedOptions !== undefined &&
      typeof body.advancedOptions !== "string")
  ) {
    return NextResponse.json(
      { error: "Barcode options have an invalid type." },
      { status: 400, headers: noStoreHeaders },
    );
  }
  const advancedOptions = typeof body.advancedOptions === "string"
    ? body.advancedOptions
    : "";

  if (!format) {
    return NextResponse.json(
      { error: "Choose a supported barcode format." },
      { status: 400, headers: noStoreHeaders },
    );
  }
  if (!text.trim() || text.length > 2048 || text.includes("\0")) {
    return NextResponse.json(
      { error: "Enter barcode data between 1 and 2,048 characters." },
      { status: 400, headers: noStoreHeaders },
    );
  }
  if (typeof textFont !== "string" || !supportedTextFonts.has(textFont)) {
    return NextResponse.json(
      { error: "Choose a supported human-readable text font." },
      { status: 400, headers: noStoreHeaders },
    );
  }
  if (
    typeof scale !== "number" ||
    !Number.isInteger(scale) ||
    scale < 1 ||
    scale > 8
  ) {
    return NextResponse.json(
      { error: "Scale must be a whole number from 1 to 8." },
      { status: 400, headers: noStoreHeaders },
    );
  }
  if (
    output !== "svg" &&
    output !== "png"
  ) {
    return NextResponse.json(
      { error: "Choose SVG or PNG output." },
      { status: 400, headers: noStoreHeaders },
    );
  }
  if (
    typeof barColor !== "string" ||
    !/^#[\da-f]{6}$/i.test(barColor) ||
    typeof backgroundColor !== "string" ||
    !/^#[\da-f]{6}$/i.test(backgroundColor)
  ) {
    return NextResponse.json(
      { error: "Choose valid foreground and background colors." },
      { status: 400, headers: noStoreHeaders },
    );
  }

  const defaultOptions = parseOptionTokens(format.opts);
  const customOptions = parseOptionTokens(advancedOptions, true);
  if (!defaultOptions || !customOptions) {
    return NextResponse.json(
      { error: "Barcode options contain an invalid or unsupported value." },
      { status: 400, headers: noStoreHeaders },
    );
  }

  const options = {
    ...defaultOptions,
    ...customOptions,
    bcid,
    text,
    scale,
    includetext: includeText,
    includecheckintext: true,
    textfont: textFont,
    textyoffset: -12,
    barcolor: barColor,
    backgroundcolor: backgroundColor,
  };

  try {
    if (output === "svg") {
      const svg = bwipjs.toSVG(options);
      if (svg.length > 4_000_000) {
        return NextResponse.json(
          { error: "The barcode is too large to export at this scale." },
          { status: 413, headers: noStoreHeaders },
        );
      }
      return new NextResponse(svg, {
        headers: {
          ...noStoreHeaders,
          "Content-Type": "image/svg+xml; charset=utf-8",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const png = await bwipjs.toBuffer(options);
    if (png.byteLength > 4_000_000) {
      return NextResponse.json(
        { error: "The barcode is too large to export at this scale." },
        { status: 413, headers: noStoreHeaders },
      );
    }
    return new NextResponse(new Uint8Array(png), {
      headers: {
        ...noStoreHeaders,
        "Content-Type": "image/png",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: barcodeRenderErrorMessage(error) },
      { status: 422, headers: noStoreHeaders },
    );
  }
}

import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";
import { PilotError, containsName } from "./engine.mjs";

// Pilot trim 210 mm square, 3 mm bleed on all sides in the print proof.
export function volumePDF(book, print = false) {
  const { cover, title, names, pages, dedication } = book;
  if (
    !cover ||
    !names?.length ||
    pages.length !== 12 ||
    pages.some((p) => !p.image) ||
    names.some(
      (n) =>
        !containsName(title, n) || pages.some((p) => !containsName(p.body, n)),
    )
  )
    throw new PilotError(
      "Confira as imagens e os nomes da capa à última página.",
    );
  const mm = 72 / 25.4,
    b = print ? 3 * mm : 0,
    w = 210 * mm + 2 * b;
  const doc = new PDFDocument({
    size: [w, w],
    margin: 0,
    autoFirstPage: false,
    info: { Title: title, Author: "WhizPic" },
  });
  doc.registerFont(
    "display",
    fileURLToPath(
      import.meta
        .resolve("@fontsource/fredoka-one/files/fredoka-one-latin-400-normal.woff"),
    ),
  );
  doc.registerFont(
    "body",
    fileURLToPath(
      import.meta
        .resolve("@fontsource/nunito/files/nunito-latin-600-normal.woff"),
    ),
  );
  const chunks = [];
  const done = new Promise((resolve, reject) => {
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  function sheet(color) {
    doc.addPage();
    if (print) doc.page.dictionary.data.TrimBox = [b, b, w - b, w - b];
    doc.rect(0, 0, w, w).fill(color);
  }
  function text(value, y, h, size, color, bold = false) {
    const opts = { align: "center", width: w - 2 * b - 80, lineGap: 2 };
    doc.font(bold ? "display" : "body").fillColor(color);
    while (size > 8 && doc.fontSize(size).heightOfString(value, opts) > h)
      size--;
    if (doc.fontSize(size).heightOfString(value, opts) > h)
      throw new PilotError("O texto excede a área de impressão.");
    doc.text(value, b + 40, y + (h - doc.heightOfString(value, opts)) / 2, {
      ...opts,
      height: h + 2,
    });
  }
  function draw(image, height) {
    const bytes = Buffer.from(image.split(",")[1], "base64");
    doc.image(bytes, 0, 0, {
      fit: [w, height],
      align: "center",
      valign: "center",
    });
  }
  const violet = "#291654",
    paper = "#fffbef",
    gold = "#ffce62";
  sheet(violet);
  draw(cover, w);
  doc
    .save()
    .fillOpacity(0.82)
    .rect(0, 0, w, b + 128)
    .fill(violet)
    .restore();
  text(title, b + 17, 96, 32, paper, true);
  sheet(violet);
  for (let r = 0; r < 6; r++)
    for (let c = 0; c < 6; c++) {
      const x = ((c + 0.5) * w) / 6,
        y = ((r + 0.5) * w) / 6;
      doc
        .polygon(
          [x, y - 13],
          [x + 4, y - 4],
          [x + 12, y],
          [x + 4, y + 4],
          [x, y + 13],
          [x - 4, y + 4],
          [x - 12, y],
          [x - 4, y - 4],
        )
        .fill((r + c) % 2 ? gold : "#7654bf");
    }
  sheet(paper);
  text("Dedicatória", b + 90, 58, 28, violet, true);
  text(
    dedication ||
      "Para " + new Intl.ListFormat("pt-BR").format(names) + ", com carinho.",
    b + 158,
    272,
    22,
    violet,
  );
  pages.forEach((p, i) => {
    sheet(paper);
    draw(p.image, (2 * w) / 3);
    text(p.body, (2 * w) / 3 + 12, w / 3 - b - 59, 19, violet);
    doc
      .moveTo(w / 2 - 58, w - b - 30)
      .lineTo(w / 2 - 22, w - b - 30)
      .moveTo(w / 2 + 22, w - b - 30)
      .lineTo(w / 2 + 58, w - b - 30)
      .lineWidth(1)
      .stroke("#b89bda");
    text(String(i + 1), w - b - 40, 20, 12, "#6541ad", true);
  });
  sheet(violet);
  text("WhizPic", w / 2 - 74, 70, 39, gold, true);
  text(title, w / 2, 105, 19, paper);
  doc.end();
  return done;
}

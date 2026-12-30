"use client";
import { PDFDocument } from "pdf-lib";
import QRCode from "qrcode";

export type QrPage = { heading: string; url: string; lines: string[] };
/** 端末のフォントで紙面を描いて PDF にする。店名や言語が変わってもフォントの同梱が要らない */
export async function qrPdf(shop: string, pages: QrPage[]) {
  await document.fonts.ready;
  const family = getComputedStyle(document.body).fontFamily;
  const pdf = await PDFDocument.create();
  const W = 1654, H = 2339; // A4 200dpi
  for (const p of pages) {
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d")!;
    const text = (s: string, y: number, size: number, weight = 700, color = "#17231f") => {
      x.fillStyle = color; x.textAlign = "center";
      do { x.font = `${weight} ${size}px ${family}`; } while (x.measureText(s).width > W - 200 && --size > 20);
      x.fillText(s, W / 2, y);
    };
    await document.fonts.load(`700 100px ${family}`, shop + p.heading + p.lines.join(""));
    x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
    x.fillStyle = "#115443"; x.fillRect(0, 0, W, 300);
    text(shop, 195, 110, 700, "#ffffff");
    text(p.heading, 600, 210);
    const qr = document.createElement("canvas");
    await QRCode.toCanvas(qr, p.url, { width: 1000, margin: 4, errorCorrectionLevel: "M" });
    x.drawImage(qr, (W - 1000) / 2, 700, 1000, 1000);
    p.lines.forEach((l, i) => text(l, 1850 + i * 105, 64));
    const png = await pdf.embedPng(c.toDataURL("image/png"));
    pdf.addPage([595.28, 841.89]).drawImage(png, { x: 0, y: 0, width: 595.28, height: 841.89 });
  }
  return new Blob([(await pdf.save()) as BlobPart], { type: "application/pdf" });
}
export function download(blob: Blob, name: string) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

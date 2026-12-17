"use client";

import { useMemo, useState } from "react";
import { FiDownload, FiPrinter } from "react-icons/fi";

function formatAmount(value: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export default function PlateCostCalculator({
  currency,
  customers,
  companyLogoUrl,
  ratePerSquareInch,
}: {
  currency: string;
  customers: { id: string; name: string; active: boolean }[];
  companyLogoUrl: string | null;
  ratePerSquareInch: number;
}) {
  const [length, setLength] = useState("");
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [colorCount, setColorCount] = useState("1");
  const [jobName, setJobName] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [reference, setReference] = useState("");
  const results = useMemo(() => {
    const boxLength = Number(length);
    const plateWidth = Number(width);
    const boxHeight = Number(height);
    const costPerSquareInch = ratePerSquareInch;
    const colors = Number(colorCount);
    if (
      !length.trim() || !width.trim() || !height.trim() ||
      !Number.isFinite(boxLength) || boxLength <= 0 ||
      !Number.isFinite(plateWidth) || plateWidth <= 0 ||
      !Number.isFinite(boxHeight) || boxHeight <= 0 ||
      !Number.isFinite(costPerSquareInch) || costPerSquareInch < 0 ||
      !Number.isInteger(colors) || colors < 1
    ) return null;

    const area = 2 * (
      boxLength * boxHeight +
      plateWidth * boxHeight
    );
    return {
      area,
      totalCost: area * costPerSquareInch * colors,
      colors,
    };
  }, [length, width, height, ratePerSquareInch, colorCount]);

  const printQuote = () => {
    const customer = customers.find((option) => option.id === customerId);
    if (!results || !customer || !jobName.trim()) return;
    const safe = (value: string) => value.replace(/[&<>\"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
    })[character] ?? character);
    const quoteNumber = reference.trim() || `OR-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}`;
    const printWindow = window.open("", "_blank", "width=900,height=700");
    if (!printWindow) return;
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${safe(quoteNumber)} quotation</title>
      <style>body{font:15px Arial,sans-serif;color:#17212b;margin:40px}.head{border-bottom:3px solid #b98b2f;padding-bottom:18px;display:flex;justify-content:space-between;align-items:center}.brand-logo{display:block;max-width:190px;max-height:72px;object-fit:contain;margin-bottom:14px}h1{margin:0 0 6px}p{color:#66717e}.details{margin:30px 0;display:grid;grid-template-columns:1fr 1fr;gap:18px}.details span{color:#66717e}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{text-align:left;padding:12px;border-bottom:1px solid #d7dde3}th{background:#f2f4f6}.num{text-align:right}.total{margin:24px 0 0 auto;width:280px;display:flex;justify-content:space-between;padding-top:14px;border-top:2px solid #17212b;font-size:19px;font-weight:bold}@media print{body{margin:16mm}}</style>
      </head><body><header class="head"><div>${companyLogoUrl ? `<img class="brand-logo" src="${safe(companyLogoUrl)}" alt="Company logo">` : ""}<h1>Origination quotation</h1><div>Plate cost</div></div><div><strong>${safe(quoteNumber)}</strong><br>${new Date().toLocaleDateString()}</div></header>
      <div class="details"><div><span>Customer</span><br><strong>${safe(customer.name)}</strong></div></div>
      <table><thead><tr><th>Description</th><th class="num">Amount</th></tr></thead><tbody><tr><td>${safe(jobName.trim())} - ${safe(length)} × ${safe(width)} × ${safe(height)} in Quote</td><td class="num">${safe(formatAmount(results.totalCost, currency))}</td></tr></tbody></table>
      <div class="total"><span>Quote total</span><span>${safe(formatAmount(results.totalCost, currency))}</span></div>
      <script>window.addEventListener("load",()=>window.print());</script></body></html>`);
    printWindow.document.close();
  };

  const downloadQuote = async () => {
    const customer = customers.find((option) => option.id === customerId);
    if (!results || !customer || !jobName.trim()) return;
    const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([612, 792]);
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const dark = rgb(0.09, 0.13, 0.17);
    const gold = rgb(0.73, 0.54, 0.18);
    const pdfText = (value: string) => value.replace(/[^\x20-\x7E]/g, "?");
    const quoteNumber = reference.trim() || `OR-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}`;
    let top = 730;

    if (companyLogoUrl) {
      try {
        const response = await fetch(companyLogoUrl);
        const logoBytes = await response.arrayBuffer();
        const contentType = response.headers.get("content-type") ?? "";
        const logo = contentType.includes("png")
          ? await pdf.embedPng(logoBytes)
          : contentType.includes("jpeg") || contentType.includes("jpg")
            ? await pdf.embedJpg(logoBytes)
            : null;
        if (logo) {
          const size = logo.scale(Math.min(180 / logo.width, 64 / logo.height));
          page.drawImage(logo, { x: 48, y: top - size.height, width: size.width, height: size.height });
          top -= size.height + 20;
        }
      } catch {
        // Continue without the logo if its format cannot be embedded in the PDF.
      }
    }

    page.drawText("Origination quotation", { x: 48, y: top, size: 22, font: bold, color: dark });
    page.drawText("Plate cost", { x: 48, y: top - 24, size: 12, font: regular, color: dark });
    page.drawText(quoteNumber, { x: 410, y: top, size: 11, font: bold, color: dark });
    page.drawText(new Date().toLocaleDateString(), { x: 410, y: top - 18, size: 10, font: regular, color: dark });
    top -= 55;
    page.drawLine({ start: { x: 48, y: top }, end: { x: 564, y: top }, thickness: 2, color: gold });
    top -= 36;
    page.drawText("Customer", { x: 48, y: top, size: 10, font: regular, color: dark });
    page.drawText(pdfText(customer.name), { x: 48, y: top - 17, size: 12, font: bold, color: dark, maxWidth: 480 });
    top -= 70;
    page.drawText("Description", { x: 48, y: top, size: 10, font: bold, color: dark });
    page.drawText(pdfText(`${jobName.trim()} - ${length} x ${width} x ${height} in Quote`), { x: 48, y: top - 22, size: 12, font: regular, color: dark, maxWidth: 390 });
    page.drawText("Amount", { x: 455, y: top, size: 10, font: bold, color: dark });
    page.drawText(formatAmount(results.totalCost, currency), { x: 430, y: top - 22, size: 12, font: regular, color: dark });
    top -= 70;
    page.drawLine({ start: { x: 340, y: top }, end: { x: 564, y: top }, thickness: 1.5, color: dark });
    page.drawText("Quote total", { x: 340, y: top - 25, size: 13, font: bold, color: dark });
    page.drawText(formatAmount(results.totalCost, currency), { x: 445, y: top - 25, size: 13, font: bold, color: dark });

    const bytes = await pdf.save();
    const fileUrl = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = fileUrl;
    link.download = `${quoteNumber}.pdf`;
    link.click();
    URL.revokeObjectURL(fileUrl);
  };

  return (
    <section className="production-panel production-plate-calculator" aria-labelledby="plate-cost-calculator-heading">
      <div className="production-panel-heading production-plate-calculator-heading">
        <div>
          <span className="production-panel-kicker">PLATE COSTING</span>
          <h2 id="plate-cost-calculator-heading">Plate cost calculator</h2>
        </div>
        <span className="production-plate-calculator-rate">Rate {formatAmount(ratePerSquareInch, currency)} / in²</span>
      </div>
      <div className="production-plate-calculator-inputs">
        <label className="production-order-booking-field">
          Job name
          <input onChange={(event) => setJobName(event.target.value)} placeholder="Enter job name" required value={jobName} />
        </label>
        <label className="production-order-booking-field">
          Length (in)
          <input min="0.01" onChange={(event) => setLength(event.target.value)} placeholder="e.g. 18" step="any" type="number" value={length} />
        </label>
        <label className="production-order-booking-field">
          Width (in)
          <input min="0.01" onChange={(event) => setWidth(event.target.value)} placeholder="e.g. 18" step="any" type="number" value={width} />
        </label>
        <label className="production-order-booking-field">
          Height (in)
          <input min="0.01" onChange={(event) => setHeight(event.target.value)} placeholder="e.g. 12" step="any" type="number" value={height} />
        </label>
        <label className="production-order-booking-field">
          Number of colours
          <input min="1" onChange={(event) => setColorCount(event.target.value)} step="1" type="number" value={colorCount} />
        </label>
      </div>
      <p className="production-plate-calculator-note">
        Print area is calculated as 2 × (length × height + width × height).
      </p>
      <div className="production-plate-calculator-results" aria-live="polite">
        <div><span>Total print area</span><strong>{results ? `${results.area.toLocaleString(undefined, { maximumFractionDigits: 2 })} in²` : "—"}</strong></div>
        <div><span>Configured rate</span><strong>{formatAmount(ratePerSquareInch, currency)}</strong></div>
        <div><span>Number of colours</span><strong>{Number.isInteger(Number(colorCount)) && Number(colorCount) > 0 ? colorCount : "—"}</strong></div>
        <div className="is-total"><span>Estimated plate cost</span><strong>{results ? formatAmount(results.totalCost, currency) : "Add dimensions"}</strong></div>
      </div>
      <div className="production-plate-calculator-inputs">
        <label className="production-order-booking-field">
          Customer
          <select onChange={(event) => setCustomerId(event.target.value)} required value={customerId}>
            <option value="">Select a customer</option>
            {customers.filter((customer) => customer.active).map((customer) => (
              <option key={customer.id} value={customer.id}>{customer.name}</option>
            ))}
          </select>
        </label>
        <label className="production-order-booking-field">
          Quote reference (optional)
          <input onChange={(event) => setReference(event.target.value)} placeholder="Auto-generated if blank" value={reference} />
        </label>
        <div className="production-plate-calculator-actions">
          <button
            className="production-plate-download-button"
            disabled={!results || !customerId || !jobName.trim()}
            onClick={downloadQuote}
            type="button"
          >
            <FiDownload aria-hidden="true" /> Download quote
          </button>
          <button className="production-plate-print-button" disabled={!results || !customerId || !jobName.trim()} onClick={printQuote} type="button">
            <FiPrinter aria-hidden="true" /> Print quote
          </button>
        </div>
      </div>
    </section>
  );
}

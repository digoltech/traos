export type ExportFormat = "csv" | "xlsx" | "pdf";

type ExportColumn = { header: string; values: string[] };

function safeCell(value: string) {
  // Keep spreadsheet applications from evaluating untrusted record text.
  return /^\s*[-=+@]/.test(value) && !/^\s*[+-]?\d+(?:\.\d+)?\s*$/.test(value)
    ? `'${value}`
    : value;
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadTable(
  title: string,
  columns: ExportColumn[],
  format: ExportFormat,
  suffix: string,
) {
  const filename = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${suffix}`;
  const headers = columns.map((column) => column.header);
  const rows = Array.from({ length: columns[0]?.values.length ?? 0 }, (_, index) =>
    columns.map((column) => String(column.values[index] ?? "")),
  );

  if (format === "csv") {
    const quote = (value: string) => `"${safeCell(value).replaceAll('"', '""')}"`;
    const csv = [headers, ...rows].map((row) => row.map(quote).join(",")).join("\r\n");
    saveBlob(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }), `${filename}.csv`);
    return;
  }

  if (format === "xlsx") {
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(title.slice(0, 31).replace(/[\\/*?:]/g, "-").replaceAll("[", "-").replaceAll("]", "-") || "Records");
    sheet.addRow(headers);
    for (const row of rows) sheet.addRow(row.map(safeCell));
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF132D3B" } };
    sheet.columns.forEach((column, index) => {
      column.width = Math.min(50, Math.max(14, headers[index].length + 3));
    });
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, rows.length + 1), column: headers.length } };
    const buffer = await workbook.xlsx.writeBuffer();
    saveBlob(new Blob([buffer as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${filename}.xlsx`);
    return;
  }

  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: columns.length > 7 ? "a3" : "a4" });
  const margin = 12;
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const width = (pageWidth - margin * 2) / Math.max(headers.length, 1);
  let y = 20;
  const drawHeader = () => {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.text(title, margin, 13);
    pdf.setFillColor(19, 45, 59);
    pdf.rect(margin, y - 4, pageWidth - margin * 2, 9, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(8);
    headers.forEach((header, index) => pdf.text(header.slice(0, 40), margin + index * width + 2, y + 1, { maxWidth: width - 4 }));
    pdf.setTextColor(20, 35, 45);
    pdf.setFont("helvetica", "normal");
    y += 10;
  };
  drawHeader();
  rows.forEach((row, rowIndex) => {
    pdf.setFontSize(8);
    const cells = row.map((value) => pdf.splitTextToSize(value || " ", width - 4).slice(0, 5) as string[]);
    const height = Math.max(8, ...cells.map((lines) => lines.length * 4 + 3));
    if (y + height > pageHeight - margin) {
      pdf.addPage();
      y = 20;
      drawHeader();
    }
    if (rowIndex % 2 === 0) {
      pdf.setFillColor(244, 247, 248);
      pdf.rect(margin, y - 4, pageWidth - margin * 2, height, "F");
    }
    cells.forEach((lines, index) => pdf.text(lines, margin + index * width + 2, y, { maxWidth: width - 4 }));
    y += height;
  });
  pdf.save(`${filename}.pdf`);
}

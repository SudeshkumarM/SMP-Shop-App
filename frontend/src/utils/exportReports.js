import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

const sanitizeFilename = (name) =>
  String(name || 'SMP_Report')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');

const formatCellValue = (value) => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toLocaleDateString('en-IN');
  return String(value);
};

/**
 * Download formatted Excel (.xlsx) report preserving exact database values and readable widths
 */
export const downloadExcelReport = ({
  filename = 'SMP_Report',
  sheetName = 'Report',
  columns = [],
  rows = []
}) => {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('No data available to export');
  }

  const sheetData = rows.map((row) => {
    if (columns.length === 0) return row;
    const formatted = {};
    columns.forEach((col) => {
      const raw = typeof col.accessor === 'function' ? col.accessor(row) : row[col.key];
      formatted[col.header] = raw ?? '';
    });
    return formatted;
  });

  const worksheet = XLSX.utils.json_to_sheet(sheetData);
  const headers = Object.keys(sheetData[0] || {});
  worksheet['!cols'] = headers.map((header) => {
    const maxLen = Math.max(
      header.length,
      ...sheetData.map((r) => String(r[header] ?? '').length)
    );
    return { wch: Math.min(Math.max(maxLen + 4, 12), 42) };
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, String(sheetName || 'Report').slice(0, 31));
  XLSX.writeFile(workbook, `${sanitizeFilename(filename)}.xlsx`);
};

/**
 * Download formatted multi-page PDF (.pdf) report with SMP header, timestamps, and non-overflowing tables
 */
export const downloadPdfReport = ({
  filename = 'SMP_Report',
  title = 'SMP Report',
  subtitle = '',
  columns = [],
  rows = [],
  summaryItems = []
}) => {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('No data available to export');
  }

  const resolvedColumns = columns.length > 0
    ? columns
    : Object.keys(rows[0]).map((key) => ({ header: key, key }));

  const orientation = resolvedColumns.length > 6 ? 'landscape' : 'portrait';
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const generatedText = `Generated on: ${new Date().toLocaleString('en-IN')}`;

  // Header Banner
  doc.setFillColor(23, 37, 84);
  doc.rect(0, 0, pageWidth, 24, 'F');

  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text('SMP SHOP APP', 14, 10);

  doc.setFontSize(11);
  doc.setTextColor(56, 189, 248);
  doc.text(title, 14, 17);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(226, 232, 240);
  doc.text(generatedText, pageWidth - 14, 10, { align: 'right' });
  if (subtitle) {
    doc.text(String(subtitle).slice(0, 90), pageWidth - 14, 17, { align: 'right' });
  }

  let startY = 30;

  if (Array.isArray(summaryItems) && summaryItems.length > 0) {
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    const summaryLine = summaryItems
      .map((item) => `${item.label}: ${item.value}`)
      .join('   |   ');
    const wrappedSummary = doc.splitTextToSize(summaryLine, pageWidth - 28);
    doc.text(wrappedSummary, 14, startY);
    startY += wrappedSummary.length * 5 + 3;
  }

  const head = [resolvedColumns.map((col) => col.header)];
  const body = rows.map((row) =>
    resolvedColumns.map((col) => {
      const val = typeof col.pdfValue === 'function'
        ? col.pdfValue(row)
        : typeof col.accessor === 'function'
          ? col.accessor(row)
          : row[col.key];
      return formatCellValue(val);
    })
  );

  autoTable(doc, {
    startY,
    head,
    body,
    theme: 'striped',
    showHead: 'everyPage',
    margin: { top: 28, left: 10, right: 10, bottom: 16 },
    styles: {
      fontSize: resolvedColumns.length > 8 ? 7.5 : 8.5,
      cellPadding: 2.5,
      overflow: 'linebreak',
      valign: 'middle',
      textColor: [15, 23, 42]
    },
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: [255, 255, 255],
      fontStyle: 'bold'
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    didDrawPage: (data) => {
      const pageCount = doc.internal.getNumberOfPages();
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `SMP Official Report  •  Page ${data.pageNumber} of ${pageCount}`,
        pageWidth / 2,
        pageHeight - 8,
        { align: 'center' }
      );
    }
  });

  doc.save(`${sanitizeFilename(filename)}.pdf`);
};

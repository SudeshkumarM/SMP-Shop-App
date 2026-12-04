import React, { useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import BarcodeVisual from '../common/BarcodeVisual';
import SmpLogo from '../common/SmpLogo';
import { useToast } from '../../context/ToastContext';

const PAPER_MODES = {
  A4: { label: 'A4 Standard', width: '100%', pageRule: 'A4 portrait', margin: '10mm' },
  '80MM': { label: '80mm Thermal', width: '80mm', pageRule: '80mm auto', margin: '2mm' },
  '58MM': { label: '58mm Thermal', width: '58mm', pageRule: '58mm auto', margin: '1.5mm' }
};

const InvoicePrintModal = ({ invoice, onClose }) => {
  const { addToast } = useToast();
  const [paperMode, setPaperMode] = useState('A4');
  const [bluetoothPrinting, setBluetoothPrinting] = useState(false);

  if (!invoice) return null;

  const isThermal = paperMode === '58MM' || paperMode === '80MM';
  const staffName = invoice.staffInfo?.fullName || invoice.staffId?.fullName;
  const formattedDateTime = new Date(invoice.createdAt || Date.now()).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  const handlePrint = () => {
    const modeSpec = PAPER_MODES[paperMode] || PAPER_MODES.A4;
    const styleId = 'smp-dynamic-print-page';
    let styleEl = document.getElementById(styleId);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@media print { @page { size: ${modeSpec.pageRule}; margin: ${modeSpec.margin}; } }`;
    window.print();
  };

  const buildEscPosBytes = () => {
    const lineChars = paperMode === '58MM' ? 32 : 42;
    const sep = '-'.repeat(lineChars);
    const padLine = (left, right) => {
      const l = String(left || '');
      const r = String(right || '');
      const spaces = Math.max(1, lineChars - l.length - r.length);
      return l.slice(0, Math.max(1, lineChars - r.length - 1)) + ' '.repeat(spaces) + r;
    };

    const lines = [
      '\x1B\x40', // ESC @ init
      '\x1B\x61\x01', // center
      `${invoice.shopInfo?.name || 'SMP Store'}\n`,
      ...(invoice.shopInfo?.address ? [`${invoice.shopInfo.address}\n`] : []),
      ...(invoice.shopInfo?.gstNumber ? [`GSTIN: ${invoice.shopInfo.gstNumber}\n`] : []),
      ...(invoice.shopInfo?.phone ? [`Tel: ${invoice.shopInfo.phone}\n`] : []),
      `${sep}\n`,
      '\x1B\x61\x00', // left align
      `Inv: ${invoice.invoiceNumber}\n`,
      `Date: ${formattedDateTime}\n`,
      `Cust: ${invoice.customerInfo?.name || 'Walk-in'} (${invoice.customerInfo?.phone || 'N/A'})\n`,
      `Pay: ${invoice.paymentMethod} (${invoice.paymentStatus || 'PAID'})\n`,
      `${sep}\n`,
      ...(invoice.items || []).flatMap((item) => [
        `${item.productName}\n`,
        `${padLine(`  ${item.quantity} x Rs.${Number(item.unitPrice || 0).toFixed(2)} (GST ${Number(item.gstPercent || 0)}%)`, `Rs.${Number(item.totalAmount || 0).toFixed(2)}`)}\n`
      ]),
      `${sep}\n`,
      `${padLine('Subtotal:', `Rs.${Number(invoice.subtotal || 0).toFixed(2)}`)}\n`,
      ...(invoice.totalDiscount > 0 ? [`${padLine('Discount:', `-Rs.${Number(invoice.totalDiscount || 0).toFixed(2)}`)}\n`] : []),
      `${padLine('CGST:', `Rs.${Number(invoice.cgstAmount || 0).toFixed(2)}`)}\n`,
      `${padLine('SGST:', `Rs.${Number(invoice.sgstAmount || 0).toFixed(2)}`)}\n`,
      ...(invoice.deliveryCharge > 0 ? [`${padLine('Delivery:', `Rs.${Number(invoice.deliveryCharge || 0).toFixed(2)}`)}\n`] : []),
      `${padLine('GRAND TOTAL:', `Rs.${Number(invoice.grandTotal || 0).toFixed(2)}`)}\n`,
      `${sep}\n`,
      '\x1B\x61\x01',
      'Thank you for shopping at SMP!\n\n\n\x1D\x56\x41\x03'
    ];
    return new TextEncoder().encode(lines.join(''));
  };

  const handleBluetoothPrint = async () => {
    if (!navigator.bluetooth?.requestDevice) {
      addToast(
        'Direct Web Bluetooth is unsupported on this browser/OS. Pair your USB, Network, or Bluetooth receipt printer in your OS and click Print Bill instead.',
        'warning'
      );
      return;
    }

    setBluetoothPrinting(true);
    try {
      const device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb', '49535343-fe7d-4ae5-8fa9-9fafd205e455']
      });
      const server = await device.gatt.connect();
      const services = await server.getPrimaryServices();
      let writableChar = null;
      for (const service of services) {
        const chars = await service.getCharacteristics();
        writableChar = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
        if (writableChar) break;
      }
      if (!writableChar) {
        addToast('Connected Bluetooth device does not expose a printable GATT characteristic. Use OS System Print instead.', 'warning');
        return;
      }

      const payload = buildEscPosBytes();
      const chunkSize = 180;
      for (let i = 0; i < payload.length; i += chunkSize) {
        await writableChar.writeValue(payload.slice(i, i + chunkSize));
      }
      addToast(`Receipt sent to Bluetooth printer "${device.name || 'Printer'}"`, 'success');
    } catch (err) {
      if (err?.name !== 'NotFoundError') {
        addToast(err?.message || 'Bluetooth printer connection was cancelled or failed. Use Print Bill for OS-paired printers.', 'warning');
      }
    } finally {
      setBluetoothPrinting(false);
    }
  };

  const handleDownloadPdf = () => {
    const doc = new jsPDF({
      format: isThermal ? [paperMode === '58MM' ? 58 : 80, 210] : 'a4',
      unit: 'mm'
    });

    if (isThermal) {
      const pageW = paperMode === '58MM' ? 58 : 80;
      const m = 3;
      let y = 8;
      doc.setFontSize(paperMode === '58MM' ? 10 : 12);
      doc.setTextColor(17, 24, 39);
      doc.text(invoice.shopInfo?.name || 'SMP Store', pageW / 2, y, { align: 'center' });
      y += 4.5;
      doc.setFontSize(7.5);
      if (invoice.shopInfo?.address) {
        const addrLines = doc.splitTextToSize(invoice.shopInfo.address, pageW - m * 2);
        doc.text(addrLines, pageW / 2, y, { align: 'center' });
        y += addrLines.length * 3.5;
      }
      if (invoice.shopInfo?.gstNumber) {
        doc.text(`GSTIN: ${invoice.shopInfo.gstNumber}`, pageW / 2, y, { align: 'center' });
        y += 3.5;
      }
      if (invoice.shopInfo?.phone) {
        doc.text(`Tel: ${invoice.shopInfo.phone}`, pageW / 2, y, { align: 'center' });
        y += 3.5;
      }
      doc.line(m, y, pageW - m, y);
      y += 4;
      doc.text(`Inv: ${invoice.invoiceNumber}`, m, y); y += 3.5;
      doc.text(`Date: ${formattedDateTime}`, m, y); y += 3.5;
      doc.text(`Cust: ${invoice.customerInfo?.name || 'Walk-in'}`, m, y); y += 3.5;
      doc.text(`Pay: ${invoice.paymentMethod} (${invoice.paymentStatus || 'PAID'})`, m, y); y += 3.5;
      doc.line(m, y, pageW - m, y); y += 3.5;

      autoTable(doc, {
        startY: y,
        margin: { left: m, right: m },
        head: [['Item', 'Qty', 'Amt']],
        body: (invoice.items || []).map((it) => [
          `${it.productName} (${Number(it.gstPercent || 0)}% GST)`,
          String(it.quantity),
          `Rs.${Number(it.totalAmount || 0).toFixed(2)}`
        ]),
        theme: 'plain',
        styles: { fontSize: 7, cellPadding: 0.8 },
        headStyles: { fontStyle: 'bold' },
        columnStyles: { 1: { halign: 'center', cellWidth: 8 }, 2: { halign: 'right', cellWidth: 16 } }
      });

      y = doc.lastAutoTable.finalY + 4;
      doc.setFontSize(8);
      doc.text(`Subtotal: Rs.${Number(invoice.subtotal || 0).toFixed(2)}`, pageW - m, y, { align: 'right' }); y += 4;
      if (invoice.totalDiscount > 0) {
        doc.text(`Discount: -Rs.${Number(invoice.totalDiscount || 0).toFixed(2)}`, pageW - m, y, { align: 'right' }); y += 4;
      }
      doc.text(`CGST: Rs.${Number(invoice.cgstAmount || 0).toFixed(2)}`, pageW - m, y, { align: 'right' }); y += 4;
      doc.text(`SGST: Rs.${Number(invoice.sgstAmount || 0).toFixed(2)}`, pageW - m, y, { align: 'right' }); y += 4;
      if (invoice.deliveryCharge > 0) {
        doc.text(`Delivery: Rs.${Number(invoice.deliveryCharge || 0).toFixed(2)}`, pageW - m, y, { align: 'right' }); y += 4;
      }
      doc.setFontSize(9.5);
      doc.text(`TOTAL: Rs.${Number(invoice.grandTotal || 0).toFixed(2)}`, pageW - m, y, { align: 'right' }); y += 6;
      doc.setFontSize(7);
      doc.text('Thank you for shopping at SMP!', pageW / 2, y, { align: 'center' });
      doc.save(`${invoice.invoiceNumber}_${paperMode}.pdf`);
      return;
    }

    // Standard A4 PDF
    doc.setFontSize(18);
    doc.setTextColor(37, 99, 235);
    doc.text(invoice.shopInfo?.name || 'SMP Store', 14, 20);

    doc.setFontSize(9);
    doc.setTextColor(100);
    if (invoice.shopInfo?.address) doc.text(invoice.shopInfo.address, 14, 26);
    const shopContacts = [
      invoice.shopInfo?.gstNumber ? `GSTIN: ${invoice.shopInfo.gstNumber}` : '',
      invoice.shopInfo?.phone ? `Phone: ${invoice.shopInfo.phone}` : ''
    ].filter(Boolean).join(' | ');
    if (shopContacts) doc.text(shopContacts, 14, 31);
    if (invoice.branchInfo?.name) doc.text(`Branch: ${invoice.branchInfo.name}`, 14, 36);

    doc.setDrawColor(200);
    doc.line(14, 40, 196, 40);

    doc.setFontSize(14);
    doc.setTextColor(30);
    doc.text('TAX INVOICE', 14, 47);

    doc.setFontSize(10);
    doc.text(`Invoice No: ${invoice.invoiceNumber}`, 14, 54);
    doc.text(`Date & Time: ${formattedDateTime}`, 14, 60);
    doc.text(`Payment: ${invoice.paymentMethod} (${invoice.paymentStatus || 'PAID'})`, 14, 66);

    doc.text(`Customer: ${invoice.customerInfo?.name || 'Walk-in'}`, 120, 54);
    doc.text(`Phone: ${invoice.customerInfo?.phone || 'N/A'}`, 120, 60);
    if (staffName) doc.text(`Staff: ${staffName}`, 120, 66);

    const tableRows = (invoice.items || []).map((item, idx) => [
      idx + 1,
      item.productName,
      item.quantity,
      `Rs.${Number(item.unitPrice || 0).toFixed(2)}`,
      `${Number(item.gstPercent || 0)}%`,
      `Rs.${Number(item.totalAmount || 0).toFixed(2)}`
    ]);

    autoTable(doc, {
      startY: 74,
      head: [['#', 'Item Description', 'Qty', 'Unit Price', 'GST %', 'Total Amount']],
      body: tableRows,
      theme: 'striped',
      headStyles: { fillColor: [40, 116, 240] }
    });

    const finalY = doc.lastAutoTable.finalY + 10;
    doc.setFontSize(10);
    doc.text(`Subtotal: Rs.${Number(invoice.subtotal || 0).toFixed(2)}`, 140, finalY);
    doc.text(`Discount: Rs.${Number(invoice.totalDiscount || 0).toFixed(2)}`, 140, finalY + 6);
    doc.text(`CGST: Rs.${Number(invoice.cgstAmount || 0).toFixed(2)}`, 140, finalY + 12);
    doc.text(`SGST: Rs.${Number(invoice.sgstAmount || 0).toFixed(2)}`, 140, finalY + 18);
    if (invoice.deliveryCharge > 0) {
      doc.text(`Delivery: Rs.${Number(invoice.deliveryCharge || 0).toFixed(2)}`, 140, finalY + 24);
    }

    doc.setFontSize(12);
    doc.setTextColor(37, 99, 235);
    doc.text(`Grand Total: Rs.${Number(invoice.grandTotal || 0).toFixed(2)}`, 140, finalY + 32);

    let thankYouY = finalY + 42;
    const cashReceived = Number(invoice.paymentDetails?.amountReceived);
    const changeReturned = Number(invoice.paymentDetails?.changeDue);
    if (
      invoice.paymentMethod === 'POS_CASH' &&
      Number.isFinite(cashReceived) &&
      Number.isFinite(changeReturned)
    ) {
      doc.setFontSize(10);
      doc.setTextColor(30);
      doc.text(`Cash Received: Rs.${cashReceived.toFixed(2)}`, 140, finalY + 39);
      doc.text(`Change Returned: Rs.${changeReturned.toFixed(2)}`, 140, finalY + 45);
      thankYouY = finalY + 55;
    }

    doc.setFontSize(8);
    doc.setTextColor(150);
    doc.text('Thank you for your purchase.', 14, thankYouY);

    doc.save(`${invoice.invoiceNumber}.pdf`);
  };

  const renderDeliveryBadge = () => {
    if (!invoice.deliveryStatus) return null;
    if (invoice.deliveryStatus.includes('WhatsApp')) {
      return (
        <span className="badge bg-success-subtle text-success border border-success px-2 py-1">
          <i className="bi bi-whatsapp me-1"></i> {invoice.deliveryStatus}
        </span>
      );
    }
    if (invoice.deliveryStatus.includes('SMS')) {
      return (
        <span className="badge bg-info-subtle text-info border border-info px-2 py-1">
          <i className="bi bi-chat-dots me-1"></i> {invoice.deliveryStatus}
        </span>
      );
    }
    return (
      <span className="badge bg-warning-subtle text-warning border border-warning px-2 py-1">
        <i className="bi bi-exclamation-circle me-1"></i> {invoice.deliveryStatus}
      </span>
    );
  };

  return (
    <div className="modal show d-block bg-dark bg-opacity-75 fade-in" tabIndex="-1" role="dialog" style={{ zIndex: 1050 }}>
      <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
        <div className="modal-content shadow-lg border-0 rounded-4" style={{ backgroundColor: '#10243D', color: '#FFFFFF' }}>
          <div className="modal-header border-0 py-3 px-4 no-print flex-wrap gap-2" style={{ backgroundColor: '#071426', borderBottom: '1px solid #293D58' }}>
            <h5 className="modal-title fw-bold d-flex align-items-center gap-2 text-white mb-0">
              <SmpLogo height={30} framed={false} />
              <span>Tax Invoice Preview</span>
            </h5>
            <div className="d-flex align-items-center flex-wrap gap-2">
              <div className="btn-group btn-group-sm" role="group" aria-label="Printer paper format">
                {Object.entries(PAPER_MODES).map(([key, spec]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPaperMode(key)}
                    className={`btn ${paperMode === key ? 'btn-primary' : 'btn-outline-light'}`}
                  >
                    {spec.label}
                  </button>
                ))}
              </div>
              {renderDeliveryBadge()}
              <button type="button" className="btn-close btn-close-white" onClick={onClose}></button>
            </div>
          </div>

          <div className="modal-body p-3 p-md-4 d-flex flex-column align-items-center" style={{ backgroundColor: '#071426' }}>
            <div className="w-100 text-center small mb-3 no-print" style={{ color: '#94A3B8' }}>
              Compatible with <strong>58mm / 80mm Thermal Receipt Printers</strong>, <strong>Standard A4</strong>, USB, Network, and OS-paired Bluetooth printers via Print Bill.
            </div>

            {/* Printable Invoice Container */}
            <div
              id="printable-invoice"
              data-paper-mode={paperMode}
              className={`bg-white text-dark border rounded-3 shadow-sm smp-printable-receipt ${
                paperMode === '58MM'
                  ? 'smp-receipt-58mm'
                  : paperMode === '80MM'
                    ? 'smp-receipt-80mm'
                    : 'smp-receipt-a4 w-100 p-4'
              }`}
            >
              {/* Header */}
              {isThermal ? (
                <div className="text-center border-bottom pb-2 mb-2">
                  <div className="mb-1 d-flex justify-content-center">
                    <SmpLogo height={paperMode === '58MM' ? 32 : 38} />
                  </div>
                  <div className="fw-bold" style={{ fontSize: paperMode === '58MM' ? '12px' : '14px' }}>
                    {invoice.shopInfo?.name || 'SMP Store'}
                  </div>
                  {invoice.branchInfo?.name && (
                    <div style={{ fontSize: '10px' }}>Branch: {invoice.branchInfo.name}</div>
                  )}
                  {invoice.shopInfo?.address && (
                    <div style={{ fontSize: '9.5px' }}>{invoice.shopInfo.address}</div>
                  )}
                  {(invoice.shopInfo?.gstNumber || invoice.shopInfo?.phone) && (
                    <div style={{ fontSize: '9.5px' }}>
                      {invoice.shopInfo?.gstNumber && <span>GSTIN: {invoice.shopInfo.gstNumber} </span>}
                      {invoice.shopInfo?.phone && <span>Tel: {invoice.shopInfo.phone}</span>}
                    </div>
                  )}
                  <div className="fw-bold text-uppercase mt-1" style={{ fontSize: '10px', letterSpacing: '0.06em' }}>
                    TAX INVOICE
                  </div>
                </div>
              ) : (
                <div className="d-flex justify-content-between align-items-start border-bottom pb-3 mb-3 flex-wrap gap-2">
                  <div className="d-flex align-items-start gap-3">
                    <SmpLogo height={48} />
                    <div>
                      <h3 className="brand-font fw-bold text-primary mb-1">
                        {invoice.shopInfo?.name || 'SMP Store'}
                      </h3>
                      {invoice.shopInfo?.address && (
                        <p className="text-secondary small mb-1">{invoice.shopInfo.address}</p>
                      )}
                      {(invoice.shopInfo?.gstNumber || invoice.shopInfo?.phone) && (
                        <p className="text-secondary small mb-0">
                          {invoice.shopInfo?.gstNumber && <><strong>GSTIN:</strong> {invoice.shopInfo.gstNumber}</>}
                          {invoice.shopInfo?.gstNumber && invoice.shopInfo?.phone && ' | '}
                          {invoice.shopInfo?.phone && <><strong>Phone:</strong> {invoice.shopInfo.phone}</>}
                        </p>
                      )}
                      {invoice.branchInfo?.name && (
                        <p className="text-secondary small mb-0">
                          <strong>Branch:</strong> {invoice.branchInfo.name}
                          {invoice.branchInfo.address ? ` - ${invoice.branchInfo.address}` : ''}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-end">
                    <span className="badge bg-primary-subtle text-primary fs-6 px-3 py-2 rounded-pill">
                      TAX INVOICE
                    </span>
                    <div className="mt-2 text-muted small">
                      <strong>Invoice #:</strong> {invoice.invoiceNumber}
                    </div>
                    <div className="text-muted small">
                      <strong>Date & Time:</strong> {formattedDateTime}
                    </div>
                  </div>
                </div>
              )}

              {/* Customer & Billing Meta */}
              {isThermal ? (
                <div className="border-bottom pb-2 mb-2" style={{ fontSize: paperMode === '58MM' ? '9.5px' : '10.5px', lineHeight: 1.35 }}>
                  <div><strong>Inv #:</strong> {invoice.invoiceNumber}</div>
                  <div><strong>Date:</strong> {formattedDateTime}</div>
                  <div><strong>Customer:</strong> {invoice.customerInfo?.name || 'Walk-in'} ({invoice.customerInfo?.phone || 'N/A'})</div>
                  <div><strong>Pay:</strong> {invoice.paymentMethod} · {invoice.paymentStatus || 'PAID'}</div>
                  {staffName && <div><strong>Cashier:</strong> {staffName}</div>}
                </div>
              ) : (
                <div className="row g-3 small mb-4 bg-light p-3 rounded-2">
                  <div className="col-sm-6">
                    <div className="text-muted text-uppercase fw-bold" style={{ fontSize: '0.72rem' }}>Billed To:</div>
                    <div className="fw-bold fs-6">{invoice.customerInfo?.name || 'Walk-in Customer'}</div>
                    <div>Phone: {invoice.customerInfo?.phone || 'N/A'}</div>
                    {invoice.customerInfo?.email && <div>Email: {invoice.customerInfo.email}</div>}
                  </div>
                  <div className="col-sm-6 text-sm-end">
                    <div className="text-muted text-uppercase fw-bold" style={{ fontSize: '0.72rem' }}>Payment Details:</div>
                    <div><strong>Method:</strong> {invoice.paymentMethod}</div>
                    <div>
                      <strong>Status:</strong>{' '}
                      <span className={`badge ${invoice.paymentStatus === 'PAID' ? 'bg-success' : 'bg-warning text-dark'}`}>
                        {invoice.paymentStatus || 'PAID'}
                      </span>
                    </div>
                    {staffName && <div><strong>Staff:</strong> {staffName}</div>}
                    {invoice.staffInfo?.staffId && <div><strong>Staff ID:</strong> {invoice.staffInfo.staffId}</div>}
                    {invoice.paymentDetails?.amountReceived !== undefined && (
                      <div><strong>Cash received:</strong> ₹{Number(invoice.paymentDetails.amountReceived).toFixed(2)}</div>
                    )}
                    {invoice.paymentDetails?.changeDue !== undefined && (
                      <div><strong>Change returned:</strong> ₹{Number(invoice.paymentDetails.changeDue).toFixed(2)}</div>
                    )}
                    {invoice.paymentDetails?.transactionRef && (
                      <div className="text-muted font-monospace small"><strong>UTR / Ref:</strong> {invoice.paymentDetails.transactionRef}</div>
                    )}
                  </div>
                </div>
              )}

              {/* Items Table */}
              <div className={isThermal ? 'mb-2' : 'table-responsive mb-4'}>
                <table className={`table table-sm align-middle text-dark mb-0 ${isThermal ? 'smp-thermal-table' : 'table-striped'}`}>
                  <thead className="table-light">
                    <tr>
                      {!isThermal && <th style={{ width: '5%' }}>#</th>}
                      <th>Item</th>
                      <th className="text-center">Qty</th>
                      <th className="text-end">Rate</th>
                      {!isThermal && <th className="text-end">GST</th>}
                      <th className="text-end">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(invoice.items || []).map((item, idx) => (
                      <tr key={idx}>
                        {!isThermal && <td>{idx + 1}</td>}
                        <td>
                          <div className="fw-semibold">{item.productName}</div>
                          <small className="text-muted">
                            {item.sku || 'N/A'} · GST {Number(item.gstPercent || 0)}%
                          </small>
                        </td>
                        <td className="text-center">{item.quantity}</td>
                        <td className="text-end">₹{Number(item.unitPrice || 0).toFixed(2)}</td>
                        {!isThermal && <td className="text-end">{Number(item.gstPercent || 0)}%</td>}
                        <td className="text-end fw-bold">₹{Number(item.totalAmount || 0).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Invoice Calculations */}
              <div className={isThermal ? 'border-top pt-2 mb-2' : 'row justify-content-end mb-4'}>
                <div className={isThermal ? '' : 'col-md-5 col-sm-7'}>
                  <div className="d-flex justify-content-between py-1 border-bottom small">
                    <span className="text-muted">Subtotal:</span>
                    <span className="fw-semibold">₹{Number(invoice.subtotal || 0).toFixed(2)}</span>
                  </div>
                  {invoice.totalDiscount > 0 && (
                    <div className="d-flex justify-content-between py-1 border-bottom small text-success">
                      <span>Discount:</span>
                      <span>-₹{Number(invoice.totalDiscount || 0).toFixed(2)}</span>
                    </div>
                  )}
                  <div className="d-flex justify-content-between py-1 border-bottom small">
                    <span className="text-muted">CGST:</span>
                    <span>₹{Number(invoice.cgstAmount || 0).toFixed(2)}</span>
                  </div>
                  <div className="d-flex justify-content-between py-1 border-bottom small">
                    <span className="text-muted">SGST:</span>
                    <span>₹{Number(invoice.sgstAmount || 0).toFixed(2)}</span>
                  </div>
                  {invoice.deliveryCharge > 0 && (
                    <div className="d-flex justify-content-between py-1 border-bottom small">
                      <span className="text-muted">Delivery:</span>
                      <span>₹{Number(invoice.deliveryCharge || 0).toFixed(2)}</span>
                    </div>
                  )}
                  <div className={`d-flex justify-content-between py-1 border-top fw-bold text-primary ${isThermal ? 'fs-6' : 'fs-5'}`}>
                    <span>Grand Total:</span>
                    <span>₹{Number(invoice.grandTotal || 0).toFixed(2)}</span>
                  </div>
                  {isThermal && invoice.paymentDetails?.amountReceived !== undefined && (
                    <div className="d-flex justify-content-between small mt-1">
                      <span>Cash / Change:</span>
                      <span>
                        ₹{Number(invoice.paymentDetails.amountReceived).toFixed(2)} / ₹{Number(invoice.paymentDetails.changeDue || 0).toFixed(2)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Barcode & Footer */}
              <div className="text-center pt-2 border-top">
                <BarcodeVisual
                  value={invoice.barcode || invoice.invoiceNumber}
                  width={paperMode === '58MM' ? 1.0 : 1.4}
                  height={isThermal ? 28 : 36}
                  displayValue={false}
                />
                <div className="small text-muted">{invoice.invoiceNumber}</div>
                <p className="small text-secondary mt-1 mb-0">
                  Thank you for your purchase.
                </p>
              </div>
            </div>
          </div>

          <div className="modal-footer border-0 py-3 px-4 d-flex flex-wrap justify-content-between gap-2 no-print" style={{ backgroundColor: '#10243D', borderTop: '1px solid #293D58' }}>
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onClose} style={{ borderColor: '#3b567d', color: '#DCEBFF' }}>
              Close
            </button>
            <div className="d-flex flex-wrap gap-2">
              {isThermal && (
                <button
                  type="button"
                  className="btn btn-outline-info btn-sm"
                  onClick={handleBluetoothPrint}
                  disabled={bluetoothPrinting}
                >
                  <i className="bi bi-bluetooth me-1"></i>
                  {bluetoothPrinting ? 'Connecting...' : 'Bluetooth POS Print'}
                </button>
              )}
              <button type="button" className="btn btn-outline-primary btn-sm" onClick={handleDownloadPdf} style={{ borderColor: '#3b82f6', color: '#60a5fa' }}>
                <i className="bi bi-file-earmark-pdf me-1"></i> Download PDF ({PAPER_MODES[paperMode].label})
              </button>
              <button type="button" className="btn btn-primary btn-sm fw-bold" onClick={handlePrint} style={{ backgroundColor: '#2563EB', borderColor: '#60a5fa' }}>
                <i className="bi bi-printer me-1"></i> Print Bill ({PAPER_MODES[paperMode].label})
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default InvoicePrintModal;

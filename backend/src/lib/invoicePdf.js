const PDFDocument = require('pdfkit');
const {
  colors,
  resolveInvoiceDomain,
  getInvoiceStatusMeta,
  formatInvoiceInterval,
  formatInvoiceCurrency,
  formatInvoiceDate,
  renderInvoiceLogo,
} = require('./invoicePdfHelpers');
const { roundCurrencyAmount } = require('../config/currencies');

function generateInvoicePdfBuffer(payment, plan, user, settings, frontendHost, protocol = 'https') {
  return new Promise((resolve, reject) => {
    (async () => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margins: { top: 0, bottom: 0, left: 0, right: 0 },
        });
        const buffers = [];
        doc.on('data', buffers.push.bind(buffers));
        doc.on('end', () => resolve(Buffer.concat(buffers)));
        doc.on('error', reject);
        doc.on('pageAdded', () => {
          doc.rect(0, 0, doc.page.width, doc.page.height).fill(colors.bg);
        });

        const { brand: rawBrand, siteUrl, address, supportEmail, host } = await resolveInvoiceDomain(settings, frontendHost);
        const brand = rawBrand || settings?.siteName || '';
        doc.rect(0, 0, doc.page.width, doc.page.height).fill(colors.bg);

        const margin = 40;
        const w = doc.page.width - margin * 2;
        let y = 30;
        await renderInvoiceLogo(doc, settings, host, protocol, margin, y, colors);

        if (brand) {
          doc.fillColor(colors.textPrimary).fontSize(20).font('Helvetica-Bold').text(brand, margin + 55, y + 4);
        }
        doc.fillColor(colors.textMuted).fontSize(10).font('Helvetica').text('Billing & Invoicing', margin + 55, y + (brand ? 26 : 14));

        const invoiceCfg = settings?.payments?.invoice || settings?.payments?.paypal || {};
        const currencyLocale = invoiceCfg.currencyLocale || settings?.payments?.paypal?.currencyLocale || 'en-US';
        const prefix = invoiceCfg.invoicePrefix || settings?.payments?.paypal?.invoicePrefix || 'INV-';
        const invoiceId = `${prefix}${String(payment.publicId).slice(-8).toUpperCase()}`;
        doc.fillColor(colors.orange).fontSize(10).font('Helvetica-Bold').text('INVOICE', doc.page.width - margin - 200, y + 4, { align: 'right', width: 200, characterSpacing: 1.5 });
        doc.fillColor(colors.textPrimary).fontSize(16).text(`#${invoiceId}`, doc.page.width - margin - 200, y + 18, { align: 'right', width: 200 });
        const formattedIssuedDate = formatInvoiceDate(payment.createdAt, currencyLocale, { year: 'numeric', month: 'long', day: 'numeric' });
        doc.fillColor(colors.textMuted).fontSize(10).font('Helvetica').text(`Issued ${formattedIssuedDate}`, doc.page.width - margin - 200, y + 38, { align: 'right', width: 200 });

        y += 70;
        doc.lineWidth(1).strokeColor(colors.border).moveTo(margin, y).lineTo(doc.page.width - margin, y).stroke();
        y += 30;

        const col2 = margin + w / 2;
        const businessVatId = invoiceCfg.businessVatId || settings?.payments?.paypal?.businessVatId || '';
        const providerDetails = payment.meta?.providerDetails || {};
        const isSubscription = Boolean(payment.meta?.isSubscription);
        doc.fillColor(colors.textMuted).fontSize(8).font('Helvetica-Bold').text('BILLED FROM', margin, y, { characterSpacing: 1.5 });
        let fromY = y + 15;
        if (brand) {
          doc.fillColor(colors.textPrimary).fontSize(11).text(brand, margin, fromY);
          fromY += 15;
        }
        if (address) {
          doc.fillColor(colors.mediumGray).fontSize(9).font('Helvetica').text(address, margin, fromY, { lineGap: 4 });
          fromY += 26;
        }
        if (businessVatId) doc.fillColor(colors.darkGrayLabel).fontSize(8).font('Helvetica').text(`Tax / VAT ID: ${businessVatId}`, margin, fromY);
        doc.fillColor(colors.textMuted).fontSize(8).font('Helvetica-Bold').text('ORDER DETAILS', col2, y, { characterSpacing: 1.5 });

        const drawInfoLine = (label, val, x, currY) => {
          doc.fillColor(colors.darkGrayLabel).fontSize(9).font('Helvetica').text(label, x, currY);
          doc.fillColor(colors.textSecondary).text(val, x + 80, currY, { width: w / 2 - 80, ellipsis: true, lineBreak: false });
        };
        const paymentTimestamp = providerDetails.capturedAt ? new Date(providerDetails.capturedAt) : new Date(payment.createdAt);
        const formattedTimeDate = formatInvoiceDate(paymentTimestamp, currencyLocale, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }, true);
        const providerLabel = String(payment.provider || '').charAt(0).toUpperCase() + String(payment.provider || '').slice(1);
        let detailY = y + 15;
        drawInfoLine('Date', formattedTimeDate, col2, detailY); detailY += 16;
        drawInfoLine('Provider', providerLabel, col2, detailY); detailY += 16;
        drawInfoLine('Payment ID', String(payment.publicId), col2, detailY); detailY += 16;
        if (isSubscription) {
          const subRef = payment.meta?.providerSubscriptionId || payment.meta?.subscriptionId || '';
          if (subRef) { drawInfoLine('Subscription', String(subRef), col2, detailY); detailY += 16; }
          if (payment.meta?.cycleNumber) { drawInfoLine('Cycle', `#${payment.meta.cycleNumber} (Auto-Renew)`, col2, detailY); detailY += 16; }
        } else if (payment.providerOrderId && !String(payment.providerOrderId).startsWith('sub:')) {
          drawInfoLine('Order ID', String(payment.providerOrderId), col2, detailY); detailY += 16;
        }
        if (payment.providerCaptureId) { drawInfoLine('Transaction', String(payment.providerCaptureId), col2, detailY); detailY += 16; }
        if (providerDetails.acquirerRef && providerDetails.acquirerRef !== payment.providerCaptureId) {
          drawInfoLine('Bank / Ref', String(providerDetails.acquirerRef), col2, detailY); detailY += 16;
        }
        if (providerDetails.payerCountry) { drawInfoLine('Country', String(providerDetails.payerCountry), col2, detailY); detailY += 16; }
        const hasFxSnapshot = Boolean(payment.baseCurrency && payment.baseCurrency !== payment.currency && payment.baseAmount != null && payment.exchangeRate);
        if (hasFxSnapshot) {
          drawInfoLine('FX Snapshot', `${formatInvoiceCurrency(payment.baseAmount, payment.baseCurrency, currencyLocale)} @ ${Number(payment.exchangeRate).toFixed(4)}`, col2, detailY); detailY += 16;
        }

        y = Math.max(fromY + 14, detailY + 12);
        const snapshot = payment.meta?.userSnapshot || {};
        const effectiveUser = user && (user.username || user.email) ? user : snapshot;
        const fullName = `${effectiveUser.firstName || ''} ${effectiveUser.lastName || ''}`.trim() || effectiveUser.username || 'Customer';
        doc.fillColor(colors.textMuted).fontSize(8).font('Helvetica-Bold').text('BILLED TO', margin, y, { characterSpacing: 1.5 });
        doc.fillColor(colors.textPrimary).fontSize(11).text(fullName, margin, y + 15);
        doc.fillColor(colors.mediumGray).fontSize(9).font('Helvetica').text(effectiveUser.email || '', margin, y + 30);

        const statusMeta = getInvoiceStatusMeta(payment.status);
        y += 60;
        doc.roundedRect(margin, y, w, 44, 8).fillAndStroke(statusMeta.bg, statusMeta.border);
        doc.save().translate(margin + 15, y + 14).scale(0.7).lineWidth(2).strokeColor(statusMeta.stroke);
        doc.path('M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z').stroke();
        if (String(payment.status || '').toUpperCase() === 'COMPLETED' || String(payment.status || '').toUpperCase() === 'PAID') {
          doc.path('M9 12l2 2 4-4').stroke();
        }
        doc.restore();

        doc.fillColor(statusMeta.text).fontSize(9).font('Helvetica-Bold').text(statusMeta.title, margin + 40, y + 12, { characterSpacing: 1 });
        doc.fillColor(colors.textMuted).fontSize(8).font('Helvetica').text(statusMeta.subtitle, margin + 40, y + 25);
        doc.fillColor(statusMeta.text).fontSize(13).text(statusMeta.badge, doc.page.width - margin - 100, y + 15, { align: 'right', width: 85 });

        y += 70;
        const tableTopY = y;
        doc.roundedRect(margin, y, w, 36, 8).fill(colors.tableHeaderBg);
        doc.rect(margin, y + 20, w, 16).fill(colors.tableHeaderBg);
        doc.moveTo(margin, y + 36).lineTo(margin + w, y + 36).stroke(colors.border);

        doc.fillColor(colors.textMuted).fontSize(8).font('Helvetica-Bold');
        doc.text('DESCRIPTION', margin + 20, y + 14, { characterSpacing: 1 });
        doc.text('INTERVAL', margin + 310, y + 14, { characterSpacing: 1 });
        doc.text('AMOUNT', margin + w - 130, y + 14, { align: 'right', width: 110, characterSpacing: 1 });

        y += 36;
        const itemY = y + 20;
        const isTopUp = payment.itemType === 'credit_topup';
        const itemTitle = isTopUp ? 'Credit Top-Up' : (plan?.name || 'Plan Purchase');
        const cycleNote = isSubscription && payment.meta?.cycleNumber ? `Subscription renewal · Cycle #${payment.meta.cycleNumber}` : '';
        const itemSubtitle = isTopUp
          ? `+${Number(payment.meta?.creditsToCredit || 0)} coins added to account`
          : (cycleNote || (plan?.description ? plan.description.substring(0, 60) : ''));

        doc.fillColor(colors.textPrimary).fontSize(11).font('Helvetica-Bold').text(itemTitle, margin + 20, itemY);
        if (itemSubtitle) doc.fillColor(colors.textMuted).fontSize(9).font('Helvetica').text(itemSubtitle, margin + 20, itemY + 16);

        let rx = margin + 20;
        let ry = itemY + 36;
        const maxRx = margin + 295;
        const drawResource = (lbl, val) => {
          doc.fontSize(8).font('Helvetica');
          const w1 = doc.widthOfString(lbl);
          doc.font('Helvetica-Bold');
          const w2 = doc.widthOfString(val);
          const totalW = w1 + 4 + w2 + 15;
          if (rx + totalW > maxRx) { rx = margin + 20; ry += 16; }
          doc.fillColor(colors.darkGrayLabel).fontSize(8).font('Helvetica').text(lbl, rx, ry);
          doc.fillColor(colors.mediumGray).font('Helvetica-Bold').text(val, rx + w1 + 4, ry);
          rx += totalW;
        };

        if (plan?.productContent) {
          const rec = plan.productContent.recurrentResources;
          if (rec?.cpuPercent) drawResource('CPU', `${rec.cpuPercent}%`);
          if (rec?.memoryMb) drawResource('Memory', `${rec.memoryMb} MB`);
          if (rec?.diskMb) drawResource('Disk', `${rec.diskMb} MB`);
          if (plan.productContent.databases) drawResource('Databases', `${plan.productContent.databases}`);
          if (plan.productContent.backups) drawResource('Backups', `${plan.productContent.backups}`);
          if (plan.productContent.serverLimit) drawResource('Servers', `${plan.productContent.serverLimit}`);
        }

        doc.fillColor(colors.textSecondary).fontSize(10).font('Helvetica').text(formatInvoiceInterval(payment, plan), margin + 310, itemY);

        const currency = payment.currency || 'USD';
        const fmt = (val) => formatInvoiceCurrency(val, currency, currencyLocale);
        const fmtBare = (val) => formatInvoiceCurrency(val, currency, currencyLocale, { codeBelow: true });
        const subtotal = Number(payment.amount || 0);
        const rawDiscountAmount = Number(payment.meta?.discountAmount || 0);
        const baseOriginal = hasFxSnapshot && rawDiscountAmount > 0
          ? roundCurrencyAmount(Number(payment.baseAmount) + rawDiscountAmount, payment.baseCurrency)
          : 0;
        const originalSubtotal = hasFxSnapshot && rawDiscountAmount > 0
          ? Math.max(subtotal, roundCurrencyAmount(baseOriginal * Number(payment.exchangeRate || 1), currency))
          : (rawDiscountAmount > 0 ? roundCurrencyAmount(subtotal + rawDiscountAmount, currency) : subtotal);
        const discountAmount = Math.max(0, roundCurrencyAmount(originalSubtotal - subtotal, currency));

        doc.fillColor(colors.textPrimary).fontSize(13).font('Helvetica-Bold').text(fmtBare(originalSubtotal), margin + w - 130, itemY, { align: 'right', width: 110, lineBreak: false });
        doc.fillColor(colors.mediumGray).fontSize(8).font('Helvetica').text(currency.toUpperCase(), margin + w - 130, itemY + 16, { align: 'right', width: 110, lineBreak: false });

        const finalItemY = ry + 20;
        doc.roundedRect(margin, tableTopY, w, finalItemY - tableTopY, 8).stroke(colors.border);

        y = finalItemY + 42;
        const totalsX = margin + w - 240;
        const totalsW = 240;
        const chargedTax = Number(payment.meta?.taxAmount || 0);
        const tax = Number.isFinite(chargedTax) && chargedTax > 0 ? roundCurrencyAmount(chargedTax, currency) : 0;
        const drawTotalRow = (lbl, val, isGreen, ty) => {
          doc.fillColor(colors.textMuted).fontSize(9).font('Helvetica').text(lbl, totalsX, ty, { width: 112, ellipsis: true, lineBreak: false });
          doc.fillColor(isGreen ? colors.emeraldText : colors.textSecondary).font('Helvetica-Bold').text(val, totalsX + 110, ty, { align: 'right', width: totalsW - 110, lineBreak: false });
        };

        if (discountAmount > 0) {
          const discountLabel = payment.meta?.couponCode ? `Discount (${payment.meta.couponCode})` : 'Discount';
          drawTotalRow('Original Price', fmt(originalSubtotal), false, y);
          drawTotalRow(discountLabel, `-${fmt(discountAmount)}`, true, y + 20);
          drawTotalRow('Subtotal', fmt(subtotal), false, y + 40);
          y += 66;
        } else {
          drawTotalRow('Subtotal', fmt(subtotal), false, y);
          y += 26;
        }
        if (tax > 0) {
          drawTotalRow(invoiceCfg.taxLabel || settings?.payments?.paypal?.taxLabel || 'Tax', fmt(tax), false, y);
          y += 26;
        }

        const totalDisplay = fmtBare(roundCurrencyAmount(subtotal + tax, currency));
        doc.roundedRect(totalsX, y, totalsW, 44, 8).fillAndStroke(colors.orangeBoxBg, colors.orangeBoxBorder);
        doc.fillColor(colors.orangeDarkText).fontSize(11).font('Helvetica-Bold').text('Total', totalsX + 16, y + 16, { characterSpacing: 1, uppercase: true, lineBreak: false });
        doc.fillColor(colors.orangeDarkText).fontSize(totalDisplay.length > 11 ? 14 : 18).text(totalDisplay, totalsX + 86, totalDisplay.length > 11 ? y + 12 : y + 10, { align: 'right', width: totalsW - 102, lineBreak: false });
        doc.fillColor(colors.darkGrayLabel).fontSize(7).text(currency.toUpperCase(), totalsX + 86, y + 32, { align: 'right', width: totalsW - 102, lineBreak: false });

        y += 72;
        doc.moveTo(margin, y).lineTo(margin + w, y).stroke(colors.border);
        y += 26;
        const drawPaymentInfo = (lbl, val, x) => {
          doc.fillColor(colors.darkGrayLabel).fontSize(7).font('Helvetica-Bold').text(lbl, x, y, { characterSpacing: 1 });
          doc.fillColor(colors.textSecondary).fontSize(9).font('Helvetica-Bold').text(val, x, y + 16, { width: w / 3 - 10, ellipsis: true, lineBreak: false });
        };
        const methodDisplay = providerDetails.methodLabel && providerDetails.methodLabel.toLowerCase() !== providerLabel.toLowerCase()
          ? `${providerLabel} · ${providerDetails.methodLabel}`
          : providerLabel;
        drawPaymentInfo('PAYMENT METHOD', methodDisplay, margin);
        drawPaymentInfo('TRANSACTION ID', payment.providerCaptureId || payment.providerOrderId || 'N/A', margin + w / 3);
        drawPaymentInfo('PAYMENT DATE', formattedIssuedDate, margin + (2 * w) / 3);

        y += 56;
        doc.moveTo(margin, y).lineTo(margin + w, y).stroke(colors.border);
        y += 20;
        const brandDisplay = brand || settings?.siteName || '';
        const thankYouText = brandDisplay ? `Thank you for choosing ${brandDisplay}.` : 'Thank you for your business.';
        doc.fillColor('#D4D4D8').fontSize(10).font('Helvetica-Bold').text(thankYouText, margin, y, { lineBreak: false });
        doc.fillColor(colors.mediumGray).fontSize(8).font('Helvetica').text('This invoice was generated electronically and is\nvalid without a signature.', margin, y + 16, { lineBreak: false });
        if (siteUrl) doc.fillColor(colors.mediumGray).fontSize(8).text(String(siteUrl), margin + w - 150, y, { align: 'right', width: 150, lineBreak: false });
        if (supportEmail) doc.fillColor(colors.mediumGray).fontSize(8).text(String(supportEmail), margin + w - 150, y + 14, { align: 'right', width: 150, lineBreak: false });

        y += 46;
        doc.fillColor('#27272A').fontSize(7).text(`Invoice #${invoiceId}`, margin, y, { lineBreak: false });
        doc.fillColor('#27272A').text(brandDisplay ? `${brandDisplay} Billing` : 'Billing', margin + w - 100, y, { align: 'right', width: 100, lineBreak: false });
        doc.end();
      } catch (error) {
        reject(error);
      }
    })();
  });
}

module.exports = { generateInvoicePdfBuffer };

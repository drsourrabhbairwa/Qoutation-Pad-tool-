/**
 * Amitek Quotation Pad – company record in Google Sheets.
 *
 * The tool sends a copy of a quotation each time a salesperson saves it, makes a PDF,
 * sends it on WhatsApp or prints it. This script writes it into three tabs:
 *   Quotations – one row per quotation, always showing its latest version
 *   Items      – one row per product of each quotation (latest version)
 *   Activity   – one row for every save / PDF / WhatsApp / print, so you can see who did what and when
 *
 * Setup: see apps-script/SETUP.md
 */

const KEY = 'amitek-qp-2026';   // must match key in js/config.js

const TABS = {
  Quotations: ['Quotation ID', 'Quotation No.', 'Pad', 'Quotation date', 'Coordinator', 'Coordinator phone',
    'Client name', 'Client phone', 'Client email', 'Billing name', 'GSTIN', 'Architect', 'Architect phone',
    'Site address', 'Site status', 'Site type', 'Products', 'Other expenses', 'Total without tax', 'GST %', 'Tax',
    'Total with tax', 'Delivery schedule', 'Remarks', 'Site notes', 'First sent', 'Last updated', 'Last action',
    'Times sent', 'Device', 'Given by', 'Applicator firm', 'Applicator person', 'Applicator phone', 'Applicator GSTIN',
    'Applicator address', 'Amount before discount', 'Discount', 'Discount note'],
  Items: ['Quotation ID', 'Quotation No.', 'Coordinator', 'Client name', 'Pad', 'S. No.', 'Product', 'Description',
    'Coverage sq ft per kg', 'Per kg cost', 'Material per sq ft', 'Labour per sq ft', 'Apply and supply per sq ft',
    'Quantity', 'Unit', 'Amount', 'Last updated'],
  Activity: ['Time', 'Action', 'Quotation No.', 'Pad', 'Coordinator', 'Coordinator phone', 'Client name',
    'Client phone', 'Total with tax', 'Device', 'Quotation ID', 'Browser', 'Given by', 'Applicator firm']
};

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const job = JSON.parse(e.postData.contents);
    if (job.key !== KEY) return out({ ok: false, error: 'bad key' });
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    setup_(ss);
    const qt = clean_(job.quote || {}), c = qt.client || {};
    const when = new Date(job.at || Date.now());
    const items = qt.items || [];
    const ap = qt.applicator || {};

    // 1. Quotations: update the row of this quotation, or add a new one
    const sh = ss.getSheetByName('Quotations');
    const ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0])) : [];
    const at = ids.indexOf(String(qt.id));
    const old = at >= 0 ? sh.getRange(at + 2, 1, 1, TABS.Quotations.length).getValues()[0] : null;
    const row = [qt.id, qt.no, qt.pad, qt.date, qt.coordName, qt.coordPhone,
      c.name, c.phone, c.email, c.billing, c.gstin, c.arch, c.archPhone, c.address,
      (c.status || []).join(', '), (c.type || []).join(', '),
      items.map(i => i.name + (i.qty != null ? ' (' + i.qty + ' ' + i.unit + ')' : '')).join('; '),
      qt.otherAmt, qt.sub, qt.gst, qt.tax, qt.total, qt.delivery, qt.remarks, qt.sketch,
      old ? old[25] : when, when, job.action, old ? (Number(old[28]) || 0) + 1 : 1, job.device,
      qt.mode || 'Amitek', ap.firm, ap.person, ap.phone, ap.gstin, ap.address,
      qt.gross, qt.discount, qt.discountNote];
    if (at >= 0) sh.getRange(at + 2, 1, 1, row.length).setValues([row]);
    else sh.appendRow(row);

    // 2. Items: replace the old product rows of this quotation with the new ones
    const it = ss.getSheetByName('Items');
    if (it.getLastRow() > 1) {
      const iids = it.getRange(2, 1, it.getLastRow() - 1, 1).getValues();
      for (let r = iids.length - 1; r >= 0; r--) if (String(iids[r][0]) === String(qt.id)) it.deleteRow(r + 2);
    }
    if (items.length) {
      const rows = items.map((i, n) => [qt.id, qt.no, qt.coordName, c.name, qt.pad, n + 1, i.name, i.desc,
        i.cov, i.perkg, i.mat, i.lab, i.aps, i.qty, i.unit, i.amt, when]);
      it.getRange(it.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
    }

    // 3. Activity: one line for every action
    ss.getSheetByName('Activity').appendRow([when, job.action, qt.no, qt.pad, qt.coordName, qt.coordPhone,
      c.name, c.phone, qt.total, job.device, qt.id, job.ua, qt.mode || 'Amitek', ap.firm]);

    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() { return out({ ok: true, app: 'Amitek Quotation Pad record' }); }

/** Run this once from the editor to make the three tabs with headings. */
function setup() { setup_(SpreadsheetApp.getActiveSpreadsheet()); }

function setup_(ss) {
  Object.keys(TABS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const h = TABS[name];
    // write the headings when the tab is new, or when new columns were added to the script
    if (sh.getLastRow() === 0 || sh.getLastColumn() < h.length) {
      sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#8A3F22').setFontColor('#ffffff');
      sh.setFrozenRows(1);
    }
  });
}

/** Text that starts with = + - or @ would be read as a formula (a phone like +91…), so keep it as plain text. */
function clean_(v) {
  if (typeof v === 'string') return /^[=+\-@]/.test(v) ? "'" + v : v;
  if (Array.isArray(v)) return v.map(clean_);
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach(k => o[k] = clean_(v[k])); return o; }
  return v;
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

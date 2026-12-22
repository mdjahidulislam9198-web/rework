/** RUN: Store Setup → Run opening balance tests. TEST database only. Reverses its own entry at the end. */
function runOpeningTests() {
  var ui = SpreadsheetApp.getUi();
  if (props_().getProperty('MODE') !== 'TEST') { ui.alert('Refused: TEST database only.'); return; }
  if (openingTxn_()) { ui.alert('Opening balances are already posted here. Reverse them before testing.'); return; }
  KEEP_CACHE_ = false; cleanTestDebris_();
  var out = [], tag = String(Date.now()).slice(-6), A = { user: { Role: 'ADMIN', Username: 'zt' } }, n = 0, oldDate = String(getSetting_('OpeningDate', ''));
  function key() { return 'ob' + tag + '-' + (++n); }
  function t(name, fn) { try { out.push((fn() === false ? 'FAIL  ' : 'PASS  ') + name); } catch (e) { out.push('FAIL  ' + name + ' → ' + e.message); } }
  function fails(fn, code) { try { fn(); } catch (e) { return e.code === code; } return false; }
  var m = statusMap_(), date = readAll_('Journals').reduce(function (d, j) { var x = dateStr_(j.Date); return isValid_(m, j.TxnID) && x < d ? x : d; }, todayDhaka_());
  var cust = Customers_create(A, { name: 'Opening Cust ' + tag }).customerId;
  var prod = Inventory_create(A, { sku: 'ob' + tag, name: 'Opening item ' + tag, unit: 'pcs', sellingPrice: 20000 }).productId;
  var body = { date: date, accounts: [{ code: '1010', amount: 500000 }], stock: [{ productId: prod, qty: 10000, value: 100000 }],
    customers: [{ customerId: cust, invoiceNo: 'OLD-' + tag, date: date, dueDate: date, amount: 300000 }] };
  function bal(a) { var b = ledgerBalances_()[a] || { debit: 0, credit: 0 }; return b.debit - b.credit; }
  var before = {}, res; ['1010', '1100', '1200', '3100', '3900', '4100'].forEach(function (a) { before[a] = bal(a); });
  function moved(a) { return bal(a) - before[a]; }
  t('O1 Preview writes nothing and shows capital of BDT 9,000', function () { var r = lastRow_('TxnRegistry'); return Opening_preview(A, body).capital === 900000 && lastRow_('TxnRegistry') === r; });
  t('O2 Bad entry refused (typed receivable total)', function () { return fails(function () { Opening_post(A, { date: date, accounts: [{ code: '1100', amount: 100 }] }); }, 'BAD_ACCOUNT'); });
  t('O3 Posts to cash, stock, receivable and capital; 3900 ends at zero; no sales revenue', function () {
    res = Opening_post(A, body);
    return moved('1010') === 500000 && moved('1200') === 100000 && moved('1100') === 300000 && moved('3100') === -900000 && moved('3900') === 0 && moved('4100') === 0;
  });
  t('O4 A second posting is refused', function () { return fails(function () { Opening_preview(A, body); }, 'DUPLICATE'); });
  t('O5 Customer owes it; a receipt blocks reversal; reversing the receipt unblocks', function () {
    if (Customers_get(A, { customerId: cust }).customer.outstanding !== 300000) return false;
    var pay = Payments_receive(A, { customerId: cust, lines: [{ method: 'CASH', amount: 100000 }] }, { requestKey: key() });
    var blocked = fails(function () { Doc_reverse(A, { txnId: res.txnId, reason: 'Test reversal', wholeOpening: true }, { requestKey: key() }); }, 'CANNOT_REVERSE');
    Doc_reverse(A, { txnId: pay.txnId, reason: 'Test reversal' }, { requestKey: key() }); return blocked;
  });
  t('O6 Cannot be reversed from a sales screen', function () { return fails(function () { Doc_reverse(A, { txnId: res.txnId, reason: 'Test reversal' }, { requestKey: key() }); }, 'CANNOT_REVERSE'); });
  t('O7 Whole reversal restores every balance', function () {
    Doc_reverse(A, { txnId: res.txnId, reason: 'Test reversal', wholeOpening: true }, { requestKey: key() });
    return ['1010', '1100', '1200', '3100', '3900'].every(function (a) { return moved(a) === 0; });
  });
  openingSetDate_(oldDate);
  var bad = out.filter(function (r) { return r.indexOf('FAIL') === 0; }).length;
  ui.alert('Opening tests: ' + (out.length - bad) + ' passed, ' + bad + ' failed\n\n' + out.join('\n'));
}

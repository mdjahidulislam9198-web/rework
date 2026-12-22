/** RUN: Store Setup → Run vendor return tests. TEST database only. */
function runPurchaseReturnTests() {
  var ui = SpreadsheetApp.getUi();
  if (props_().getProperty('MODE') !== 'TEST') { ui.alert('Refused: TEST database only.'); return; }
  KEEP_CACHE_ = false; cleanTestDebris_();
  var out = [], tag = String(Date.now()).slice(-6), A = { user: { Role: 'ADMIN', Username: 'zt' } }, n = 0, start = lastRow_('TxnRegistry');
  function req() { return { requestKey: 'pr' + tag + '-' + (++n) }; }
  function t(name, fn) { try { out.push((fn() === false ? 'FAIL  ' : 'PASS  ') + name); } catch (e) { out.push('FAIL  ' + name + ' → ' + e.message); } }
  function fails(fn, code) { try { fn(); } catch (e) { return e.code === code; } return false; }
  function bal(a) { var b = ledgerBalances_()[a] || { debit: 0, credit: 0 }; return b.debit - b.credit; }
  var v = Vendors_create(A, { name: 'Return Vendor ' + tag }).vendorId, prod = Inventory_create(A, { sku: 'pr' + tag, name: 'Vendor item ' + tag, unit: 'pcs', sellingPrice: 30000 }).productId;
  var a = Purchases_create(A, { vendorId: v, items: [{ productId: prod, qty: 5000, unitCost: 10000 }], payments: [{ method: 'CASH', amount: 20000 }] }, req());
  Purchases_create(A, { vendorId: v, items: [{ productId: prod, qty: 5000, unitCost: 20000 }], payments: [] }, req());
  function owed() { return Vendors_get(A, { vendorId: v }).vendor.outstanding; }
  function stock() { return Number(findBy_('Products', 'ProductID', prod).QtyOnHand); }
  function ret(qty) { return PurchaseReturns_create(A, { purchaseId: a.purchaseId, items: [{ productId: prod, qty: qty }], reason: 'Faulty goods', method: 'CASH' }, req()); }
  var first, second;
  t('P1 Return 2 of 5: owe less, stock down, price difference to 5300', function () {
    var d = bal('5300'); first = ret(2000);
    return first.total === 20000 && first.appliedToDue === 20000 && first.refunded === 0 && owed() === 110000 && stock() === 8000 && bal('5300') - d === 10000;
  });
  t('P2 Cannot return more than remains', function () { return fails(function () { ret(4000); }, 'BAD_QTY'); });
  t('P3 A bill with a return cannot be reversed', function () { return fails(function () { Doc_reverse(A, { txnId: a.txnId, reason: 'Test reversal' }, req()); }, 'CANNOT_REVERSE'); });
  t('P4 Return the rest: bill cleared, vendor refunds the balance into cash', function () {
    var cash = bal('1010'); second = ret(3000);
    return second.appliedToDue === 10000 && second.refunded === 20000 && owed() === 100000 && stock() === 5000 && bal('1010') - cash === 20000;
  });
  t('P5 Vendor statement agrees with what we owe', function () { return Vendors_statement(A, { vendorId: v }).closing === owed(); });
  t('P8 Purchase screen data: returns listed, paid shows money only', function () {
    var g = Purchases_get(A, { purchaseId: a.purchaseId }), l = Purchases_list(A, { vendorId: v }).filter(function (x) { return x.purchaseId === a.purchaseId; })[0];
    return g.returns.length === 2 && g.payments.length === 1 && g.purchase.returned === 50000 && g.purchase.paid === 20000 && l.paid === 20000 && l.returned === 50000 && g.returns[1].refund === 20000;
  });
  t('P6 Reversing both returns restores stock and amounts owed', function () {
    Doc_reverse(A, { txnId: second.txnId, reason: 'Test reversal' }, req()); Doc_reverse(A, { txnId: first.txnId, reason: 'Test reversal' }, req());
    return owed() === 130000 && stock() === 10000 && Vendors_statement(A, { vendorId: v }).closing === 130000;
  });
  t('P7 Books reconcile', function () { return reconcile_(txnsSince_(start)).ok; });
  var bad = out.filter(function (r) { return r.indexOf('FAIL') === 0; }).length;
  ui.alert('Vendor return tests: ' + (out.length - bad) + ' passed, ' + bad + ' failed\n\n' + out.join('\n'));
}

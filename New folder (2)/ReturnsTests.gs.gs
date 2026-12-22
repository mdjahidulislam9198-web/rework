/** RUN: Store Setup → Run sales return tests. TEST database only. */
function runReturnsTests() {
  var ui = SpreadsheetApp.getUi();
  if (props_().getProperty('MODE') !== 'TEST') { ui.alert('Refused: TEST database only.'); return; }
  KEEP_CACHE_ = false; cleanTestDebris_();
  var out = [], tag = String(Date.now()).slice(-6), A = { user: { Role: 'ADMIN', Username: 'zt' } }, n = 0, start = lastRow_('TxnRegistry');
  function req() { return { requestKey: 'rt' + tag + '-' + (++n) }; }
  function t(name, fn) { try { out.push((fn() === false ? 'FAIL  ' : 'PASS  ') + name); } catch (e) { out.push('FAIL  ' + name + ' → ' + e.message); } }
  function fails(fn, code) { try { fn(); } catch (e) { return e.code === code; } return false; }
  function bal(a) { var b = ledgerBalances_()[a] || { debit: 0, credit: 0 }; return b.debit - b.credit; }
  var cust = Customers_create(A, { name: 'Return Cust ' + tag }).customerId;
  var prod = Inventory_create(A, { sku: 'rt' + tag, name: 'Return item ' + tag, unit: 'pcs', sellingPrice: 10000 }).productId;
  Inventory_adjust(A, { reasonCode: 'FOUND', reasonNote: 'Test stock', items: [{ productId: prod, qtyChange: 10000, unitCost: 6000 }] }, req());
  var sale = Sales_create(A, { customerId: cust, items: [{ productId: prod, qty: 3000 }], payments: [{ method: 'CASH', amount: 15000 }] }, req());
  function owes() { return Customers_get(A, { customerId: cust }).customer.outstanding; }
  function stock() { return Number(findBy_('Products', 'ProductID', prod).QtyOnHand); }
  function ret(qty, extra) { return Returns_create(A, Object.assign({ saleId: sale.saleId, items: [{ productId: prod, qty: qty }], saleable: true, reason: 'Wrong item', method: 'CASH' }, extra || {}), req()); }
  var first, second;
  t('R1 Return 1 of 3: reduces the due, stock comes back, no refund', function () {
    var c = bal('5100'); first = ret(1000);
    return first.appliedToDue === 10000 && first.refunded === 0 && owes() === 5000 && stock() === 8000 && bal('5100') - c === -6000;
  });
  t('R2 Cannot return more than remains', function () { return fails(function () { ret(3000); }, 'BAD_QTY'); });
  t('R3 A sale with a return cannot be reversed', function () { return fails(function () { Doc_reverse(A, { txnId: sale.txnId, reason: 'Test reversal' }, req()); }, 'CANNOT_REVERSE'); });
  t('R4 Damaged return of the rest: due cleared, balance refunded, stock unchanged', function () {
    var cash = bal('1010'); second = ret(2000, { saleable: false });
    return second.appliedToDue === 5000 && second.refunded === 15000 && owes() === 0 && stock() === 8000 && bal('1010') - cash === -15000;
  });
  t('R5 Statement agrees with what the customer owes', function () { return Customers_statement(A, { customerId: cust }).closing === owes(); });
  t('R8 Invoice lists returns, shows money paid only, and corrects cost', function () {
    var g = Sales_get(A, { saleId: sale.saleId }), l = Sales_list(A, { customerId: cust })[0];
    return g.returns.length === 2 && g.payments.length === 1 && g.sale.returned === 30000 && g.sale.paid === 15000 && g.sale.due === 0 && g.sale.returnedCogs === 6000 && l.paid === 15000 && l.returned === 30000;
  });
  t('R9 Credit note and invoice show the return and refund', function () {
    var c = creditNoteData_(A, second.returnId), note = creditNoteHtml_({ name: 'Shop' }, c.sale, c.ret, c.lines), g = Sales_get(A, { saleId: sale.saleId });
    var inv = invoiceHtml_({ biz: { name: 'Shop' }, sale: g.sale, items: g.items, payments: g.payments, returns: g.returns });
    return note.indexOf('CREDIT NOTE ' + second.returnId) > 0 && note.indexOf(bdtText_(20000)) > 0 && inv.indexOf('Less: returned') > 0 && inv.indexOf('Refunded to you') > 0 && inv.indexOf('>RETURNED<') > 0;
  });
  t('R6 Reversing a return restores the due and stock', function () {
    Doc_reverse(A, { txnId: second.txnId, reason: 'Test reversal' }, req()); Doc_reverse(A, { txnId: first.txnId, reason: 'Test reversal' }, req());
    return owes() === 15000 && stock() === 7000 && Customers_statement(A, { customerId: cust }).closing === 15000;
  });
  t('R7 Books reconcile', function () { return reconcile_(txnsSince_(start)).ok; });
  var bad = out.filter(function (r) { return r.indexOf('FAIL') === 0; }).length;
  ui.alert('Return tests: ' + (out.length - bad) + ' passed, ' + bad + ' failed\n\n' + out.join('\n'));
}

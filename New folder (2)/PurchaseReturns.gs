/**
 * ═══ PurchaseReturns.gs: RETURNING GOODS TO A VENDOR (Admin) ═══
 * Credit first reduces what we still owe on that bill; if the bill is already paid, the vendor refunds the rest.
 * Journal: Dr Accounts Payable (credit) + refund account / Cr Inventory (at current average cost) + Input VAT.
 * Any difference between the bill price and average cost goes to Inventory Adjustments (5300). Goods already sold cannot be returned.
 * Correct a wrong return with reverseDocument.
 */
function purchaseReturnable_(purchaseId) {
  var bill = findBy_('Purchases', 'PurchaseID', String(purchaseId)), m = statusMap_();
  if (!bill || m[bill.TxnID] !== 'POSTED') throw err_('NOT_FOUND', 'No such posted purchase.');
  var by = {};
  readRowsAt_('PurchaseItems', findAllRows_('PurchaseItems', 'PurchaseID', bill.PurchaseID)).forEach(function (i) {
    var x = by[i.ProductID] = by[i.ProductID] || { productId: i.ProductID, bought: 0, returned: 0, net: 0, vat: 0 };
    x.bought += Number(i.Qty); x.net += Number(i.LineNet); x.vat += Number(i.LineVat);
  });
  var valid = {};
  readRowsAt_('Returns', findAllRows_('Returns', 'LinkedBillID', bill.PurchaseID)).forEach(function (r) { if (r.Type === 'PURCHASE' && m[r.TxnID] === 'POSTED') valid[r.ReturnID] = 1; });
  readAll_('ReturnItems').forEach(function (i) { if (valid[i.ReturnID] && by[i.ProductID]) by[i.ProductID].returned += Number(i.Qty); });
  return { bill: bill, items: by };
}
function PurchaseReturns_returnable(ctx, p) {
  var r = purchaseReturnable_(p.purchaseId), names = {};
  readAll_('Products').forEach(function (x) { names[x.ProductID] = x.Name; });
  return { purchaseId: r.bill.PurchaseID, owed: Number(r.bill.Due), items: Object.keys(r.items).map(function (k) { var x = r.items[k]; return { productId: k, name: names[k] || k, bought: x.bought, returned: x.returned, remaining: x.bought - x.returned }; }) };
}
// p: {purchaseId, items:[{productId, qty}], reason, method?}
function PurchaseReturns_create(ctx, p, req) {
  var reason = cleanText_(p.reason, 5, 200, 'Reason'), items = p.items, seen = {};
  if (!Array.isArray(items) || !items.length || items.length > 100) throw err_('BAD_INPUT', 'Choose the items being returned.');
  return postTxn_({ type: 'PURCHASE_RETURN', requestKey: req.requestKey, user: ctx.user.Username, build: function (st) {
    var r = purchaseReturnable_(p.purchaseId), bill = r.bill, id = nextId_('RET'), date = todayDhaka_(), net = 0, vat = 0, cost = 0, rows = [];
    items.forEach(function (it, n) {
      var x = r.items[it.productId];
      if (!x || seen[it.productId]) throw err_('BAD_INPUT', 'Item is not on this bill, or is listed twice.'); seen[it.productId] = 1;
      checkQty_(it.qty);
      if (it.qty > x.bought - x.returned) throw err_('BAD_QTY', 'Only ' + qtyText_(x.bought - x.returned) + ' of this item can be returned.');
      function share(total) { return mulDiv_(total, x.returned + it.qty, x.bought) - mulDiv_(total, x.returned, x.bought); }
      var lineNet = share(x.net), lineVat = share(x.vat);
      cost += st.stockOut(it.productId, it.qty, 'PURCHASE_RETURN', id); net += lineNet; vat += lineVat;
      rows.push({ ReturnItemID: id + '-' + (n + 1), ReturnID: id, ProductID: it.productId, Qty: it.qty, UnitAmount: mulDiv_(lineNet + lineVat, 1000, it.qty), LineNet: lineNet, LineVat: lineVat });
    });
    var total = net + vat, open = openPurchaseBills_(bill.VendorID).filter(function (b) { return b.billId === bill.PurchaseID; })[0];
    var applied = Math.min(total, open ? open.open : 0), refund = total - applied, method = null;
    if (refund > 0) { method = methodMap_()[String(p.method)]; if (!method) throw err_('BAD_METHOD', 'Choose how the vendor refunds ৳' + money2_(refund) + '.'); }
    var plan = { Returns: [{ ReturnID: id, Date: date, Type: 'PURCHASE', LinkedBillID: bill.PurchaseID, PartyID: bill.VendorID, Saleable: false, Reason: reason, NetTotal: net, VatTotal: vat, Total: total, CreatedBy: ctx.user.Username, CreatedAt: nowIso_() }], ReturnItems: rows };
    if (applied > 0) plan.PaymentAllocations = [{ AllocID: 'AL-' + id, SourceType: 'RETURN', SourceID: id, BillType: 'PURCHASE', BillID: bill.PurchaseID, Amount: applied, Date: date }];
    return { date: date, description: 'Return ' + id + ' to vendor, bill ' + String(bill.SupplierInvoiceNo || bill.PurchaseID) + ': ' + reason, sourceType: 'PURCHASE_RETURN', sourceId: id, rows: plan,
      lines: [{ account: '2100', debit: applied, partyType: 'VENDOR', partyId: bill.VendorID, memo: id }, { account: method ? String(method.AccountCode) : '1010', debit: refund },
        { account: '1200', credit: cost }, { account: '1300', credit: vat }, { account: '5300', debit: Math.max(cost - net, 0), credit: Math.max(net - cost, 0) }],
      result: { returnId: id, total: total, appliedToDue: applied, refunded: refund } };
  } });
}

// ═══ SECTION: Reading returns for the purchase screens ═══
function purchaseReturnTotals_(m) {
  var out = {}, own = {};
  readAll_('Returns').forEach(function (r) { if (r.Type === 'PURCHASE' && m[r.TxnID] === 'POSTED') { own[r.ReturnID] = r; var x = out[r.LinkedBillID] = out[r.LinkedBillID] || { total: 0, credit: 0 }; x.total += Number(r.Total); } });
  readAll_('PaymentAllocations').forEach(function (a) { var r = own[a.SourceID]; if (a.SourceType === 'RETURN' && r && a.TxnID === r.TxnID) out[r.LinkedBillID].credit += Number(a.Amount); });
  return out;
}
function purchaseReturnsOf_(purchaseId, m) {
  var names = {}; readAll_('Products').forEach(function (x) { names[x.ProductID] = x.Name; });
  return readRowsAt_('Returns', findAllRows_('Returns', 'LinkedBillID', purchaseId)).filter(function (r) { return r.Type === 'PURCHASE' && isValid_(m, r.TxnID); }).map(function (r) {
    var credit = readRowsAt_('PaymentAllocations', findAllRows_('PaymentAllocations', 'TxnID', r.TxnID)).reduce(function (s, a) { return s + Number(a.Amount); }, 0);
    return { returnId: r.ReturnID, txnId: r.TxnID, date: String(r.Date), reason: r.Reason, status: m[r.TxnID], total: Number(r.Total), credit: credit, refund: Number(r.Total) - credit,
      items: readRowsAt_('ReturnItems', findAllRows_('ReturnItems', 'ReturnID', r.ReturnID)).map(function (i) { return { name: names[i.ProductID] || i.ProductID, qty: Number(i.Qty) }; }) };
  });
}

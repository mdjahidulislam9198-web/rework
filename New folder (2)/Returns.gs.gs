/**
 * ═══ Returns.gs: SALES RETURNS (Admin) ═══
 * Credit first reduces what is unpaid on that invoice; the rest is refunded by the chosen payment method.
 * Journal: Dr Sales Returns (4200) + VAT Payable / Cr Receivable + refund account.
 * Resaleable goods go back into stock at their original cost (Dr Inventory / Cr COGS). Damaged goods do not.
 * Correct a wrong return with reverseDocument.
 */
function returnable_(saleId) {
  var sale = findBy_('Sales', 'SaleID', String(saleId)), m = statusMap_();
  if (!sale || m[sale.TxnID] !== 'POSTED') throw err_('NOT_FOUND', 'No such posted sale.');
  var by = {};
  readRowsAt_('SaleItems', findAllRows_('SaleItems', 'SaleID', sale.SaleID)).forEach(function (i) {
    var x = by[i.ProductID] = by[i.ProductID] || { productId: i.ProductID, name: i.NameSnapshot, sold: 0, returned: 0, net: 0, vat: 0, cogs: 0 };
    x.sold += Number(i.Qty); x.net += Number(i.LineNet); x.vat += Number(i.LineVat); x.cogs += Number(i.LineCOGS);
  });
  var valid = {};
  readRowsAt_('Returns', findAllRows_('Returns', 'LinkedBillID', sale.SaleID)).forEach(function (r) { if (m[r.TxnID] === 'POSTED') valid[r.ReturnID] = 1; });
  readAll_('ReturnItems').forEach(function (i) { if (valid[i.ReturnID] && by[i.ProductID]) by[i.ProductID].returned += Number(i.Qty); });
  return { sale: sale, items: by };
}
function Returns_returnable(ctx, p) {
  var r = returnable_(p.saleId);
  return { saleId: r.sale.SaleID, invoiceNo: r.sale.InvoiceNo, due: Number(r.sale.Due),
    items: Object.keys(r.items).map(function (k) { var x = r.items[k]; return { productId: x.productId, name: x.name, sold: x.sold, returned: x.returned, remaining: x.sold - x.returned }; }) };
}
// p: {saleId, items:[{productId, qty}], saleable, reason, method?}
function Returns_create(ctx, p, req) {
  var reason = cleanText_(p.reason, 5, 200, 'Reason'), saleable = p.saleable === true, items = p.items, seen = {};
  if (!Array.isArray(items) || !items.length || items.length > 100) throw err_('BAD_INPUT', 'Choose the items being returned.');
  return postTxn_({ type: 'SALE_RETURN', requestKey: req.requestKey, user: ctx.user.Username, build: function (st) {
    var r = returnable_(p.saleId), sale = r.sale, id = nextId_('RET'), date = todayDhaka_(), net = 0, vat = 0, cost = 0, rows = [];
    items.forEach(function (it, n) {
      var x = r.items[it.productId];
      if (!x || seen[it.productId]) throw err_('BAD_INPUT', 'Item is not on this invoice, or is listed twice.'); seen[it.productId] = 1;
      checkQty_(it.qty);
      if (it.qty > x.sold - x.returned) throw err_('BAD_QTY', 'Only ' + qtyText_(x.sold - x.returned) + ' of ' + x.name + ' can be returned.');
      // Difference of running shares, so returning everything gives back exactly what was charged.
      function share(total) { return mulDiv_(total, x.returned + it.qty, x.sold) - mulDiv_(total, x.returned, x.sold); }
      var lineNet = share(x.net), lineVat = share(x.vat), lineCost = share(x.cogs);
      if (saleable) { st.stockIn(it.productId, it.qty, lineCost, 'SALE_RETURN', id); cost += lineCost; }
      net += lineNet; vat += lineVat;
      rows.push({ ReturnItemID: id + '-' + (n + 1), ReturnID: id, ProductID: it.productId, Qty: it.qty, UnitAmount: mulDiv_(lineNet + lineVat, 1000, it.qty), LineNet: lineNet, LineVat: lineVat });
    });
    var total = net + vat, open = openBills_(sale.CustomerID).filter(function (b) { return b.billId === sale.SaleID; })[0];
    var applied = Math.min(total, open ? open.open : 0), refund = total - applied, method = null;
    if (refund > 0) { method = methodMap_()[String(p.method)]; if (!method) throw err_('BAD_METHOD', 'Choose how to refund ৳' + money2_(refund) + '.'); }
    var plan = { Returns: [{ ReturnID: id, Date: date, Type: 'SALE', LinkedBillID: sale.SaleID, PartyID: sale.CustomerID, Saleable: saleable, Reason: reason, NetTotal: net, VatTotal: vat, Total: total, CreatedBy: ctx.user.Username, CreatedAt: nowIso_() }], ReturnItems: rows };
    if (applied > 0) plan.PaymentAllocations = [{ AllocID: 'AL-' + id, SourceType: 'RETURN', SourceID: id, BillType: 'SALE', BillID: sale.SaleID, Amount: applied, Date: date }];
    return { date: date, description: 'Return ' + id + ' against ' + sale.InvoiceNo + ': ' + reason, sourceType: 'SALE_RETURN', sourceId: id, rows: plan,
      lines: [{ account: '4200', debit: net }, { account: '2210', debit: vat }, { account: '1100', credit: applied, partyType: 'CUSTOMER', partyId: sale.CustomerID, memo: sale.InvoiceNo },
        { account: method ? String(method.AccountCode) : '1010', credit: refund }, { account: '1200', debit: cost }, { account: '5100', credit: cost }],
      result: { returnId: id, total: total, appliedToDue: applied, refunded: refund } };
  } });
}

// Returns of one customer or vendor, for their pages (reversed ones are shown too).
function partyReturns_(type, id) {
  var m = statusMap_();
  return readAll_('Returns').filter(function (r) { return r.Type === type && r.PartyID === id && isValid_(m, r.TxnID); }).slice(-50).reverse()
    .map(function (r) { return { returnId: r.ReturnID, date: String(r.Date), total: Number(r.Total), status: m[r.TxnID] }; });
}

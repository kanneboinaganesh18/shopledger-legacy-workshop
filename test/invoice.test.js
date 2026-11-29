var test = require('node:test');
var assert = require('node:assert/strict');
var config = require('../config');
var invoice = require('../lib/invoice');
var orders = require('../lib/orders');
var pricing = require('../lib/pricing');

function order(items, coupon) {
  return { items: items, coupon: coupon || '' };
}

function item(name, price, qty, hsn, extra) {
  var result = {
    id: name,
    name: name,
    sku: 'SKU-' + name,
    hsn: hsn,
    price: price,
    qty: qty
  };
  Object.keys(extra || {}).forEach(function (key) { result[key] = extra[key]; });
  return result;
}

function matchesCheckout(orderData, figures) {
  var totals = pricing.computeTotals(orderData.items, orderData.coupon);
  ['subtotal', 'discount', 'taxable', 'tax', 'cgst', 'sgst', 'total'].forEach(function (key) {
    assert.equal(figures[key], totals[key], key + ' should match checkout');
  });
}

test('normal order matches checkout and retains invoice line details', function () {
  var data = order([item('Rice', 100, 2, '1006')]);
  var figures = invoice.computeInvoiceFigures(data);
  matchesCheckout(data, figures);
  assert.equal(figures.subtotal, 200);
  assert.deepEqual(figures.rows[0], {
    name: 'Rice', sku: 'SKU-Rice', hsn: '1006', qty: 2,
    price: 100, gstPercent: 5, line: 200, lineTax: 10
  });
});

test('orders with multiple HSN slabs use each item rate', function () {
  var data = order([item('Rice', 100, 1, '1006'), item('Tea', 100, 1, '0902')]);
  var figures = invoice.computeInvoiceFigures(data);
  matchesCheckout(data, figures);
  assert.equal(figures.tax, 23);
  assert.deepEqual(figures.rows.map(function (row) { return row.gstPercent; }), [5, 18]);
});

test('percentage coupon is applied to subtotal before GST', function () {
  var data = order([item('Tea', 100, 1, '0902')], 'welcome');
  var figures = invoice.computeInvoiceFigures(data);
  matchesCheckout(data, figures);
  assert.equal(figures.discount, 5);
  assert.equal(figures.tax, 17.1);
  assert.equal(figures.total, 112.1);
});

test('flat coupon is capped at the subtotal and matches checkout', function () {
  var data = order([item('Tea', 400, 1, '0902')], 'FLAT50');
  var figures = invoice.computeInvoiceFigures(data);
  matchesCheckout(data, figures);
  assert.equal(figures.discount, 50);
  assert.equal(figures.taxable, 350);
});

test('percentage coupon maximum discount is honored', function () {
  var data = order([item('Tea', 2000, 1, '0902')], 'SAVE10');
  var figures = invoice.computeInvoiceFigures(data);
  matchesCheckout(data, figures);
  assert.equal(figures.discount, 150);
});

test('coupon below minimum order is not applied to an existing invoice', function () {
  var data = order([item('Tea', 400, 1, '0902')], 'SAVE10');
  var figures = invoice.computeInvoiceFigures(data);
  matchesCheckout(data, figures);
  assert.equal(figures.discount, 0);
});

test('expired coupon is ignored consistently with pricing', function () {
  var data = order([item('Tea', 1500, 1, '0902')], 'DIWALI20');
  var figures = invoice.computeInvoiceFigures(data);
  matchesCheckout(data, figures);
  assert.equal(figures.discount, 0);
});

test('decimal GST rates are calculated and displayed without integer rounding', function () {
  var data = order([item('Special', 100, 1, '', { gstRate: 0.0875 })]);
  var figures = invoice.computeInvoiceFigures(data);
  matchesCheckout(data, figures);
  assert.equal(figures.rows[0].gstPercent, 8.75);
  assert.equal(figures.tax, 8.75);
  assert.equal(figures.total, 108.75);
});

test('missing and invalid coupon codes produce no discount', function () {
  var missing = order([item('Tea', 100, 1, '0902')]);
  var invalid = order(missing.items, 'not-a-coupon');
  assert.equal(invoice.computeInvoiceFigures(missing).discount, 0);
  assert.equal(invoice.computeInvoiceFigures(invalid).discount, 0);
});

test('invoice rendering includes the taxable amount and decimal GST rate', function () {
  var html = invoice.render(order([item('Special', 100, 1, '', { gstRate: 0.0875 })]));
  assert.match(html, /Taxable Amount/);
  assert.match(html, /8\.75%/);
});

test('historical saved summary keeps a discount after its coupon expires', function () {
  var data = order([item('Tea', 1500, 1, '0902')], 'DIWALI20');
  data.subtotal = 1500;
  data.discount = 250;
  data.tax = 225;
  data.total = 1475;

  var figures = invoice.computeInvoiceFigures(data);
  assert.equal(figures.pricingSource, 'saved-summary');
  assert.equal(figures.discount, 250);
  assert.equal(figures.taxable, 1250);
  assert.equal(figures.tax, 225);
  assert.equal(figures.total, 1475);
});

test('saved summary stays authoritative when current tax configuration changes', function () {
  var originalRate = config.tax.hsnSlabs['0902'];
  try {
    config.tax.hsnSlabs['0902'] = 28;
    var data = order([item('Tea', 100, 1, '0902')]);
    data.subtotal = 100;
    data.discount = 10;
    data.tax = 18;
    data.total = 108;

    var figures = invoice.computeInvoiceFigures(data);
    assert.equal(figures.pricingSource, 'saved-summary');
    assert.equal(figures.tax, 18);
    assert.equal(figures.total, 108);
    assert.equal(figures.rows[0].gstPercent, null);
    assert.equal(figures.rows[0].lineTax, null);
    assert.match(invoice.render(data), /cannot be verified/);
    assert.match(invoice.render(data), /Not recorded/);
  } finally {
    config.tax.hsnSlabs['0902'] = originalRate;
  }
});

test('new orders persist a complete pricing snapshot from checkout totals', function () {
  var items = [item('Rice', 100, 1, '1006'), item('Tea', 100, 1, '0902')];
  var totals = pricing.computeTotals(items, 'WELCOME');
  var db = { nextOrderId: 1, orders: [] };
  var saved = orders.add(db, {
    items: items,
    coupon: 'WELCOME',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total,
    pricingSnapshot: totals
  });

  assert.deepEqual(saved.pricingSnapshot, totals);
  ['subtotal', 'discount', 'taxable', 'tax', 'cgst', 'sgst', 'total', 'lines'].forEach(function (key) {
    assert.ok(Object.prototype.hasOwnProperty.call(saved.pricingSnapshot, key), key + ' is saved');
  });
  assert.equal(saved.pricingSnapshot.lines[1].gstPercent, 18);
  assert.equal(invoice.computeInvoiceFigures(saved).total, totals.total);
});

test('legacy order with saved summary but no snapshot uses saved totals and marks line GST unavailable', function () {
  var data = order([item('Rice', 100, 1, '1006')], 'DIWALI20');
  data.subtotal = 100;
  data.discount = 20;
  data.tax = 4;
  data.total = 84;

  var figures = invoice.computeInvoiceFigures(data);
  assert.equal(figures.pricingSource, 'saved-summary');
  assert.deepEqual([
    figures.subtotal, figures.discount, figures.taxable,
    figures.tax, figures.cgst, figures.sgst, figures.total
  ], [100, 20, 80, 4, 2, 2, 84]);
  assert.equal(figures.rows[0].gstPercent, null);
  assert.equal(figures.rows[0].lineTax, null);
});

test('legacy order missing saved summary falls back to current pricing and labels estimates', function () {
  var data = order([item('Rice', 100, 1, '1006')], 'missing-code');
  var figures = invoice.computeInvoiceFigures(data);
  assert.equal(figures.pricingSource, 'current-estimate');
  assert.equal(figures.total, pricing.computeTotals(data.items, data.coupon).total);
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.match(invoice.render(data), /current coupon and tax rules/);
  assert.match(invoice.render(data), /GST % \(Estimate\)/);
});

test('invoice totals match saved checkout figures when current coupon rules no longer apply', function () {
  var items = [item('Tea', 1500, 1, '0902')];
  var checkoutTotals = {
    subtotal: 1500,
    discount: 250,
    taxable: 1250,
    tax: 225,
    cgst: 112.5,
    sgst: 112.5,
    total: 1475,
    lines: [{
      id: items[0].id,
      name: items[0].name,
      hsn: items[0].hsn,
      gstPercent: 18,
      gstRate: 0.18,
      gross: 1500,
      discount: 250,
      taxable: 1250,
      tax: 225,
      net: 1475
    }]
  };
  var db = { nextOrderId: 1, orders: [] };
  var saved = orders.add(db, {
    items: items,
    coupon: 'DIWALI20',
    subtotal: checkoutTotals.subtotal,
    discount: checkoutTotals.discount,
    tax: checkoutTotals.tax,
    total: checkoutTotals.total,
    pricingSnapshot: checkoutTotals
  });
  var figures = invoice.computeInvoiceFigures(saved);

  assert.equal(figures.pricingSource, 'saved-snapshot');
  ['subtotal', 'discount', 'taxable', 'tax', 'cgst', 'sgst', 'total'].forEach(function (key) {
    assert.equal(figures[key], checkoutTotals[key], key + ' should match saved checkout totals');
  });
  assert.equal(figures.historicalGstVerified, true);
  assert.equal(figures.rows[0].gstPercent, 18);
  assert.equal(figures.rows[0].lineTax, 225);
});

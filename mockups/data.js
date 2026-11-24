/* Topologue mockups: shared sample workspace.
 * Three documents that share schemas, normalised into one Unified Schema Graph (Section 8.1).
 * Loaded by every mockup with <script src="data.js">. No network access.
 */
(function () {
  var docs = {
    orders:   { id: 'orders',   title: 'Orders API',   format: 'OpenAPI 3.1',         file: 'orders-api.yaml',      version: '1.3.0' },
    events:   { id: 'events',   title: 'Order Events', format: 'AsyncAPI 3.0',        file: 'order-events.yaml',    version: '1.4.0' },
    customer: { id: 'customer', title: 'Customer',     format: 'JSON Schema 2020-12', file: 'customer.schema.json', version: '2020-12' }
  };

  // kind: op | channel | message | schema | branch
  var nodes = [
    { id: 'op_list', kind: 'op', method: 'GET', path: '/orders', label: 'GET /orders', doc: 'orders',
      pointer: '#/paths/~1orders/get', summary: 'List orders',
      desc: 'Returns a page of orders, newest first. Filter by status and paginate with the cursor from the previous page.',
      params: [
        { in: 'query', name: 'status', type: 'string', enum: ['pending', 'paid', 'shipped', 'cancelled'], desc: 'Only orders in this status' },
        { in: 'query', name: 'limit', type: 'integer', example: 20, desc: '1 to 100, default 20' },
        { in: 'query', name: 'cursor', type: 'string', desc: 'Opaque cursor from the previous page' }
      ],
      responses: [{ status: 200, schema: 'Order', array: true, desc: 'A page of orders' }] },
    { id: 'op_create', kind: 'op', method: 'POST', path: '/orders', label: 'POST /orders', doc: 'orders',
      pointer: '#/paths/~1orders/post', summary: 'Create an order',
      desc: 'Creates an order in pending status and publishes order.created.',
      params: [{ in: 'header', name: 'Idempotency-Key', type: 'string', example: '7d1c2f0e-5b1a-4a8e-9f1d-2c3b4a5d6e7f', desc: 'Retries with the same key return the original order' }],
      body: 'Order',
      responses: [{ status: 201, schema: 'Order', desc: 'Order created' }, { status: 400, schema: 'Error', desc: 'Validation failed' }] },
    { id: 'op_get', kind: 'op', method: 'GET', path: '/orders/{id}', label: 'GET /orders/{id}', doc: 'orders',
      pointer: '#/paths/~1orders~1{id}/get', summary: 'Get an order',
      desc: 'Returns one order by ID.',
      params: [{ in: 'path', name: 'id', type: 'string', format: 'uuid', required: true, example: '3f6c9a52-8a3e-4d1b-9b0e-51c0c1f2a7d4', desc: 'Order ID' }],
      responses: [{ status: 200, schema: 'Order', desc: 'The order' }, { status: 404, schema: 'Error', desc: 'No order with this ID' }] },
    { id: 'op_cust', kind: 'op', method: 'GET', path: '/customers/{id}', label: 'GET /customers/{id}', doc: 'orders',
      pointer: '#/paths/~1customers~1{id}/get', summary: 'Get a customer',
      desc: 'Returns a customer and their saved addresses.',
      params: [{ in: 'path', name: 'id', type: 'string', required: true, example: 'cus_8Hq2LmP0', desc: 'Customer ID' }],
      responses: [{ status: 200, schema: 'Customer', desc: 'The customer' }, { status: 404, schema: 'Error', desc: 'No customer with this ID' }] },

    { id: 'ch_created', kind: 'channel', label: 'order.created', doc: 'events', action: 'send',
      pointer: '#/channels/orderCreated', address: 'order.created', protocol: 'kafka',
      desc: 'Published by the Orders service once an order is accepted.' },
    { id: 'ch_shipped', kind: 'channel', label: 'order.shipped', doc: 'events', action: 'receive',
      pointer: '#/channels/orderShipped', address: 'order.shipped', protocol: 'kafka',
      desc: 'Received from the Fulfilment service when a parcel leaves the warehouse.' },

    { id: 'OrderCreated', kind: 'message', label: 'OrderCreated', doc: 'events',
      pointer: '#/components/messages/OrderCreated', desc: 'Event payload is the full Order as accepted.',
      props: [
        { name: 'correlationId', type: 'string', required: true, desc: 'Header: trace ID' },
        { name: 'payload', type: 'Order', ref: 'Order', required: true }
      ] },
    { id: 'OrderShipped', kind: 'message', label: 'OrderShipped', doc: 'events',
      pointer: '#/components/messages/OrderShipped', desc: 'Shipment notification.',
      props: [
        { name: 'orderId', type: 'string', format: 'uuid', required: true },
        { name: 'carrier', type: 'string', required: true, example: 'DPD' },
        { name: 'trackingNumber', type: 'string', required: true, example: '15502370264989' },
        { name: 'shippedAt', type: 'string', format: 'date-time', required: true },
        { name: 'shippingAddress', type: 'Address', ref: 'Address', required: true }
      ] },

    { id: 'Order', kind: 'schema', label: 'Order', doc: 'orders', alsoIn: ['events'],
      pointer: '#/components/schemas/Order', desc: 'A customer order with its lines, total and payment.',
      props: [
        { name: 'id', type: 'string', format: 'uuid', required: true },
        { name: 'status', type: 'string', enum: ['pending', 'paid', 'shipped', 'cancelled'], required: true },
        { name: 'customer', type: 'Customer', ref: 'Customer', required: true },
        { name: 'lines', type: 'OrderLine[]', ref: 'OrderLine', array: true, required: true },
        { name: 'total', type: 'Money', ref: 'Money', required: true },
        { name: 'payment', type: 'PaymentMethod', ref: 'PaymentMethod' },
        { name: 'shippingAddress', type: 'Address', ref: 'Address' },
        { name: 'createdAt', type: 'string', format: 'date-time', required: true }
      ] },
    { id: 'OrderLine', kind: 'schema', label: 'OrderLine', doc: 'orders',
      pointer: '#/components/schemas/OrderLine', desc: 'One product line on an order.',
      props: [
        { name: 'sku', type: 'string', required: true, example: 'TEE-BLK-M' },
        { name: 'quantity', type: 'integer', required: true, example: 2 },
        { name: 'unitPrice', type: 'Money', ref: 'Money', required: true },
        { name: 'category', type: 'Category', ref: 'Category' }
      ] },
    { id: 'Customer', kind: 'schema', label: 'Customer', doc: 'customer', alsoIn: ['orders'],
      pointer: '#', refPointer: 'orders-api.yaml#/components/schemas/Customer',
      desc: 'A shopper account. Defined once in customer.schema.json and referenced by the Orders API.',
      props: [
        { name: 'id', type: 'string', required: true, example: 'cus_8Hq2LmP0' },
        { name: 'email', type: 'string', format: 'email', required: true, example: 'ada@example.com' },
        { name: 'name', type: 'string', example: 'Ada Lovelace' },
        { name: 'addresses', type: 'Address[]', ref: 'Address', array: true }
      ] },
    { id: 'Address', kind: 'schema', label: 'Address', doc: 'orders',
      pointer: '#/components/schemas/Address', desc: 'A postal address.',
      props: [
        { name: 'line1', type: 'string', required: true, example: '10 Downing Lane' },
        { name: 'line2', type: 'string' },
        { name: 'city', type: 'string', required: true, example: 'Leeds' },
        { name: 'postcode', type: 'string', example: 'LS1 4AP' },
        { name: 'countryCode', type: 'string', required: true, example: 'GB', desc: 'ISO 3166-1 alpha-2' }
      ] },
    { id: 'Money', kind: 'schema', label: 'Money', doc: 'orders',
      pointer: '#/components/schemas/Money', desc: 'An amount in a currency.',
      props: [
        { name: 'amount', type: 'number', required: true, example: 42.5 },
        { name: 'currency', type: 'string', required: true, example: 'GBP', desc: 'ISO 4217' }
      ] },
    { id: 'PaymentMethod', kind: 'schema', label: 'PaymentMethod', doc: 'orders',
      pointer: '#/components/schemas/PaymentMethod', desc: 'How the order is paid. Exactly one of Card or BankTransfer, chosen by type.',
      props: [
        { name: 'type', type: 'string', enum: ['card', 'bank_transfer', 'wallet'], required: true, desc: 'Discriminator' }
      ],
      oneOf: ['Card', 'BankTransfer'] },
    { id: 'pm_oneOf', kind: 'branch', label: 'oneOf', doc: 'orders', compose: 'oneOf',
      pointer: '#/components/schemas/PaymentMethod/oneOf', desc: 'Exactly one branch must match. Discriminator: type.' },
    { id: 'Card', kind: 'schema', label: 'Card', doc: 'orders',
      pointer: '#/components/schemas/Card', desc: 'A card payment. Only the last four digits are stored.',
      props: [
        { name: 'type', type: '"card"', required: true },
        { name: 'brand', type: 'string', enum: ['visa', 'mastercard'], required: true },
        { name: 'last4', type: 'string', required: true, example: '4242' },
        { name: 'expiry', type: 'string', example: '09/28' }
      ] },
    { id: 'BankTransfer', kind: 'schema', label: 'BankTransfer', doc: 'orders',
      pointer: '#/components/schemas/BankTransfer', desc: 'A bank transfer payment.',
      props: [
        { name: 'type', type: '"bank_transfer"', required: true },
        { name: 'iban', type: 'string', required: true, example: 'GB33BUKB20201555555555' },
        { name: 'reference', type: 'string', example: 'ORD-10442' }
      ] },
    { id: 'Category', kind: 'schema', label: 'Category', doc: 'orders',
      pointer: '#/components/schemas/Category', desc: 'A product category. Categories nest: subcategories are Categories.',
      props: [
        { name: 'id', type: 'string', required: true, example: 'cat_tops' },
        { name: 'name', type: 'string', required: true, example: 'Tops' },
        { name: 'subcategories', type: 'Category[]', ref: 'Category', array: true }
      ] },
    { id: 'Error', kind: 'schema', label: 'Error', doc: 'orders',
      pointer: '#/components/schemas/Error', desc: 'Problem details returned with every 4xx response.',
      props: [
        { name: 'code', type: 'string', required: true, example: 'validation_failed' },
        { name: 'message', type: 'string', required: true, example: 'lines[0].quantity must be at least 1' },
        { name: 'details', type: 'object[]' }
      ] }
  ];

  // kind: references | composesWith | produces | consumes | cycle
  var edges = [
    { id: 'e1',  from: 'op_list',     to: 'Order',        kind: 'produces',     label: '200 (array)' },
    { id: 'e2',  from: 'op_create',   to: 'Order',        kind: 'consumes',     label: 'request body' },
    { id: 'e3',  from: 'op_create',   to: 'Error',        kind: 'produces',     label: '400' },
    { id: 'e4',  from: 'op_get',      to: 'Order',        kind: 'produces',     label: '200' },
    { id: 'e5',  from: 'op_get',      to: 'Error',        kind: 'produces',     label: '404' },
    { id: 'e6',  from: 'op_cust',     to: 'Customer',     kind: 'produces',     label: '200' },
    { id: 'e7',  from: 'op_cust',     to: 'Error',        kind: 'produces',     label: '404' },
    { id: 'e8',  from: 'ch_created',  to: 'OrderCreated', kind: 'produces',     label: 'send' },
    { id: 'e9',  from: 'ch_shipped',  to: 'OrderShipped', kind: 'consumes',     label: 'receive' },
    { id: 'e10', from: 'OrderCreated', to: 'Order',       kind: 'references',   label: 'payload', prop: 'payload', crossDoc: true },
    { id: 'e11', from: 'OrderShipped', to: 'Address',     kind: 'references',   label: 'shippingAddress', prop: 'shippingAddress', crossDoc: true },
    { id: 'e12', from: 'Order',       to: 'Customer',     kind: 'references',   label: 'customer', prop: 'customer', crossDoc: true },
    { id: 'e13', from: 'Order',       to: 'OrderLine',    kind: 'references',   label: 'lines[]', prop: 'lines' },
    { id: 'e14', from: 'Order',       to: 'Money',        kind: 'references',   label: 'total', prop: 'total' },
    { id: 'e15', from: 'Order',       to: 'PaymentMethod', kind: 'references',  label: 'payment', prop: 'payment' },
    { id: 'e16', from: 'Order',       to: 'Address',      kind: 'references',   label: 'shippingAddress', prop: 'shippingAddress' },
    { id: 'e17', from: 'OrderLine',   to: 'Money',        kind: 'references',   label: 'unitPrice', prop: 'unitPrice' },
    { id: 'e18', from: 'OrderLine',   to: 'Category',     kind: 'references',   label: 'category', prop: 'category' },
    { id: 'e19', from: 'Category',    to: 'Category',     kind: 'cycle',        label: 'subcategories[]', prop: 'subcategories' },
    { id: 'e20', from: 'Customer',    to: 'Address',      kind: 'references',   label: 'addresses[]', prop: 'addresses', crossDoc: true },
    { id: 'e21', from: 'PaymentMethod', to: 'pm_oneOf',   kind: 'composesWith', label: 'oneOf' },
    { id: 'e22', from: 'pm_oneOf',    to: 'Card',         kind: 'composesWith', label: 'type = card' },
    { id: 'e23', from: 'pm_oneOf',    to: 'BankTransfer', kind: 'composesWith', label: 'type = bank_transfer' }
  ];

  // v1.3.0 (current) -> v2.0.0 (proposed) of the Orders API, for FR-18.
  var diff = {
    from: '1.3.0', to: '2.0.0',
    changes: [
      { id: 'c1', node: 'Address', prop: 'postcode', breaking: true, type: 'required-added',
        title: 'Address.postcode is now required',
        detail: 'Requests and events that omit postcode will fail validation.',
        pointer: '#/components/schemas/Address/required' },
      { id: 'c2', node: 'PaymentMethod', prop: 'type', breaking: true, type: 'enum-removed',
        title: 'PaymentMethod.type no longer accepts "wallet"',
        detail: 'Clients that send or expect "wallet" will break.',
        pointer: '#/components/schemas/PaymentMethod/properties/type/enum' },
      { id: 'c3', node: 'Money', prop: 'amount', breaking: true, type: 'type-narrowed',
        title: 'Money.amount narrowed from number to integer',
        detail: 'Amounts are now in minor units (pence). 42.5 becomes 4250.',
        pointer: '#/components/schemas/Money/properties/amount/type' },
      { id: 'c4', node: 'Order', prop: 'notes', breaking: false, type: 'prop-added',
        title: 'Order.notes added (optional)',
        detail: 'New optional free-text field. Existing clients are unaffected.',
        pointer: '#/components/schemas/Order/properties/notes' },
      { id: 'c5', node: 'Error', prop: 'details', breaking: false, type: 'doc-changed',
        title: 'Error.details description reworded',
        detail: 'Documentation only.',
        pointer: '#/components/schemas/Error/properties/details/description' }
    ]
  };

  window.VD_DATA = { docs: docs, nodes: nodes, edges: edges, diff: diff, server: 'https://api.example-shop.test/v1' };
})();

/* ---------------------------------------------------------------------------------------------
 * Extra sample workspaces, selectable from the header switcher (VDG.workspaceSwitcher).
 * VD_WORKSPACES[id] = { id, title, style?, docs, nodes, edges, errors?, apps? }
 * ------------------------------------------------------------------------------------------- */
(function () {
  var W = {};
  var S = window.VD_DATA;
  W.shop = { id: 'shop', title: 'Shop', docs: S.docs, nodes: S.nodes, edges: S.edges };

  /* Large: ~300 schemas and ~150 operations across 6 documents, generated deterministically. */
  (function () {
    var seed = 42; function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
    var areas = ['catalog', 'checkout', 'billing', 'shipping', 'identity', 'reviews'];
    var nouns = ['Item', 'Price', 'Rule', 'Batch', 'Entry', 'Window', 'Quote', 'Limit', 'Token', 'Policy', 'Slot', 'Score', 'Draft', 'Ledger', 'Hold', 'Note', 'Tag', 'Rate', 'Plan', 'Event'];
    var docs = {}, nodes = [], edges = [], eid = 0;
    areas.forEach(function (a) { docs[a] = { id: a, title: a.charAt(0).toUpperCase() + a.slice(1) + ' API', format: 'OpenAPI 3.1', file: a + '-api.yaml', version: '3.' + Math.floor(rnd() * 9) + '.0' }; });
    var tiers = {};
    areas.forEach(function (a, ai) {
      tiers[a] = [[], [], [], []];
      for (var i = 0; i < 50; i++) {
        var tier = i < 10 ? 0 : i < 24 ? 1 : i < 38 ? 2 : 3;
        var name = a.charAt(0).toUpperCase() + a.slice(1) + nouns[i % nouns.length] + (i >= nouns.length ? Math.floor(i / nouns.length) + 1 : '');
        var n = { id: name, kind: 'schema', label: name, doc: a, group: a, pointer: '#/components/schemas/' + name, desc: 'Generated sample schema.', props: [] };
        var np = 3 + Math.floor(rnd() * 4);
        for (var p = 0; p < np; p++) n.props.push({ name: ['id', 'name', 'status', 'amount', 'createdAt', 'code', 'count'][p], type: ['string', 'string', 'string', 'number', 'string', 'string', 'integer'][p], required: p < 2, format: p === 4 ? 'date-time' : undefined });
        nodes.push(n); tiers[a][tier].push(n);
      }
    });
    areas.forEach(function (a, ai) {
      for (var t = 0; t < 3; t++) tiers[a][t].forEach(function (n) {
        var k = 1 + Math.floor(rnd() * 2);
        for (var j = 0; j < k; j++) {
          var cross = rnd() < 0.1, ta = cross ? areas[(ai + 1 + Math.floor(rnd() * 5)) % 6] : a, pool = tiers[ta][t + 1], tgt = pool[Math.floor(rnd() * pool.length)];
          if (n.props.some(function (p) { return p.ref === tgt.id; })) continue;
          var pn = tgt.label.charAt(0).toLowerCase() + tgt.label.slice(1);
          n.props.push({ name: pn, type: tgt.label, ref: tgt.id });
          edges.push({ id: 'L' + (eid++), from: n.id, to: tgt.id, kind: 'references', label: pn, prop: pn, crossDoc: cross });
        }
      });
      for (var o = 0; o < 25; o++) {
        var res = ['items', 'quotes', 'rules', 'batches', 'entries'][o % 5], m = ['GET', 'POST', 'GET', 'GET', 'POST'][o % 5];
        var path = '/' + a + '/' + res + (o >= 5 ? '/{id}' + (o >= 10 ? '/' + ['history', 'lines', 'notes', 'links'][o % 4] + (o >= 14 ? Math.floor(o / 4) : '') : '') : '');
        var op = { id: a + '_op' + o, kind: 'op', method: m, path: path, label: m + ' ' + path, doc: a, group: a, pointer: '#/paths/' + path.replace(/\//g, '~1') + '/' + m.toLowerCase(), summary: (m === 'GET' ? 'Read ' : 'Create ') + res, responses: [] };
        nodes.push(op);
        var s0 = tiers[a][0][o % 10]; op.responses.push({ status: 200, schema: s0.id, desc: 'OK' });
        edges.push({ id: 'L' + (eid++), from: op.id, to: s0.id, kind: m === 'POST' && o % 2 ? 'consumes' : 'produces', label: '200' });
      }
    });
    W.large = { id: 'large', title: 'Large (300 schemas)', docs: docs, nodes: nodes, edges: edges };
  })();

  /* Payments events: AsyncAPI 3 with an Avro payload (typed) and a Protobuf payload without converter (opaque). */
  W.payments = {
    id: 'payments', title: 'Payments events',
    docs: { pay: { id: 'pay', title: 'Payments Events', format: 'AsyncAPI 3.0', file: 'payments-events.yaml', version: '2.1.0' },
            avro: { id: 'avro', title: 'Avro schemas', format: 'Avro 1.11', file: 'avro/PaymentAuthorized.avsc', version: '1' } },
    nodes: [
      { id: 'ch_auth', kind: 'channel', label: 'payment.authorized', doc: 'pay', action: 'send', protocol: 'kafka', pointer: '#/channels/paymentAuthorized', desc: 'Card authorised by the acquirer.' },
      { id: 'ch_capt', kind: 'channel', label: 'payment.captured', doc: 'pay', action: 'send', protocol: 'kafka', pointer: '#/channels/paymentCaptured', desc: 'Funds captured.' },
      { id: 'ch_settle', kind: 'channel', label: 'settlement.batch', doc: 'pay', action: 'receive', protocol: 'kafka', pointer: '#/channels/settlementBatch', desc: 'Nightly settlement file from the bank.' },
      { id: 'PaymentAuthorized', kind: 'message', label: 'PaymentAuthorized', doc: 'pay', pointer: '#/components/messages/PaymentAuthorized', desc: 'schemaFormat: application/vnd.apache.avro;version=1.9.0', props: [{ name: 'payload', type: 'AuthorizedRecord (Avro)', ref: 'AuthorizedRecord', required: true }] },
      { id: 'PaymentCaptured', kind: 'message', label: 'PaymentCaptured', doc: 'pay', pointer: '#/components/messages/PaymentCaptured', props: [{ name: 'paymentId', type: 'string', required: true }, { name: 'amount', type: 'Amount', ref: 'Amount', required: true }] },
      { id: 'SettlementBatch', kind: 'message', label: 'SettlementBatch', doc: 'pay', pointer: '#/components/messages/SettlementBatch', desc: 'schemaFormat: application/vnd.google.protobuf (no converter installed)', props: [{ name: 'payload', type: 'opaque payload', ref: 'OpaqueSettlement', required: true }] },
      { id: 'AuthorizedRecord', kind: 'schema', label: 'AuthorizedRecord', doc: 'avro', avro: true, pointer: 'avro/PaymentAuthorized.avsc', desc: 'Avro record converted to the graph model.', props: [{ name: 'paymentId', type: 'string', required: true }, { name: 'orderId', type: 'string', required: true }, { name: 'amount', type: 'Amount', ref: 'Amount', required: true }, { name: 'scheme', type: 'enum CardScheme', enum: ['VISA', 'MASTERCARD'], required: true }, { name: 'authorizedAt', type: 'long (timestamp-millis)', required: true }] },
      { id: 'Amount', kind: 'schema', label: 'Amount', doc: 'avro', avro: true, pointer: 'avro/Amount.avsc', props: [{ name: 'minorUnits', type: 'long', required: true }, { name: 'currency', type: 'string (fixed 3)', required: true }] },
      { id: 'OpaqueSettlement', kind: 'schema', label: 'Opaque payload', doc: 'pay', opaque: true, pointer: '#/components/messages/SettlementBatch/payload', desc: 'Protobuf payload. No converter is installed, so the raw source is shown instead of fields.', props: [] }
    ],
    edges: [
      { id: 'p1', from: 'ch_auth', to: 'PaymentAuthorized', kind: 'produces', label: 'send' },
      { id: 'p2', from: 'ch_capt', to: 'PaymentCaptured', kind: 'produces', label: 'send' },
      { id: 'p3', from: 'ch_settle', to: 'SettlementBatch', kind: 'consumes', label: 'receive' },
      { id: 'p4', from: 'PaymentAuthorized', to: 'AuthorizedRecord', kind: 'references', label: 'payload (Avro)', prop: 'payload', crossDoc: true },
      { id: 'p5', from: 'AuthorizedRecord', to: 'Amount', kind: 'references', label: 'amount', prop: 'amount' },
      { id: 'p6', from: 'PaymentCaptured', to: 'Amount', kind: 'references', label: 'amount', prop: 'amount', crossDoc: true },
      { id: 'p7', from: 'SettlementBatch', to: 'OpaqueSettlement', kind: 'references', label: 'payload (protobuf)', prop: 'payload' }
    ],
    apps: [
      { id: 'payments-svc', name: 'Payments Service', tech: 'Kotlin', sends: ['payment.authorized', 'payment.captured'], receives: ['settlement.batch'] },
      { id: 'orders-svc', name: 'Orders Service', tech: 'Go', receives: ['payment.authorized', 'payment.captured'] },
      { id: 'ledger', name: 'Ledger', tech: 'Java', receives: ['payment.captured', 'settlement.batch'] },
      { id: 'bank-sftp', name: 'Bank SFTP bridge', tech: 'external', sends: ['settlement.batch'] }
    ]
  };

  /* Broken: unresolved $ref, invalid type, duplicate operationId (FR-8). */
  W.broken = {
    id: 'broken', title: 'Broken spec',
    docs: { inv: { id: 'inv', title: 'Inventory API', format: 'OpenAPI 3.1', file: 'inventory-api.yaml', version: '0.9.0' } },
    nodes: [
      { id: 'b_list', kind: 'op', method: 'GET', path: '/stock', label: 'GET /stock', doc: 'inv', pointer: '#/paths/~1stock/get', summary: 'List stock levels', responses: [{ status: 200, schema: 'StockLevel', desc: 'OK' }] },
      { id: 'b_get', kind: 'op', method: 'GET', path: '/stock/{sku}', label: 'GET /stock/{sku}', doc: 'inv', pointer: '#/paths/~1stock~1{sku}/get', summary: 'Get stock for a SKU', responses: [{ status: 200, schema: 'StockLevel', desc: 'OK' }] },
      { id: 'b_adj', kind: 'op', method: 'POST', path: '/stock/{sku}/adjust', label: 'POST /stock/{sku}/adjust', doc: 'inv', pointer: '#/paths/~1stock~1{sku}~1adjust/post', summary: 'Adjust stock', responses: [{ status: 200, schema: 'StockLevel', desc: 'OK' }] },
      { id: 'StockLevel', kind: 'schema', label: 'StockLevel', doc: 'inv', pointer: '#/components/schemas/StockLevel', props: [{ name: 'sku', type: 'string', required: true }, { name: 'onHand', type: 'integer', required: true }, { name: 'reserved', type: 'strin' }, { name: 'warehouse', type: 'Warehouse', ref: 'Warehouse' }] },
      { id: 'Warehouse', kind: 'schema', label: 'Warehouse', doc: 'inv', missing: true, pointer: '#/components/schemas/Warehouse', desc: 'Unresolved: no schema called Warehouse exists in inventory-api.yaml.', props: [] },
      { id: 'Adjustment', kind: 'schema', label: 'Adjustment', doc: 'inv', pointer: '#/components/schemas/Adjustment', props: [{ name: 'delta', type: 'integer', required: true }, { name: 'reason', type: 'string', enum: ['count', 'damage', 'return'] }] }
    ],
    edges: [
      { id: 'b1', from: 'b_list', to: 'StockLevel', kind: 'produces', label: '200' },
      { id: 'b2', from: 'b_get', to: 'StockLevel', kind: 'produces', label: '200' },
      { id: 'b3', from: 'b_adj', to: 'StockLevel', kind: 'produces', label: '200' },
      { id: 'b4', from: 'b_adj', to: 'Adjustment', kind: 'consumes', label: 'request body' },
      { id: 'b5', from: 'StockLevel', to: 'Warehouse', kind: 'error', label: "$ref '#/components/schemas/Warehouse'", prop: 'warehouse' }
    ],
    errors: [
      { level: 'error', node: 'Warehouse', file: 'inventory-api.yaml', line: 58, pointer: '#/components/schemas/StockLevel/properties/warehouse/$ref', msg: "Unresolved $ref '#/components/schemas/Warehouse'. No schema with that name exists." },
      { level: 'error', node: 'StockLevel', file: 'inventory-api.yaml', line: 54, pointer: '#/components/schemas/StockLevel/properties/reserved/type', msg: "Invalid type 'strin'. Expected one of string, integer, number, boolean, array, object, null." },
      { level: 'error', node: 'b_adj', file: 'inventory-api.yaml', line: 31, pointer: '#/paths/~1stock~1{sku}~1adjust/post/operationId', msg: "Duplicate operationId 'getStock' (also used at line 18 by GET /stock/{sku})." },
      { level: 'warning', node: 'Adjustment', file: 'inventory-api.yaml', line: 61, pointer: '#/components/schemas/Adjustment', msg: 'Adjustment is declared but the request body references it inline, not through $ref.' }
    ]
  };
  window.VD_WORKSPACES = W;
})();

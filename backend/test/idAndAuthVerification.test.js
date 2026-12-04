const test = require('node:test');
const assert = require('node:assert/strict');

const Customer = require('../models/Customer');
const Staff = require('../models/Staff');
const User = require('../models/User');
const { authorize } = require('../middleware/authMiddleware');
const { createAdminCustomer, createStaffAccount } = require('../controllers/adminController');
const { addCustomerQuick, getProductAvailability } = require('../controllers/staffController');
const { getProducts } = require('../controllers/productController');
const { loginStaff } = require('../controllers/authController');
const Product = require('../models/Product');
const {
  CUSTOMER_ID_PREFIX,
  STAFF_ID_PREFIX,
  generateNextCustomerId,
  generateNextStaffId,
  createWithSequentialId
} = require('../utils/idGenerator');

const makeQuery = (value) => {
  const query = {
    select() { return query; },
    lean() { return Promise.resolve(value); },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); }
  };
  return query;
};

const withStubs = async (stubs, callback) => {
  const originals = stubs.map(([obj, method, replacement]) => {
    const original = obj[method];
    obj[method] = replacement;
    return [obj, method, original];
  });
  try {
    await callback();
  } finally {
    originals.forEach(([obj, method, original]) => {
      obj[method] = original;
    });
  }
};

const makeResponse = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  }
});

test('Sequential ID Generator: Customer IDs generate SMP_CST0001+ cleanly alongside legacy CUST records', async () => {
  await withStubs([
    [Customer, 'find', () => makeQuery([])]
  ], async () => {
    const id = await generateNextCustomerId(Customer);
    assert.equal(id, 'SMP_CST0001');
  });

  await withStubs([
    [Customer, 'find', () => makeQuery([
      { customerId: 'CUST-1001' },
      { customerId: 'SMP_CST0001' },
      { customerId: 'SMP_CST0003' }
    ])]
  ], async () => {
    const id = await generateNextCustomerId(Customer);
    assert.equal(id, 'SMP_CST0004');
  });
});

test('Sequential ID Generator: Staff IDs generate SMP_STF0001+ cleanly alongside legacy STF records', async () => {
  await withStubs([
    [Staff, 'find', () => makeQuery([])]
  ], async () => {
    const id = await generateNextStaffId(Staff);
    assert.equal(id, 'SMP_STF0001');
  });

  await withStubs([
    [Staff, 'find', () => makeQuery([
      { staffId: 'STF-1001' },
      { staffId: 'STF-1002' },
      { staffId: 'SMP_STF0002' }
    ])]
  ], async () => {
    const id = await generateNextStaffId(Staff);
    assert.equal(id, 'SMP_STF0003');
  });
});

test('Sequential ID Generator: Retries safely on duplicate key collisions without producing duplicates', async () => {
  const seenCandidates = [];
  let attempts = 0;

  await withStubs([
    [Customer, 'find', () => makeQuery([{ customerId: 'SMP_CST0001' }])],
    [Customer, 'exists', async () => null]
  ], async () => {
    const doc = await createWithSequentialId({
      Model: Customer,
      idField: 'customerId',
      prefix: CUSTOMER_ID_PREFIX,
      createDoc: async (candidateId) => {
        seenCandidates.push(candidateId);
        attempts += 1;
        if (attempts === 1) {
          const dupErr = new Error('E11000 duplicate key error index: customerId');
          dupErr.code = 11000;
          dupErr.keyPattern = { customerId: 1 };
          throw dupErr;
        }
        return { customerId: candidateId };
      }
    });

    assert.deepEqual(seenCandidates, ['SMP_CST0002', 'SMP_CST0003']);
    assert.equal(doc.customerId, 'SMP_CST0003');
  });
});

test('Admin & Staff controllers create Customer and Staff accounts with SMP_CST and SMP_STF formats', async () => {
  const createdIds = { customerId: null, staffId: null };

  await withStubs([
    [User, 'findOne', async () => null],
    [User, 'create', async (payload) => ({ _id: 'user-cust-1', ...payload })],
    [Customer, 'find', () => makeQuery([{ customerId: 'SMP_CST0001' }])],
    [Customer, 'exists', async () => null],
    [Customer, 'create', async (payload) => {
      createdIds.customerId = payload.customerId;
      return payload;
    }],
    [Staff, 'find', () => makeQuery([{ staffId: 'SMP_STF0004' }])],
    [Staff, 'exists', async () => null],
    [Staff, 'create', async (payload) => {
      createdIds.staffId = payload.staffId;
      return payload;
    }]
  ], async () => {
    const custRes = makeResponse();
    await createAdminCustomer({
      body: {
        fullName: 'Anita Sharma',
        email: 'anita@example.com',
        phone: '9876501234'
      }
    }, custRes);
    assert.equal(custRes.statusCode, 201);
    assert.equal(createdIds.customerId, 'SMP_CST0002');

    const staffRes = makeResponse();
    await createStaffAccount({
      user: { shopId: '6b011be4ff3326a8636a7f67', branchId: '6b011be5ff3326a8636a7f6f' },
      body: {
        fullName: 'Karthik Rao',
        email: 'karthik@example.com',
        phone: '9876505678',
        department: 'Billing & POS',
        jobRole: 'Cashier'
      }
    }, staffRes);
    assert.equal(staffRes.statusCode, 201);
    assert.equal(createdIds.staffId, 'SMP_STF0005');
  });

  await withStubs([
    [Customer, 'findOne', async () => null],
    [Customer, 'find', () => makeQuery([])],
    [Customer, 'exists', async () => null],
    [Customer, 'create', async (payload) => payload]
  ], async () => {
    const quickRes = makeResponse();
    await addCustomerQuick({
      user: { _id: 'staff-user-1' },
      body: { fullName: 'Walk-in Buyer', phone: '9988776655' }
    }, quickRes);
    assert.equal(quickRes.statusCode, 201);
    assert.equal(quickRes.body.customer.customerId, `${CUSTOMER_ID_PREFIX}0001`);
  });
});

test('Role authorization enforces 403 for unauthorized roles and allows authorized roles cleanly', async () => {
  const adminOnly = authorize('admin', 'owner');
  const staffAllowed = authorize('admin', 'owner', 'staff');

  const resCustomerOnAdmin = makeResponse();
  let nextCalled = false;
  adminOnly({ user: { role: 'customer' } }, resCustomerOnAdmin, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(resCustomerOnAdmin.statusCode, 403);

  const resCustomerOnScanner = makeResponse();
  staffAllowed({ user: { role: 'customer' } }, resCustomerOnScanner, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(resCustomerOnScanner.statusCode, 403);

  const resStaffOnScanner = makeResponse();
  let staffNextCalled = false;
  staffAllowed({ user: { role: 'staff' } }, resStaffOnScanner, () => { staffNextCalled = true; });
  assert.equal(staffNextCalled, true);

  const resOwnerOnAdmin = makeResponse();
  let ownerNextCalled = false;
  adminOnly({ user: { role: 'owner' } }, resOwnerOnAdmin, () => { ownerNextCalled = true; });
  assert.equal(ownerNextCalled, true);
});

test('Staff portal product endpoints include shop-wide (branchId: null) products while preserving branch isolation', async () => {
  let staffAvailFilter;
  let catalogFilter;
  const shopId = '6b011be4ff3326a8636a7f67';
  const branchId = '6b011be5ff3326a8636a7f6f';

  const makeChainQuery = (value) => {
    const query = {
      populate() { return query; },
      sort() { return query; },
      skip() { return query; },
      limit() { return query; },
      lean() { return Promise.resolve(value); },
      then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); }
    };
    return query;
  };

  await withStubs([
    [Product, 'countDocuments', async (filter) => {
      staffAvailFilter = staffAvailFilter || filter;
      catalogFilter = filter;
      return 2;
    }],
    [Product, 'find', () => makeChainQuery([{ _id: 'p1', name: 'Cotton Saree', branchId: null }])]
  ], async () => {
    const availRes = makeResponse();
    await getProductAvailability({
      user: { role: 'staff', shopId, branchId },
      query: { search: 'Saree' }
    }, availRes);
    assert.equal(availRes.statusCode, 200);
    assert.equal(availRes.body.products.length, 1);
    assert.equal(
      staffAvailFilter.$and.some((c) => Array.isArray(c.$or) && c.$or.some((b) => b.branchId === null)),
      true
    );

    const posCatalogRes = makeResponse();
    await getProducts({
      user: { role: 'staff', shopId, branchId },
      query: {}
    }, posCatalogRes);
    assert.equal(posCatalogRes.statusCode, 200);
    assert.equal(
      catalogFilter.$and.some((c) => Array.isArray(c.$or) && c.$or.some((b) => b.branchId === null)),
      true
    );
  });
});

test('Staff login maps unreachable MongoNetworkError cleanly to 503 Service Unavailable', async () => {
  const netErr = new Error('socket closed');
  netErr.name = 'MongoNetworkError';
  const res = makeResponse();
  await withStubs([
    [Staff, 'findOne', () => { throw netErr; }]
  ], async () => {
    await loginStaff({
      body: { staffIdOrEmail: 'STF-1001', password: 'Password123' }
    }, res);
    assert.equal(res.statusCode, 503);
    assert.match(res.body.message, /temporarily interrupted/i);
  });
});

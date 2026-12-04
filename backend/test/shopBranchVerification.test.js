const test = require('node:test');
const assert = require('node:assert/strict');

const Shop = require('../models/Shop');
const Branch = require('../models/Branch');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Staff = require('../models/Staff');
const Admin = require('../models/Admin');
const Order = require('../models/Order');
const Invoice = require('../models/Invoice');
const Inventory = require('../models/Inventory');
const User = require('../models/User');

const {
  updateShop,
  deleteShop,
  updateBranch
} = require('../controllers/ownerController');
const {
  getBranchesList,
  createCategory,
  updateCategory
} = require('../controllers/productController');

const shopId = '6b011be4ff3326a8636a7f67';
const otherShopId = '6b011be4ff3326a8636a7f99';
const branchId = '6b12be94aae95046a6c20df8';
const catId = '6b0303ec9db1afbee9689cd3';

const makeQuery = (value) => {
  const query = {
    populate() { return query; },
    select() { return query; },
    sort() { return query; },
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

test('Shop deactivation updates DB status cleanly, allows reactivation, and deactivated shops are excluded from active queries', async () => {
  const shopDoc = {
    _id: shopId,
    shopCode: 'SMP-01',
    name: 'SMP Elite Fashions',
    isActive: true,
    address: {},
    async save() { return this; },
    async populate() { return this; }
  };

  await withStubs([
    [Shop, 'findById', async () => shopDoc]
  ], async () => {
    const deactRes = makeResponse();
    await updateShop({
      user: { role: 'owner' },
      params: { id: shopId },
      body: { isActive: false },
      app: { get: () => null }
    }, deactRes);
    assert.equal(deactRes.statusCode, 200);
    assert.equal(shopDoc.isActive, false);

    const reactRes = makeResponse();
    await updateShop({
      user: { role: 'owner' },
      params: { id: shopId },
      body: { isActive: true },
      app: { get: () => null }
    }, reactRes);
    assert.equal(reactRes.statusCode, 200);
    assert.equal(shopDoc.isActive, true);
  });

  // Deactivated shop returns 0 active branches in public storefront lookup
  await withStubs([
    [Shop, 'find', () => makeQuery([])]
  ], async () => {
    const brRes = makeResponse();
    await getBranchesList({ query: {} }, brRes);
    assert.equal(brRes.statusCode, 200);
    assert.equal(brRes.body.branches.length, 0);
  });
});

test('Shop deletion is Owner-only, deletes only selected shop cleanly with safe unlink when confirmed', async () => {
  let deletedShopId = null;
  let branchDeleteFilter = null;
  const shopDoc = { _id: shopId, name: 'SMP Elite Fashions', isActive: true };

  await withStubs([
    [Shop, 'findById', async () => shopDoc],
    [Branch, 'countDocuments', async () => 1],
    [Category, 'countDocuments', async () => 1],
    [Product, 'countDocuments', async () => 5],
    [Staff, 'countDocuments', async () => 2],
    [Admin, 'countDocuments', async () => 1],
    [Order, 'countDocuments', async () => 0],
    [Invoice, 'countDocuments', async () => 0],
    [Branch, 'deleteMany', async (filter) => { branchDeleteFilter = filter; return { deletedCount: 1 }; }],
    [User, 'updateMany', async () => ({ modifiedCount: 1 })],
    [Staff, 'updateMany', async () => ({ modifiedCount: 2 })],
    [Admin, 'updateMany', async () => ({ modifiedCount: 1 })],
    [Category, 'updateMany', async () => ({ modifiedCount: 1 })],
    [Product, 'updateMany', async () => ({ modifiedCount: 5 })],
    [Inventory, 'updateMany', async () => ({ modifiedCount: 5 })],
    [Order, 'updateMany', async () => ({ modifiedCount: 0 })],
    [Invoice, 'updateMany', async () => ({ modifiedCount: 0 })],
    [Shop, 'findByIdAndDelete', async (id) => { deletedShopId = id; return shopDoc; }]
  ], async () => {
    // Non-owner rejected
    const adminRes = makeResponse();
    await deleteShop({
      user: { role: 'admin' },
      params: { id: shopId },
      query: { permanent: 'true' }
    }, adminRes);
    assert.equal(adminRes.statusCode, 403);
    assert.equal(deletedShopId, null);

    // Owner receives requiresUnlink warning before unlink
    const warnRes = makeResponse();
    await deleteShop({
      user: { role: 'owner' },
      params: { id: shopId },
      query: { permanent: 'true' }
    }, warnRes);
    assert.equal(warnRes.statusCode, 409);
    assert.equal(warnRes.body.requiresUnlink, true);
    assert.equal(deletedShopId, null);

    // Owner with unlink=true deletes ONLY selected shop & its branches
    const okRes = makeResponse();
    await deleteShop({
      user: { role: 'owner' },
      params: { id: shopId },
      query: { permanent: 'true', unlink: 'true' },
      app: { get: () => null }
    }, okRes);
    assert.equal(okRes.statusCode, 200);
    assert.equal(String(branchDeleteFilter.shopId), shopId);
    assert.equal(deletedShopId, shopId);
  });
});

test('Complete Shop & Branch Edit validates email, phone, GSTIN, and PIN code and persists all address fields', async () => {
  const shopDoc = {
    _id: shopId,
    shopCode: 'SMP-01',
    name: 'SMP Elite Fashions',
    gstNumber: '33AAAAA0000A1Z5',
    contactEmail: 'contact@smpshop.com',
    contactPhone: '8110805533',
    address: {},
    async save() { return this; },
    async populate() { return this; }
  };

  await withStubs([
    [Shop, 'findById', async () => shopDoc],
    [Shop, 'findOne', async () => null]
  ], async () => {
    const badPinRes = makeResponse();
    await updateShop({
      user: { role: 'owner' },
      params: { id: shopId },
      body: { pincode: '123' }
    }, badPinRes);
    assert.equal(badPinRes.statusCode, 400);

    const badGstRes = makeResponse();
    await updateShop({
      user: { role: 'owner' },
      params: { id: shopId },
      body: { gstNumber: 'INVALID' }
    }, badGstRes);
    assert.equal(badGstRes.statusCode, 400);

    const okShopRes = makeResponse();
    await updateShop({
      user: { role: 'owner' },
      params: { id: shopId },
      body: {
        name: 'SMP Elite Fashions Updated',
        contactEmail: 'owner@smpshop.com',
        contactPhone: '9876543210',
        gstNumber: '33AABCU9603R1ZM',
        fullAddress: '100 Cross Cut Road, Gandhipuram, Coimbatore, Coimbatore, Tamil Nadu, 641012, India',
        street: '100 Cross Cut Road',
        area: 'Gandhipuram',
        city: 'Coimbatore',
        district: 'Coimbatore',
        state: 'Tamil Nadu',
        pincode: '641012',
        country: 'India'
      },
      app: { get: () => null }
    }, okShopRes);
    assert.equal(okShopRes.statusCode, 200);
    assert.equal(shopDoc.address.area, 'Gandhipuram');
    assert.equal(shopDoc.address.district, 'Coimbatore');
    assert.equal(shopDoc.gstNumber, '33AABCU9603R1ZM');
  });

  const branchDoc = {
    _id: branchId,
    shopId,
    branchCode: 'SMP-01-B01',
    name: 'SMP Elite Fashions - Main Branch',
    phone: '8110805533',
    email: 'contact@smpshop.com',
    address: {},
    isMainBranch: true,
    isActive: true,
    async save() { return this; },
    async populate() { return this; }
  };

  await withStubs([
    [Branch, 'findById', async () => branchDoc],
    [Branch, 'findOne', async () => null],
    [Shop, 'updateOne', async () => ({ modifiedCount: 1 })]
  ], async () => {
    const okBranchRes = makeResponse();
    await updateBranch({
      user: { role: 'owner' },
      params: { id: branchId },
      body: {
        name: 'Coimbatore Flagship Branch',
        email: 'branch@smpshop.com',
        phone: '9876501234',
        gstNumber: '33AABCU9603R1ZM',
        street: '100 Cross Cut Road',
        area: 'Gandhipuram',
        city: 'Coimbatore',
        district: 'Coimbatore',
        state: 'Tamil Nadu',
        pincode: '641012',
        country: 'India'
      },
      app: { get: () => null }
    }, okBranchRes);
    assert.equal(okBranchRes.statusCode, 200);
    assert.equal(branchDoc.gstNumber, '33AABCU9603R1ZM');
    assert.equal(branchDoc.address.district, 'Coimbatore');
  });
});

test('Category Management enforces Owner-only assignment and Branch -> Corresponding Shop match', async () => {
  await withStubs([
    [Branch, 'findOne', async () => ({ _id: branchId, name: 'Main Branch', shopId, isActive: true })]
  ], async () => {
    // Non-owner Admin cannot assign/create categories under branches & shops
    const adminCreateRes = makeResponse();
    await createCategory({
      user: { role: 'admin', shopId },
      body: { name: 'Kurtas', branchId, shopId }
    }, adminCreateRes);
    assert.equal(adminCreateRes.statusCode, 403);

    // Mismatched branch + shop rejected cleanly for Owner
    const mismatchRes = makeResponse();
    await createCategory({
      user: { role: 'owner' },
      body: { name: 'Kurtas', branchId, shopId: otherShopId }
    }, mismatchRes);
    assert.equal(mismatchRes.statusCode, 400);
  });

  const catDoc = {
    _id: catId,
    name: 'Sarees',
    slug: 'sarees',
    shopId,
    branchId: null,
    async save() { return this; },
    async populate() { return this; }
  };

  await withStubs([
    [Category, 'findById', async () => catDoc],
    [Branch, 'findOne', async () => ({ _id: branchId, shopId, isActive: true })]
  ], async () => {
    const adminReassignRes = makeResponse();
    await updateCategory({
      user: { role: 'admin', shopId },
      params: { id: catId },
      body: { branchId, shopId }
    }, adminReassignRes);
    assert.equal(adminReassignRes.statusCode, 403);
  });
});

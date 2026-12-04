const test = require('node:test');
const assert = require('node:assert/strict');

const Branch = require('../models/Branch');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Staff = require('../models/Staff');
const Admin = require('../models/Admin');
const Order = require('../models/Order');
const Invoice = require('../models/Invoice');
const Inventory = require('../models/Inventory');
const User = require('../models/User');
const ScannerSettings = require('../models/ScannerSettings');
const Shop = require('../models/Shop');

const {
  createCategory,
  updateCategory,
  recoverProduct,
  assignBranchCatalogue,
  importProductsExcel
} = require('../controllers/productController');
const { getScannerSettings } = require('../controllers/scannerController');
const { deleteBranch } = require('../controllers/ownerController');
const { authorize } = require('../middleware/authMiddleware');
const productRoutes = require('../routes/productRoutes');
const ownerRoutes = require('../routes/ownerRoutes');
const adminRoutes = require('../routes/adminRoutes');

const shopId = '6b011be4ff3326a8636a7f67';
const otherShopId = '6b011be4ff3326a8636a7f99';
const branchAId = '6b011be5ff3326a8636a7f6f';
const branchBId = '6b011be5ff3326a8636a7f70';
const categoryId = '6b0303ec9db1afbee9689cd3';
const productId = '6b04262c561ccb5f2a160c80';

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

test('Category updateCategory allows Admin/Owner to explicitly assign an existing category to a selected branch', async () => {
  const catDoc = {
    _id: categoryId,
    name: 'Sarees',
    slug: 'sarees',
    shopId,
    branchId: null,
    status: 'ACTIVE',
    isActive: true,
    async save() { return this; },
    async populate() { return this; }
  };

  await withStubs([
    [Category, 'findById', async () => catDoc],
    [Branch, 'findOne', () => makeQuery({ _id: branchAId, name: 'Main Flagship Branch', shopId, isActive: true })],
    [Category, 'findOne', async () => null]
  ], async () => {
    const res = makeResponse();
    await updateCategory({
      user: { role: 'owner', shopId },
      params: { id: categoryId },
      body: { branchId: branchAId, name: 'Sarees', status: 'ACTIVE' },
      app: { get: () => null }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(String(catDoc.branchId), branchAId);
  });
});

test('Branch deletion is Owner-only, works even for main branch, and safely unlinks refs when confirmed', async () => {
  let deletedId = null;
  let inventoryUnlinked = false;
  let userUnlinked = false;
  const targetBranch = { _id: branchAId, name: 'Main Flagship Branch', shopId, isMainBranch: true };

  await withStubs([
    [Branch, 'findById', async () => targetBranch],
    [Category, 'countDocuments', async () => 0],
    [Product, 'countDocuments', async () => 0],
    [Staff, 'countDocuments', async () => 2],
    [Admin, 'countDocuments', async () => 0],
    [Order, 'countDocuments', async () => 0],
    [Invoice, 'countDocuments', async () => 0],
    [User, 'updateMany', async () => { userUnlinked = true; return { modifiedCount: 3 }; }],
    [Staff, 'updateMany', async () => ({ modifiedCount: 2 })],
    [Admin, 'updateMany', async () => ({ modifiedCount: 0 })],
    [Category, 'updateMany', async () => ({ modifiedCount: 0 })],
    [Product, 'updateMany', async () => ({ modifiedCount: 0 })],
    [Inventory, 'updateMany', async () => { inventoryUnlinked = true; return { modifiedCount: 0 }; }],
    [Order, 'updateMany', async () => ({ modifiedCount: 0 })],
    [Invoice, 'updateMany', async () => ({ modifiedCount: 0 })],
    [Branch, 'findByIdAndDelete', async (id) => { deletedId = id; return targetBranch; }]
  ], async () => {
    // Non-owner Admin is blocked from deleting branches with 403
    const adminRes = makeResponse();
    await deleteBranch({
      user: { role: 'admin', shopId },
      params: { id: branchAId }
    }, adminRes);
    assert.equal(adminRes.statusCode, 403);
    assert.equal(deletedId, null);

    // Owner without unlink gets 409 warning with requiresUnlink flag when staff linked
    const warnRes = makeResponse();
    await deleteBranch({
      user: { role: 'owner', shopId },
      params: { id: branchAId },
      query: {},
      app: { get: () => null }
    }, warnRes);
    assert.equal(warnRes.statusCode, 409);
    assert.equal(warnRes.body.requiresUnlink, true);

    // Owner with ?unlink=true cleanly unlinks and deletes even the main branch
    const ownerRes = makeResponse();
    await deleteBranch({
      user: { role: 'owner', shopId },
      params: { id: branchAId },
      query: { unlink: 'true' },
      app: { get: () => null }
    }, ownerRes);
    assert.equal(ownerRes.statusCode, 200);
    assert.equal(userUnlinked, true);
    assert.equal(inventoryUnlinked, true);
    assert.equal(deletedId, branchAId);
  });
});

test('Product recovery and explicit single-branch/single-catalogue assignment preserve data without cross-branch leaks', async () => {
  const softDeletedProduct = {
    _id: productId,
    name: 'Marble_Sarees',
    shopId,
    branchId: null,
    sellingPrice: 361,
    isActive: false,
    async save() { return this; }
  };

  await withStubs([
    [Product, 'findById', async () => softDeletedProduct]
  ], async () => {
    const res = makeResponse();
    await recoverProduct({
      user: { role: 'admin', shopId },
      params: { id: productId },
      app: { get: () => null }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(softDeletedProduct.isActive, true);
    assert.equal(softDeletedProduct.sellingPrice, 361);
  });

  const existingCat = {
    _id: categoryId,
    name: 'Sarees',
    slug: 'sarees',
    shopId,
    branchId: null,
    status: 'ACTIVE',
    isActive: true,
    async save() { return this; }
  };
  let prodUpdateFilter = null;
  let prodUpdateDoc = null;

  await withStubs([
    [Branch, 'findOne', async () => ({ _id: branchAId, name: 'Main Flagship Branch', shopId, isActive: true })],
    [Category, 'findById', async () => existingCat],
    [Product, 'updateMany', async (filter, update) => {
      prodUpdateFilter = filter;
      prodUpdateDoc = update;
      return { modifiedCount: 1 };
    }],
    [Inventory, 'updateMany', async () => ({ modifiedCount: 1 })]
  ], async () => {
    const res = makeResponse();
    await assignBranchCatalogue({
      user: { role: 'owner', shopId },
      body: { branchId: branchAId, categoryId, productIds: [productId], recoverInactive: true },
      app: { get: () => null }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(String(existingCat.branchId), branchAId);
    assert.deepEqual(prodUpdateFilter._id.$in, [productId]);
    assert.equal(String(prodUpdateDoc.$set.branchId), branchAId);
    assert.equal(String(prodUpdateDoc.$set.category), categoryId);
    assert.equal(prodUpdateDoc.$set.isActive, true);
  });
});

test('Unauthorized automatic creation is disabled in Excel import and GET /settings/scanner', async () => {
  // Excel import must not auto-create General Apparel category
  let createdCategory = false;
  await withStubs([
    [Category, 'create', async () => { createdCategory = true; return {}; }]
  ], async () => {
    const xlsx = require('xlsx');
    const wb = xlsx.utils.book_new();
    const ws = xlsx.utils.json_to_sheet([{ 'Product Name': 'Item 1', 'Selling Price': 500 }]);
    xlsx.utils.book_append_sheet(wb, ws, 'Sheet1');
    const buf = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

    const res = makeResponse();
    await importProductsExcel({
      user: { role: 'admin', shopId },
      file: { buffer: buf },
      body: {}
    }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(createdCategory, false);
  });

  // GET scanner settings must not auto-write ScannerSettings on read
  let createdScannerSettings = false;
  await withStubs([
    [Shop, 'findOne', () => makeQuery({ _id: shopId, isActive: true })],
    [ScannerSettings, 'findOne', async () => null],
    [ScannerSettings, 'create', async () => { createdScannerSettings = true; return {}; }]
  ], async () => {
    const res = makeResponse();
    await getScannerSettings({ user: { role: 'staff', shopId } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.settings.scannerActivated, true);
    assert.equal(createdScannerSettings, false);
  });
});

test('Permissions: Staff and Customer are strictly blocked from product, category, and branch management routes', async () => {
  const findRouteMiddleware = (router, method, path) => {
    const layer = router.stack.find((l) => l.route && l.route.path === path && l.route.methods[method]);
    assert.ok(layer, `Expected route ${method.toUpperCase()} ${path}`);
    return layer.route.stack.map((s) => s.handle);
  };

  const runMiddlewareChain = async (handlers, role) => {
    const res = makeResponse();
    for (const mw of handlers) {
      if (mw.name === 'protect' || mw.length === 0) continue;
      let nextCalled = false;
      const maybePromise = mw({ user: { role } }, res, () => { nextCalled = true; });
      if (maybePromise && typeof maybePromise.then === 'function') {
        await maybePromise;
      }
      if (!nextCalled) return res;
    }
    return res;
  };

  // productRoutes: createProduct, updateProduct, deleteProduct, recoverProduct, assignBranchCatalogue, create/update/deleteCategory
  for (const [method, path] of [
    ['post', '/'],
    ['put', '/:id'],
    ['delete', '/:id'],
    ['put', '/:id/recover'],
    ['post', '/assign-catalogue'],
    ['post', '/categories'],
    ['put', '/categories/:id'],
    ['delete', '/categories/:id']
  ]) {
    const chain = findRouteMiddleware(productRoutes, method, path);
    // Only check authorize middleware (stop right before controller)
    const authOnlyChain = chain.slice(0, -1).filter((fn) => fn.toString().includes('roles.includes'));
    assert.ok(authOnlyChain.length > 0, `Expected authorize middleware on ${method.toUpperCase()} ${path}`);
    for (const blockedRole of ['staff', 'customer']) {
      const blockedRes = await runMiddlewareChain(authOnlyChain, blockedRole);
      assert.equal(blockedRes.statusCode, 403, `${blockedRole} must receive 403 on ${method.toUpperCase()} ${path}`);
    }
  }

  // ownerRoutes branch and store management allows ONLY owner (blocks admin, staff, customer)
  for (const [method, path] of [
    ['post', '/branches'],
    ['put', '/branches/:id'],
    ['delete', '/branches/:id'],
    ['post', '/shops'],
    ['put', '/shops/:id'],
    ['delete', '/shops/:id']
  ]) {
    const ownerAuthMw = ownerRoutes.stack
      .map((l) => l.handle)
      .find((fn) => fn.toString().includes('roles.includes'));
    assert.ok(ownerAuthMw, `Expected owner authorize middleware protecting ${method.toUpperCase()} ${path}`);
    for (const blockedRole of ['admin', 'staff', 'customer']) {
      const blockedRes = makeResponse();
      ownerAuthMw({ user: { role: blockedRole } }, blockedRes, () => {});
      assert.equal(blockedRes.statusCode, 403, `${blockedRole} must receive 403 on ownerRoutes ${method.toUpperCase()} ${path}`);
    }
  }

  // adminRoutes router-level authorize('admin', 'owner') blocks staff & customer
  const adminAuthMw = adminRoutes.stack
    .map((l) => l.handle)
    .find((fn) => fn.toString().includes('roles.includes'));
  assert.ok(adminAuthMw);
  for (const blockedRole of ['staff', 'customer']) {
    const blockedRes = makeResponse();
    adminAuthMw({ user: { role: blockedRole } }, blockedRes, () => {});
    assert.equal(blockedRes.statusCode, 403);
  }
});

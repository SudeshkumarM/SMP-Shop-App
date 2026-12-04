const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

const Category = require('../models/Category');
const Product = require('../models/Product');
const Branch = require('../models/Branch');
const Shop = require('../models/Shop');
const User = require('../models/User');
const Admin = require('../models/Admin');
const Staff = require('../models/Staff');
const Order = require('../models/Order');
const Invoice = require('../models/Invoice');
const Expense = require('../models/Expense');
const QRCode = require('../models/QRCode');
const RegistrationChallenge = require('../models/RegistrationChallenge');
const WhatsAppLog = require('../models/WhatsAppLog');
const registrationChallengeService = require('../services/registrationChallengeService');
const WhatsAppService = require('../services/whatsappService');
const { roundCurrency, calculatePosBill } = require('../utils/billingCalculations');
const {
  createCategory,
  getCategories,
  createProduct,
  assignOrUpdateBarcode
} = require('../controllers/productController');
const {
  getOrdersForManagement,
  deleteCancelledOrder
} = require('../controllers/orderController');
const {
  updateBranch,
  deleteBranch,
  updateAdmin,
  deleteAdmin,
  deleteExpense
} = require('../controllers/ownerController');
const { lookupProductPOS } = require('../controllers/billingController');
const {
  forgotPasswordEmail,
  verifyResetPasswordToken,
  resetPasswordWithToken
} = require('../controllers/authController');
const settingsRoutes = require('../routes/settingsRoutes');
const { customerSystemMaintenance } = require('../middleware/customerSystemMiddleware');

const shopId = '6b011be4ff3326a8636a7f67';
const branchAId = '6b011be5ff3326a8636a7f6f';
const branchBId = '6b011be5ff3326a8636a7f70';
const categoryAId = '6b011be5ff3326a8636a7f81';

const makeQuery = (value) => {
  const query = {
    session() { return query; },
    select() { return query; },
    populate() { return query; },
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

test('Update 1: Category creation requires branch and allows same name in different branches', async () => {
  // Missing branchId -> 400
  {
    const req = {
      user: { role: 'owner', shopId },
      body: { name: 'Sarees' }
    };
    const res = makeResponse();
    await createCategory(req, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /select a Branch/i);
  }

  // Duplicate in same branch -> 400; Same name in another branch -> 201
  const createdRecords = [];
  await withStubs([
    [Branch, 'findOne', ({ _id }) => makeQuery(_id === branchBId
      ? { _id: branchBId, name: 'Anna Nagar', shopId, isActive: true }
      : { _id: branchAId, name: 'Main Branch', shopId, isActive: true }
    )],
    [Category, 'findOne', (query) => {
      const hit = createdRecords.find(
        (c) => String(c.branchId) === String(query.branchId) && c.name === 'Sarees'
      );
      return makeQuery(hit || null);
    }],
    [Category, 'create', async (doc) => {
      const saved = {
        ...doc,
        _id: createdRecords.length === 0 ? categoryAId : '6b011be5ff3326a8636a7f82',
        async populate() { return this; },
        toObject() { return this; }
      };
      createdRecords.push(saved);
      return saved;
    }]
  ], async () => {
    // Branch A first create succeeds
    const resA = makeResponse();
    await createCategory({
      user: { role: 'owner', shopId },
      body: { name: 'Sarees', branchId: branchAId },
      app: { get: () => null }
    }, resA);
    assert.equal(resA.statusCode, 201);

    // Branch A duplicate fails
    const resDup = makeResponse();
    await createCategory({
      user: { role: 'owner', shopId },
      body: { name: 'Sarees', branchId: branchAId },
      app: { get: () => null }
    }, resDup);
    assert.equal(resDup.statusCode, 400);
    assert.match(resDup.body.message, /already exists in branch/i);

    // Branch B with same name 'Sarees' succeeds
    const resB = makeResponse();
    await createCategory({
      user: { role: 'owner', shopId },
      body: { name: 'Sarees', branchId: branchBId },
      app: { get: () => null }
    }, resB);
    assert.equal(resB.statusCode, 201);
    assert.equal(createdRecords.length, 2);
  });
});

test('Update 1: Cross-branch category in product creation is rejected and staff branch access is isolated', async () => {
  // Branch-restricted staff querying categories of another branch -> 403
  {
    const res = makeResponse();
    await getCategories({
      user: { role: 'staff', branchId: branchAId, shopId },
      query: { branchId: branchBId }
    }, res);
    assert.equal(res.statusCode, 403);
  }

  // Creating product in Branch B with category from Branch A -> 400
  await withStubs([
    [Branch, 'findOne', () => makeQuery({ _id: branchBId, name: 'Branch B', shopId, isActive: true })],
    [Category, 'findById', () => makeQuery({ _id: categoryAId, name: 'Sarees', shopId, branchId: branchAId })]
  ], async () => {
    const res = makeResponse();
    await createProduct({
      user: { role: 'owner', shopId },
      body: {
        name: 'Silk Saree',
        description: 'Pure silk saree',
        branchId: branchBId,
        category: categoryAId,
        originalPrice: 1200,
        sellingPrice: 999
      }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /different branch/i);
  });
});

test('Update 2: 6-digit registration challenge enforces verification, attempt limit, refresh invalidation, and anti-replay', async () => {
  const prevSecret = process.env.CAPTCHA_HASH_SECRET;
  process.env.CAPTCHA_HASH_SECRET = 'test_captcha_hmac_secret_minimum_32_characters_long';

  const store = new Map();
  let capturedCode = null;
  const origRandomInt = crypto.randomInt;
  crypto.randomInt = (min, max) => {
    const value = origRandomInt(min, max);
    if (min === 100000 && max === 1000000) {
      capturedCode = String(value);
    }
    return value;
  };

  try {
    await withStubs([
      [RegistrationChallenge, 'create', async (doc) => {
        const record = {
          ...doc,
          _id: `rec_${doc.challengeId}`,
          async save() {
            store.set(this.challengeId, this);
            return this;
          }
        };
        store.set(doc.challengeId, record);
        return record;
      }],
      [RegistrationChallenge, 'updateOne', async (filter, update) => {
        const rec = store.get(filter.challengeId);
        if (rec && rec.consumed === false && update.$set?.consumed) {
          rec.consumed = true;
        }
        return { modifiedCount: rec ? 1 : 0 };
      }],
      [RegistrationChallenge, 'findOne', async (filter) => store.get(filter.challengeId) || null],
      [RegistrationChallenge, 'findOneAndUpdate', async (filter, update) => {
        for (const rec of store.values()) {
          if (rec._id === filter._id && !rec.consumed && rec.expiresAt > new Date()) {
            rec.consumed = true;
            return rec;
          }
        }
        return null;
      }]
    ], async () => {
      const challenge1 = await registrationChallengeService.createChallenge();
      const code1 = capturedCode;
      assert.match(challenge1.svgDataUri, /^data:image\/svg\+xml;base64,/);
      assert.equal('code' in challenge1, false);

      // Refresh invalidates challenge1
      const challenge2 = await registrationChallengeService.createChallenge(challenge1.challengeId);
      const code2 = capturedCode;
      const oldCheck = await registrationChallengeService.verifyAndConsumeChallenge({
        challengeId: challenge1.challengeId,
        code: code1
      });
      assert.equal(oldCheck.valid, false);

      // Wrong digits increment attempts up to 5 and lock
      for (let i = 0; i < 5; i += 1) {
        const wrongCode = code2 === '111111' ? '222222' : '111111';
        const failRes = await registrationChallengeService.verifyAndConsumeChallenge({
          challengeId: challenge2.challengeId,
          code: wrongCode
        });
        assert.equal(failRes.valid, false);
        assert.equal(failRes.statusCode, i === 4 ? 429 : 400);
      }

      // Even correct code is blocked after max attempts
      const lockedRes = await registrationChallengeService.verifyAndConsumeChallenge({
        challengeId: challenge2.challengeId,
        code: code2
      });
      assert.equal(lockedRes.valid, false);

      // Fresh challenge succeeds once and cannot be replayed
      const challenge3 = await registrationChallengeService.createChallenge();
      const code3 = capturedCode;
      const passRes = await registrationChallengeService.verifyAndConsumeChallenge({
        challengeId: challenge3.challengeId,
        code: code3
      });
      assert.equal(passRes.valid, true);

      const replayRes = await registrationChallengeService.verifyAndConsumeChallenge({
        challengeId: challenge3.challengeId,
        code: code3
      });
      assert.equal(replayRes.valid, false);
    });
  } finally {
    crypto.randomInt = origRandomInt;
    if (prevSecret === undefined) delete process.env.CAPTCHA_HASH_SECRET;
    else process.env.CAPTCHA_HASH_SECRET = prevSecret;
  }
});

test('Update 2: Forgot password reports 503 if SMTP unconfigured, and verifies/consumes reset token securely', async () => {
  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASS;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;

  try {
    // Missing SMTP returns explicit 503 configuration guidance
    const unconfRes = makeResponse();
    await forgotPasswordEmail({ body: { email: 'customer@example.com' } }, unconfRes);
    assert.equal(unconfRes.statusCode, 503);
    assert.equal(unconfRes.body.code, 'EMAIL_NOT_CONFIGURED');

    // Valid token verification & single-use reset consumption
    const rawToken = crypto.randomBytes(32).toString('hex');
    const hashed = crypto.createHash('sha256').update(rawToken).digest('hex');
    const fakeUser = {
      _id: '6b011be5ff3326a8636a7f99',
      email: 'customer@example.com',
      resetPasswordToken: hashed,
      resetPasswordExpire: new Date(Date.now() + 10 * 60 * 1000),
      password: 'OldPassword123',
      requiresPasswordReset: true,
      async save() { return this; }
    };

    await withStubs([
      [User, 'findOne', (query) => {
        if (
          query.resetPasswordToken === fakeUser.resetPasswordToken &&
          fakeUser.resetPasswordExpire &&
          fakeUser.resetPasswordExpire > Date.now()
        ) {
          return makeQuery(fakeUser);
        }
        return makeQuery(null);
      }]
    ], async () => {
      const verifyOk = makeResponse();
      await verifyResetPasswordToken({ params: { token: rawToken } }, verifyOk);
      assert.equal(verifyOk.statusCode, 200);
      assert.equal(verifyOk.body.valid, true);

      // Weak password rejected before consuming token
      const weakRes = makeResponse();
      await resetPasswordWithToken({
        params: { token: rawToken },
        body: { newPassword: 'weak' }
      }, weakRes);
      assert.equal(weakRes.statusCode, 400);

      // Strong password resets and clears token
      const resetOk = makeResponse();
      await resetPasswordWithToken({
        params: { token: rawToken },
        body: { newPassword: 'NewStrongPassword1' }
      }, resetOk);
      assert.equal(resetOk.statusCode, 200);
      assert.equal(fakeUser.resetPasswordToken, undefined);
      assert.equal(fakeUser.requiresPasswordReset, false);

      // Reuse of consumed token fails
      const reuseRes = makeResponse();
      await resetPasswordWithToken({
        params: { token: rawToken },
        body: { newPassword: 'AnotherStrongPassword2' }
      }, reuseRes);
      assert.equal(reuseRes.statusCode, 400);
    });
  } finally {
    if (prevUser === undefined) delete process.env.SMTP_USER;
    else process.env.SMTP_USER = prevUser;
    if (prevPass === undefined) delete process.env.SMTP_PASS;
    else process.env.SMTP_PASS = prevPass;
  }
});

test('Additional #3: Maintenance mode requires a reason and blocks customer requests while bypassing staff/admin/owner', async () => {
  // Find PUT /customer-system handler inside settingsRoutes
  const putLayer = settingsRoutes.stack.find((l) => l.route?.path === '/customer-system' && l.route.methods.put);
  assert.ok(putLayer, 'PUT /customer-system route must exist');
  const handler = putLayer.route.stack[putLayer.route.stack.length - 1].handle;

  await withStubs([
    [Shop, 'findOne', () => makeQuery({
      _id: shopId,
      settings: { customerSystem: { customerSystemEnabled: true, maintenanceMode: false, maintenanceReason: '' } },
      async save() { return this; }
    })]
  ], async () => {
    const res = makeResponse();
    await handler({
      user: { _id: '6b011be5ff3326a8636a7f11', role: 'owner' },
      body: { customerSystemEnabled: false, maintenanceMode: true, maintenanceReason: '   ' }
    }, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /reason is required/i);
  });

  // customerSystemMaintenance blocks customer (503 + exact reason) and allows owner (next())
  await withStubs([
    [Shop, 'findOne', () => makeQuery({
      _id: shopId,
      settings: {
        customerSystem: {
          customerSystemEnabled: false,
          maintenanceMode: true,
          maintenanceTitle: 'Temporarily Services Unavailable',
          maintenanceReason: 'Annual inventory audit for 2 days.',
          updatedAt: new Date(),
          updatedBy: '6b011be5ff3326a8636a7f11'
        }
      }
    })]
  ], async () => {
    let customerNextCalled = false;
    const custRes = makeResponse();
    await customerSystemMaintenance(
      { user: { role: 'customer' } },
      custRes,
      () => { customerNextCalled = true; }
    );
    assert.equal(customerNextCalled, false);
    assert.equal(custRes.statusCode, 503);
    assert.equal(custRes.body.maintenanceReason, 'Annual inventory audit for 2 days.');

    let ownerNextCalled = false;
    const ownerRes = makeResponse();
    await customerSystemMaintenance(
      { user: { role: 'owner' } },
      ownerRes,
      () => { ownerNextCalled = true; }
    );
    assert.equal(ownerNextCalled, true);
  });
});

test('Additional #4: Staff POS coupon share respects opt-out, never fakes Sent when unconfigured, and prevents duplicates', async () => {
  const prevSmsUrl = process.env.SMS_API_URL;
  const prevSmsKey = process.env.SMS_API_KEY;
  delete process.env.SMS_API_URL;
  delete process.env.SMS_API_KEY;

  const coupon = {
    code: 'FESTIVE15',
    title: 'Festive 15% Off',
    discountPercent: 15,
    minOrderAmount: 1000,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  };
  const shop = { _id: shopId, name: 'SMP Elite Fashions' };

  try {
    await withStubs([
      [WhatsAppLog, 'findOne', () => makeQuery(null)],
      [WhatsAppLog, 'create', async (doc) => doc],
      [Shop, 'findById', () => makeQuery({ _id: shopId, settings: { whatsappSettings: { enabled: false } } })]
    ], async () => {
      // Opted-out customer -> Not Shared
      const optedOutResult = await WhatsAppService.sharePosBillCoupon({
        phone: '9876543210',
        customerName: 'Asha',
        customer: { _id: 'c1', consentPromotionalWhatsApp: false },
        coupon,
        shop,
        invoiceNumber: 'INV-1001'
      });
      assert.equal(optedOutResult.status, 'Not Shared');

      // Consented customer when WhatsApp & SMS providers are unconfigured -> Pending (NEVER Sent) + wa.me fallback
      const pendingResult = await WhatsAppService.sharePosBillCoupon({
        phone: '9876543210',
        customerName: 'Asha',
        customer: { _id: 'c1', consentPromotionalWhatsApp: true },
        coupon,
        shop,
        invoiceNumber: 'INV-1002'
      });
      assert.equal(pendingResult.status, 'Pending');
      assert.match(pendingResult.manualWhatsAppUrl, /^https:\/\/wa\.me\/919876543210\?text=/);
    });

    // Duplicate bill send prevention
    await withStubs([
      [WhatsAppLog, 'findOne', () => makeQuery({ status: 'SENT', channel: 'WHATSAPP', sentAt: new Date() })]
    ], async () => {
      const dupResult = await WhatsAppService.sharePosBillCoupon({
        phone: '9876543210',
        customerName: 'Asha',
        customer: { _id: 'c1', consentPromotionalWhatsApp: true },
        coupon,
        shop,
        invoiceNumber: 'INV-1003'
      });
      assert.equal(dupResult.duplicatePrevented, true);
    });
  } finally {
    if (prevSmsUrl === undefined) delete process.env.SMS_API_URL;
    else process.env.SMS_API_URL = prevSmsUrl;
    if (prevSmsKey === undefined) delete process.env.SMS_API_KEY;
    else process.env.SMS_API_KEY = prevSmsKey;
  }
});

test('Settings fallback: PUT /customer-system succeeds even if primary shop is deactivated', async () => {
  const putLayer = settingsRoutes.stack.find((l) => l.route?.path === '/customer-system' && l.route.methods.put);
  const handler = putLayer.route.stack[putLayer.route.stack.length - 1].handle;

  let shopFindCalls = 0;
  const fallbackShop = {
    _id: shopId,
    isActive: false,
    settings: {},
    async save() { return this; }
  };

  await withStubs([
    [Shop, 'findOne', (filter) => {
      shopFindCalls += 1;
      return makeQuery(filter?.isActive === true ? null : fallbackShop);
    }]
  ], async () => {
    const res = makeResponse();
    await handler({
      user: { _id: '6b011be5ff3326a8636a7f11', role: 'owner' },
      body: {
        customerSystemEnabled: false,
        maintenanceMode: true,
        maintenanceReason: 'Scheduled upgrade'
      }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(shopFindCalls >= 2, true);
    assert.equal(fallbackShop.settings.customerSystem.maintenanceReason, 'Scheduled upgrade');
  });
});

test('Order Management excludes CANCELLED by default and restricts deletion strictly to CANCELLED orders', async () => {
  let capturedFilter = null;
  await withStubs([
    [Order, 'find', (filter) => {
      capturedFilter = filter;
      return makeQuery([]);
    }]
  ], async () => {
    const res = makeResponse();
    await getOrdersForManagement({ user: { role: 'owner' }, query: {} }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(capturedFilter.orderStatus, { $ne: 'CANCELLED' });
  });

  // Deleting non-cancelled order -> 409; deleting cancelled order -> 200
  await withStubs([
    [Order, 'findOne', ({ _id }) => makeQuery(_id === 'active_ord'
      ? { _id: 'active_ord', orderNumber: 'ORD-1', orderStatus: 'PROCESSING' }
      : { _id: 'canc_ord', orderNumber: 'ORD-2', orderStatus: 'CANCELLED' }
    )],
    [Order, 'findByIdAndDelete', async (id) => ({ _id: id })]
  ], async () => {
    const activeRes = makeResponse();
    await deleteCancelledOrder({ user: { role: 'owner' }, params: { id: 'active_ord' } }, activeRes);
    assert.equal(activeRes.statusCode, 409);

    const cancelledRes = makeResponse();
    await deleteCancelledOrder({ user: { role: 'owner' }, params: { id: 'canc_ord' } }, cancelledRes);
    assert.equal(cancelledRes.statusCode, 200);
  });
});

test('Branch CRUD, Admin Protection, and Owner Delete Permissions behave safely', async () => {
  // Branch edit + activate/deactivate + dependency-protected delete
  const branchDoc = {
    _id: branchBId,
    shopId,
    branchCode: 'BR-02',
    name: 'West Branch',
    phone: '9876543210',
    isMainBranch: false,
    isActive: true,
    address: {},
    async save() { return this; },
    async populate() { return this; }
  };

  await withStubs([
    [Branch, 'findById', async () => branchDoc],
    [Branch, 'findOne', async () => null]
  ], async () => {
    const resDeact = makeResponse();
    await updateBranch({ params: { id: branchBId }, body: { isActive: false, name: 'West Updated' } }, resDeact);
    assert.equal(resDeact.statusCode, 200);
    assert.equal(branchDoc.isActive, false);
    assert.equal(branchDoc.name, 'West Updated');

    const resAct = makeResponse();
    await updateBranch({ params: { id: branchBId }, body: { isActive: true } }, resAct);
    assert.equal(resAct.statusCode, 200);
    assert.equal(branchDoc.isActive, true);
  });

  // Branch delete blocked when linked products exist
  await withStubs([
    [Branch, 'findById', async () => branchDoc],
    [Branch, 'countDocuments', async () => 1],
    [Category, 'countDocuments', async () => 0],
    [Product, 'countDocuments', async () => 2],
    [Staff, 'countDocuments', async () => 0],
    [Admin, 'countDocuments', async () => 0],
    [Order, 'countDocuments', async () => 0],
    [Invoice, 'countDocuments', async () => 0]
  ], async () => {
    const resDelBlocked = makeResponse();
    await deleteBranch({ params: { id: branchBId } }, resDelBlocked);
    assert.equal(resDelBlocked.statusCode, 409);
  });

  // Primary Admin ADM-101 cannot be deleted, while non-primary Admin can
  await withStubs([
    [Admin, 'findById', async (id) => id === 'primary_id'
      ? { _id: 'primary_id', adminId: 'ADM-101', userId: 'u_prim' }
      : { _id: 'sec_id', adminId: 'ADM-102', userId: 'u_sec' }
    ],
    [User, 'findById', async () => ({ role: 'admin' })],
    [Admin, 'countDocuments', async () => 2],
    [User, 'findByIdAndDelete', async () => ({})],
    [Admin, 'findByIdAndDelete', async () => ({})]
  ], async () => {
    const blockedPrimary = makeResponse();
    await deleteAdmin({ user: { _id: 'owner_u' }, params: { id: 'primary_id' } }, blockedPrimary);
    assert.equal(blockedPrimary.statusCode, 409);

    const deletedSec = makeResponse();
    await deleteAdmin({ user: { _id: 'owner_u' }, params: { id: 'sec_id' } }, deletedSec);
    assert.equal(deletedSec.statusCode, 200);
  });

  // Owner Expense delete works cleanly
  await withStubs([
    [Expense, 'findByIdAndDelete', async (id) => ({ _id: id, title: 'Rent' })]
  ], async () => {
    const expRes = makeResponse();
    await deleteExpense({ params: { id: 'exp_1' } }, expRes);
    assert.equal(expRes.statusCode, 200);
  });
});

test('Barcode assign/regenerate and POS QR product lookup resolve products accurately with decimal-safe billing math', async () => {
  // roundCurrency avoids 1.005 -> 1.00 binary float error
  assert.equal(roundCurrency(1.005), 1.01);
  assert.equal(roundCurrency(19.995), 20);

  const productsById = new Map([
    ['p1', { _id: 'p1', name: 'Shirt', sku: 'SH-1', barcode: '890001', sellingPrice: 100.1, costPrice: 60, gstPercent: 5 }]
  ]);
  const bill = calculatePosBill({
    items: [{ productId: 'p1', quantity: 3 }],
    productsById,
    discountType: 'percent',
    discountValue: 10,
    gstEnabled: true
  });
  assert.equal(bill.subtotal, 300.3);
  assert.equal(bill.totalDiscount, 30.03);
  assert.equal(bill.grandTotal, roundCurrency(300.3 - 30.03 + bill.totalGst));

  // Managed PRODUCT QR code resolves in Staff POS lookup
  const mockProduct = { _id: 'p1', name: 'Shirt', sku: 'SH-1', sellingPrice: 500 };
  await withStubs([
    [require('../models/Staff'), 'findOne', () => makeQuery(null)],
    [Shop, 'findOne', () => makeQuery({ _id: shopId, isActive: true })],
    [Product, 'findOne', (filter) => makeQuery(filter?.$or?.some((c) => c.sku === 'SH-1') ? mockProduct : null)],
    [QRCode, 'findOne', () => makeQuery({ qrType: 'PRODUCT', targetId: 'SH-1', qrData: 'QR-SHIRT-CUSTOM', status: 'ACTIVE' })]
  ], async () => {
    const res = makeResponse();
    await lookupProductPOS({
      user: { _id: 'u1', role: 'owner', shopId },
      params: { code: 'QR-SHIRT-CUSTOM' }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.product.name, 'Shirt');
  });

  // Barcode assignment updates product barcode and checks uniqueness
  const prodDoc = {
    _id: 'p1',
    name: 'Shirt',
    sku: 'SH-1',
    barcode: '890001',
    barcodeFormat: 'CODE128',
    async save() { return this; }
  };
  await withStubs([
    [Product, 'findById', async () => prodDoc],
    [Product, 'findOne', async () => null]
  ], async () => {
    const res = makeResponse();
    await assignOrUpdateBarcode({
      body: { productId: 'p1', barcode: '890999888777', barcodeFormat: 'EAN13' },
      app: { get: () => null }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(prodDoc.barcode, '890999888777');
    assert.equal(prodDoc.barcodeFormat, 'EAN13');
  });
});


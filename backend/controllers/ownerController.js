const crypto = require('crypto');
const Shop = require('../models/Shop');
const Branch = require('../models/Branch');
const Admin = require('../models/Admin');
const Staff = require('../models/Staff');
const Customer = require('../models/Customer');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Order = require('../models/Order');
const User = require('../models/User');
const Investment = require('../models/Investment');
const Expense = require('../models/Expense');
const Invoice = require('../models/Invoice');
const Inventory = require('../models/Inventory');
const { emitRealtimeUpdate } = require('../utils/realtime');

const investmentPurposes = [
  'Business Growth',
  'Personal Savings',
  'Long-term Investment',
  'Other'
];
const investmentDurations = [
  '3–6 Months',
  '6–12 Months',
  '1–3 Years',
  'More than 3 Years'
];

/**
 * @desc    Get Owner Master Dashboard & Corporate Analytics
 * @route   GET /api/owner/dashboard-stats
 * @access  Private (Owner)
 */
const getOwnerDashboardStats = async (req, res) => {
  try {
    // 1. High-Level Entity Counts
    const totalShops = await Shop.countDocuments();
    const totalBranches = await Branch.countDocuments();
    const totalAdmins = await Admin.countDocuments({ isActive: true });
    const totalStaff = await Staff.countDocuments({ isActive: true });
    const totalCustomers = await Customer.countDocuments();
    const totalProducts = await Product.countDocuments({ isActive: true });
    const totalOrders = await Order.countDocuments({ orderStatus: { $ne: 'CANCELLED' } });

    // 2. Financial Calculations
    // A. Total Revenue & Cost of Goods Sold (exclude cancelled orders)
    const orders = await Order.find({
      paymentStatus: { $in: ['PAID', 'PENDING'] },
      orderStatus: { $ne: 'CANCELLED' }
    });
    const totalRevenue = orders.reduce((sum, o) => sum + (o.grandTotal || 0), 0);
    const totalPurchaseCost = orders.reduce((sum, o) => sum + (o.totalCost || 0), 0);
    const gstCollection = Math.round(orders.reduce((sum, o) => sum + (o.totalGst || 0), 0) * 100) / 100;
    const totalBills = await Invoice.countDocuments({ isDeleted: false });

    // B. Total Operating Expenses
    const expenses = await Expense.find();
    const totalExpenses = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);

    // C. Total Investments
    const investments = await Investment.find();
    const totalInvestment = investments.reduce((sum, i) => sum + (i.amount || 0), 0);

    // D. True Mathematical Profit
    // Gross Profit = Revenue - Purchase Cost of sold items
    const grossProfit = Math.round((totalRevenue - totalPurchaseCost) * 100) / 100;
    // Net Profit = Gross Profit - Operating Expenses
    const netProfit = Math.round((grossProfit - totalExpenses) * 100) / 100;

    // E. Time-sliced profits (Daily, Monthly, Yearly)
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);

    const todayOrders = orders.filter(o => o.createdAt >= startOfToday);
    const todaySales = todayOrders.reduce((sum, o) => sum + (o.grandTotal || 0), 0);
    const todayCost = todayOrders.reduce((sum, o) => sum + (o.totalCost || 0), 0);
    const todayExpenses = expenses.filter(e => e.date >= startOfToday).reduce((sum, e) => sum + (e.amount || 0), 0);
    const dailyProfit = Math.round(((todaySales - todayCost) - todayExpenses) * 100) / 100;

    const monthOrders = orders.filter(o => o.createdAt >= startOfMonth);
    const monthSales = monthOrders.reduce((sum, o) => sum + (o.grandTotal || 0), 0);
    const monthCost = monthOrders.reduce((sum, o) => sum + (o.totalCost || 0), 0);
    const monthExpenses = expenses.filter(e => e.date >= startOfMonth).reduce((sum, e) => sum + (e.amount || 0), 0);
    const monthlyProfit = Math.round(((monthSales - monthCost) - monthExpenses) * 100) / 100;

    const yearOrders = orders.filter(o => o.createdAt >= startOfYear);
    const yearSales = yearOrders.reduce((sum, o) => sum + (o.grandTotal || 0), 0);
    const yearCost = yearOrders.reduce((sum, o) => sum + (o.totalCost || 0), 0);
    const yearExpenses = expenses.filter(e => e.date >= startOfYear).reduce((sum, e) => sum + (e.amount || 0), 0);
    const yearlyProfit = Math.round(((yearSales - yearCost) - yearExpenses) * 100) / 100;

    // F. Business Performance Rating
    const netMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
    let businessPerformance = 'Healthy Growth';
    if (netProfit > 50000) businessPerformance = 'Exceptional - High Margin';
    else if (netProfit > 0) businessPerformance = 'Positive Operational Net';
    else if (netProfit < 0) businessPerformance = 'Initial Scaling Phase (Capex Absorption)';

    // 3. Shop-Wise Performance Breakdown
    const shops = await Shop.find().sort({ createdAt: -1 });
    const shopPerformance = await Promise.all(
      shops.map(async (s) => {
        const sOrders = await Order.find({ shopId: s._id, orderStatus: { $ne: 'CANCELLED' } });
        const sRevenue = sOrders.reduce((sum, o) => sum + (o.grandTotal || 0), 0);
        const sCost = sOrders.reduce((sum, o) => sum + (o.totalCost || 0), 0);
        const sExpenses = await Expense.find({ shopId: s._id });
        const sExpTotal = sExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);
        const sStaffCount = await Staff.countDocuments({ shopId: s._id });
        const sProductCount = await Product.countDocuments({ shopId: s._id });

        const sGross = sRevenue - sCost;
        const sNet = sGross - sExpTotal;

        return {
          shopId: s._id,
          name: s.name,
          category: s.category,
          isActive: s.isActive,
          revenue: Math.round(sRevenue * 100) / 100,
          expenses: Math.round(sExpTotal * 100) / 100,
          netProfit: Math.round(sNet * 100) / 100,
          ordersCount: sOrders.length,
          staffCount: sStaffCount,
          productCount: sProductCount
        };
      })
    );

    // 4. Monthly Trend Data (Last 6 Months)
    const monthlyTrends = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const startOfMonth = new Date(d.getFullYear(), d.getMonth(), 1);
      const endOfMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59);

      const mOrders = await Order.find({
        createdAt: { $gte: startOfMonth, $lte: endOfMonth },
        orderStatus: { $ne: 'CANCELLED' }
      });
      const mRev = mOrders.reduce((sum, o) => sum + (o.grandTotal || 0), 0);
      const mCost = mOrders.reduce((sum, o) => sum + (o.totalCost || 0), 0);

      const mExpenses = await Expense.find({ date: { $gte: startOfMonth, $lte: endOfMonth } });
      const mExp = mExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);

      const mGross = mRev - mCost;
      const mNet = mGross - mExp;

      const monthName = d.toLocaleString('default', { month: 'short' });
      monthlyTrends.push({
        month: monthName,
        revenue: Math.round(mRev),
        expenses: Math.round(mExp),
        grossProfit: Math.round(mGross),
        netProfit: Math.round(mNet)
      });
    }

    res.status(200).json({
      success: true,
      kpis: {
        totalShops,
        totalBranches,
        totalAdmins,
        totalStaff,
        totalCustomers,
        totalProducts,
        totalOrders,
        totalInvestment: Math.round(totalInvestment * 100) / 100,
        totalSales: Math.round(totalRevenue * 100) / 100,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        totalExpenses: Math.round(totalExpenses * 100) / 100,
        totalPurchaseCost: Math.round(totalPurchaseCost * 100) / 100,
        grossProfit,
        netProfit,
        dailyProfit,
        monthlyProfit,
        yearlyProfit,
        gstCollection,
        totalBills,
        businessPerformance,
        grossMarginPercent: totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 100) : 0,
        netMarginPercent: totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 100) : 0
      },
      shopPerformance,
      monthlyTrends
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * ====================================================
 * STORE MANAGEMENT (OWNER)
 * ====================================================
 */
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i;
const PINCODE_REGEX = /^\d{6}$/;
const PHONE_REGEX = /^\+?[0-9\s-]{10,15}$/;

const normalizeAddressPayload = (body = {}, existingAddress = {}) => {
  const addrInput = body.address && typeof body.address === 'object' ? body.address : {};
  const pick = (field, fallback = '') => {
    if (body[field] !== undefined) return String(body[field]).trim();
    if (addrInput[field] !== undefined) return String(addrInput[field]).trim();
    return String(existingAddress?.[field] || fallback).trim();
  };

  const street = pick('street');
  const area = pick('area');
  const city = pick('city');
  const district = pick('district');
  const state = pick('state');
  const pincode = pick('pincode');
  const country = pick('country', 'India') || 'India';
  let fullAddress = pick('fullAddress');
  if (!fullAddress) {
    fullAddress = [street, area, city, district, state, pincode, country]
      .filter(Boolean)
      .join(', ');
  }

  return { fullAddress, street, area, city, district, state, pincode, country };
};

const validateShopOrBranchFields = ({
  email,
  emailRequired = false,
  phone,
  phoneRequired = false,
  gstNumber,
  pincode
}) => {
  if (email !== undefined) {
    const cleanEmail = String(email).trim();
    if (emailRequired && !cleanEmail) {
      return 'Email address is required.';
    }
    if (cleanEmail && !EMAIL_REGEX.test(cleanEmail)) {
      return 'Please enter a valid email address.';
    }
  }
  if (phone !== undefined) {
    const cleanPhone = String(phone).trim();
    const digitsOnly = cleanPhone.replace(/\D/g, '');
    if (phoneRequired && !cleanPhone) {
      return 'Mobile number is required.';
    }
    if (cleanPhone && (!PHONE_REGEX.test(cleanPhone) || digitsOnly.length < 10 || digitsOnly.length > 15)) {
      return 'Please enter a valid mobile number (10 to 15 digits).';
    }
  }
  if (gstNumber !== undefined && String(gstNumber).trim() !== '') {
    const cleanGst = String(gstNumber).trim().toUpperCase();
    if (!GSTIN_REGEX.test(cleanGst)) {
      return 'Please enter a valid 15-character GSTIN (e.g. 33AAAAA0000A1Z5).';
    }
  }
  if (pincode !== undefined && String(pincode).trim() !== '') {
    if (!PINCODE_REGEX.test(String(pincode).trim())) {
      return 'Please enter a valid 6-digit PIN code.';
    }
  }
  return null;
};

const getShops = async (req, res) => {
  try {
    const filter = {};
    if (req.query.isActive === 'true') filter.isActive = true;
    if (req.query.isActive === 'false') filter.isActive = false;

    const shops = await Shop.find(filter)
      .populate('ownerId', 'name email')
      .populate('primaryBranchId', 'name branchCode isActive isMainBranch')
      .sort({ createdAt: -1 })
      .lean();

    const shopIds = shops.map((s) => s._id);
    const branches = shopIds.length > 0
      ? await Branch.find({ shopId: { $in: shopIds } })
        .select('shopId branchCode name isMainBranch isActive')
        .sort({ isMainBranch: -1, createdAt: 1 })
        .lean()
      : [];

    const branchesByShop = new Map();
    for (const branch of branches) {
      const key = String(branch.shopId);
      if (!branchesByShop.has(key)) branchesByShop.set(key, []);
      branchesByShop.get(key).push(branch);
    }

    const enrichedShops = shops.map((s) => {
      const shopBranches = branchesByShop.get(String(s._id)) || [];
      return {
        ...s,
        branchCount: shopBranches.length,
        branches: shopBranches,
        primaryBranch: s.primaryBranchId || shopBranches.find((b) => b.isMainBranch) || shopBranches[0] || null
      };
    });

    res.status(200).json({ success: true, shops: enrichedShops });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const createShop = async (req, res) => {
  try {
    const {
      name,
      category,
      shopCode,
      contactEmail,
      contactPhone,
      gstNumber,
      description,
      createMainBranch = true
    } = req.body;

    if (!shopCode?.trim() || !name?.trim()) {
      return res.status(400).json({ success: false, message: 'Shop Code and Shop Name are required.' });
    }

    const normalizedAddress = normalizeAddressPayload(req.body, {});
    const validationError = validateShopOrBranchFields({
      email: contactEmail ?? '',
      emailRequired: true,
      phone: contactPhone ?? '',
      phoneRequired: true,
      gstNumber,
      pincode: normalizedAddress.pincode
    });
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const existingCode = await Shop.findOne({ shopCode: shopCode.toUpperCase().trim() });
    if (existingCode) {
      return res.status(400).json({ success: false, message: 'Shop Code already exists' });
    }

    const shop = await Shop.create({
      shopCode: shopCode.toUpperCase().trim(),
      name: name.trim(),
      category: category || 'Dress & Apparel',
      description: description || '',
      contactEmail: contactEmail.toLowerCase().trim(),
      contactPhone: contactPhone.trim(),
      gstNumber: gstNumber ? String(gstNumber).trim().toUpperCase() : '33AAAAA0000A1Z5',
      address: normalizedAddress,
      ownerId: req.user._id,
      settings: {
        currency: 'INR',
        currencySymbol: '₹',
        defaultGstPercent: 5,
        lowStockThreshold: 10,
        invoicePrefix: shopCode.toUpperCase().trim().slice(0, 3)
      }
    });

    if (createMainBranch !== false) {
      const mainBranch = await Branch.create({
        branchCode: `${shopCode.toUpperCase().trim()}-B01`,
        shopId: shop._id,
        name: `${name.trim()} - Main Branch`,
        gstNumber: shop.gstNumber,
        address: normalizedAddress,
        phone: contactPhone.trim(),
        email: contactEmail.toLowerCase().trim(),
        isMainBranch: true,
        isActive: true
      });
      shop.primaryBranchId = mainBranch._id;
      await shop.save();
    }

    await shop.populate('primaryBranchId', 'name branchCode isActive isMainBranch');
    emitRealtimeUpdate(req.app, 'shop:updated', { action: 'CREATE', shop });
    emitRealtimeUpdate(req.app, 'branch:updated', { action: 'CREATE', shopId: shop._id });
    res.status(201).json({ success: true, message: 'Shop created successfully', shop });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const updateShop = async (req, res) => {
  try {
    const shop = await Shop.findById(req.params.id);
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    const {
      name,
      shopCode,
      category,
      description,
      contactEmail,
      contactPhone,
      gstNumber,
      isActive,
      primaryBranchId
    } = req.body;

    const nextAddress = normalizeAddressPayload(req.body, shop.address || {});
    const validationError = validateShopOrBranchFields({
      email: contactEmail,
      emailRequired: contactEmail !== undefined,
      phone: contactPhone,
      phoneRequired: contactPhone !== undefined,
      gstNumber,
      pincode: nextAddress.pincode
    });
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    if (shopCode !== undefined) {
      const normalizedCode = String(shopCode).toUpperCase().trim();
      if (!normalizedCode) {
        return res.status(400).json({ success: false, message: 'Shop code cannot be empty.' });
      }
      const dupShop = await Shop.findOne({ shopCode: normalizedCode, _id: { $ne: shop._id } });
      if (dupShop) {
        return res.status(409).json({ success: false, message: `Shop code "${normalizedCode}" already exists.` });
      }
      shop.shopCode = normalizedCode;
    }

    if (name !== undefined && String(name).trim()) shop.name = String(name).trim();
    if (category !== undefined) shop.category = category;
    if (description !== undefined) shop.description = String(description);
    if (contactEmail !== undefined && String(contactEmail).trim()) shop.contactEmail = String(contactEmail).toLowerCase().trim();
    if (contactPhone !== undefined && String(contactPhone).trim()) shop.contactPhone = String(contactPhone).trim();
    if (gstNumber !== undefined) shop.gstNumber = String(gstNumber).trim().toUpperCase();
    if (isActive !== undefined) shop.isActive = Boolean(isActive);
    if (primaryBranchId !== undefined) shop.primaryBranchId = primaryBranchId || null;

    shop.address = nextAddress;

    await shop.save();
    await shop.populate('primaryBranchId', 'name branchCode isActive isMainBranch');
    emitRealtimeUpdate(req.app, 'shop:updated', { action: 'UPDATE', shop });
    res.status(200).json({
      success: true,
      message: isActive === true ? 'Shop activated successfully' : isActive === false ? 'Shop deactivated' : 'Shop details updated successfully',
      shop
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const deleteShop = async (req, res) => {
  try {
    if (req.user && req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: 'Only the Master Owner is authorized to delete shops.'
      });
    }

    const shop = await Shop.findById(req.params.id);
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    if (req.query.permanent === 'true') {
      const unlinkRefs = req.query?.unlink === 'true' || req.body?.unlink === true;
      const [
        branchCount,
        categoryCount,
        productCount,
        staffCount,
        adminCount,
        orderCount,
        invoiceCount
      ] = await Promise.all([
        Branch.countDocuments({ shopId: shop._id }),
        Category.countDocuments({ shopId: shop._id }),
        Product.countDocuments({ shopId: shop._id }),
        Staff.countDocuments({ shopId: shop._id }),
        Admin.countDocuments({ shopId: shop._id }),
        Order.countDocuments({ shopId: shop._id }),
        Invoice.countDocuments({ shopId: shop._id })
      ]);

      const totalLinked = categoryCount + productCount + staffCount + adminCount + orderCount + invoiceCount;
      if (totalLinked > 0 && !unlinkRefs) {
        return res.status(409).json({
          success: false,
          requiresUnlink: true,
          linkedCounts: { branchCount, categoryCount, productCount, staffCount, adminCount, orderCount, invoiceCount },
          message: `Shop "${shop.name}" has linked records (${branchCount} branches, ${productCount} products, ${categoryCount} categories, ${staffCount} staff, ${adminCount} admins, ${orderCount} orders, ${invoiceCount} invoices). Confirm unlinking linked records to delete this shop permanently.`
        });
      }

      if (branchCount > 0) {
        await Branch.deleteMany({ shopId: shop._id });
      }
      if (unlinkRefs) {
        await Promise.all([
          User.updateMany({ shopId: shop._id }, { $set: { shopId: null, branchId: null } }),
          Staff.updateMany({ shopId: shop._id }, { $set: { shopId: null, branchId: null } }),
          Admin.updateMany({ shopId: shop._id }, { $set: { shopId: null, branchId: null } }),
          Category.updateMany({ shopId: shop._id }, { $set: { shopId: null, branchId: null } }),
          Product.updateMany({ shopId: shop._id }, { $set: { shopId: null, branchId: null } }),
          Inventory.updateMany({ shopId: shop._id }, { $set: { shopId: null, branchId: null } }),
          Order.updateMany({ shopId: shop._id }, { $set: { branchId: null } }),
          Invoice.updateMany({ shopId: shop._id }, { $set: { branchId: null } })
        ]);
      }

      await Shop.findByIdAndDelete(shop._id);
      emitRealtimeUpdate(req.app, 'shop:updated', { action: 'DELETE', shopId: shop._id });
      emitRealtimeUpdate(req.app, 'branch:updated', { action: 'DELETE', shopId: shop._id });
      return res.status(200).json({ success: true, message: `Shop "${shop.name}" permanently deleted.` });
    }

    shop.isActive = false;
    await shop.save();
    emitRealtimeUpdate(req.app, 'shop:updated', { action: 'DEACTIVATE', shop });
    res.status(200).json({ success: true, message: `Shop "${shop.name}" deactivated.`, shop });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * ====================================================
 * BRANCH MANAGEMENT (OWNER)
 * ====================================================
 */
const getBranches = async (req, res) => {
  try {
    const { shopId } = req.query;
    const filter = {};
    if (req.user?.role === 'admin') {
      if (req.user.shopId) {
        filter.shopId = req.user.shopId;
      }
      if (req.user.branchId) {
        filter._id = req.user.branchId;
      }
    } else if (shopId) {
      filter.shopId = shopId;
    }
    const branches = await Branch.find(filter)
      .populate('shopId', 'name category shopCode')
      .sort({ isMainBranch: -1, createdAt: -1 });
    res.status(200).json({ success: true, branches });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const createBranch = async (req, res) => {
  try {
    if (req.user && req.user.role !== 'owner') {
      return res.status(403).json({ success: false, message: 'Only the Owner can create branches.' });
    }
    const { shopId, branchCode, name, phone, email, gstNumber, isMainBranch } = req.body;
    const resolvedShopId = shopId;

    if (!resolvedShopId || !branchCode?.trim() || !name?.trim() || !phone?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Shop, branch code, branch name, and phone number are required.'
      });
    }

    const parentShop = await Shop.findById(resolvedShopId);
    if (!parentShop) {
      return res.status(404).json({ success: false, message: 'Selected parent shop was not found.' });
    }

    const normalizedAddress = normalizeAddressPayload(req.body, {});
    const validationError = validateShopOrBranchFields({
      email: email ?? '',
      emailRequired: false,
      phone: phone ?? '',
      phoneRequired: true,
      gstNumber,
      pincode: normalizedAddress.pincode
    });
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const normalizedCode = branchCode.toUpperCase().trim();
    const existing = await Branch.findOne({ shopId: resolvedShopId, branchCode: normalizedCode });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Branch code "${normalizedCode}" already exists for this shop.`
      });
    }

    const branch = await Branch.create({
      shopId: resolvedShopId,
      branchCode: normalizedCode,
      name: name.trim(),
      phone: phone.trim(),
      email: (email || '').toLowerCase().trim(),
      gstNumber: gstNumber ? String(gstNumber).trim().toUpperCase() : '',
      isMainBranch: Boolean(isMainBranch),
      isActive: true,
      address: normalizedAddress
    });

    if (Boolean(isMainBranch) || !parentShop.primaryBranchId) {
      parentShop.primaryBranchId = branch._id;
      await parentShop.save();
    }

    await branch.populate('shopId', 'name category shopCode isActive');
    emitRealtimeUpdate(req.app, 'branch:updated', { action: 'CREATE', branch });
    emitRealtimeUpdate(req.app, 'shop:updated', { action: 'UPDATE', shopId: parentShop._id });
    res.status(201).json({ success: true, message: 'Branch created successfully', branch });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'A branch with this code already exists in this shop.' });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

const updateBranch = async (req, res) => {
  try {
    if (req.user && req.user.role !== 'owner') {
      return res.status(403).json({ success: false, message: 'Only the Owner can edit branches.' });
    }
    const branch = await Branch.findById(req.params.id);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    const {
      shopId,
      branchCode,
      name,
      phone,
      email,
      gstNumber,
      isMainBranch,
      isActive
    } = req.body;

    const nextAddress = normalizeAddressPayload(req.body, branch.address || {});
    const validationError = validateShopOrBranchFields({
      email,
      emailRequired: false,
      phone,
      phoneRequired: phone !== undefined,
      gstNumber,
      pincode: nextAddress.pincode
    });
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const targetShopId = shopId || branch.shopId;
    if (shopId && String(shopId) !== String(branch.shopId)) {
      const targetShop = await Shop.findById(shopId);
      if (!targetShop) {
        return res.status(404).json({ success: false, message: 'Selected parent shop was not found.' });
      }
    }

    if (branchCode !== undefined) {
      const normalizedCode = String(branchCode).toUpperCase().trim();
      if (!normalizedCode) {
        return res.status(400).json({ success: false, message: 'Branch code cannot be empty.' });
      }
      const dup = await Branch.findOne({
        shopId: targetShopId,
        branchCode: normalizedCode,
        _id: { $ne: branch._id }
      });
      if (dup) {
        return res.status(409).json({
          success: false,
          message: `Branch code "${normalizedCode}" already exists in this shop.`
        });
      }
      branch.branchCode = normalizedCode;
    }

    if (shopId) branch.shopId = shopId;
    if (name !== undefined && String(name).trim()) branch.name = String(name).trim();
    if (phone !== undefined && String(phone).trim()) branch.phone = String(phone).trim();
    if (email !== undefined) branch.email = String(email).toLowerCase().trim();
    if (gstNumber !== undefined) branch.gstNumber = String(gstNumber).trim().toUpperCase();
    if (isMainBranch !== undefined) branch.isMainBranch = Boolean(isMainBranch);
    if (isActive !== undefined) branch.isActive = Boolean(isActive);

    branch.address = nextAddress;

    await branch.save();
    if (branch.isMainBranch && branch.shopId) {
      await Shop.updateOne({ _id: branch.shopId }, { $set: { primaryBranchId: branch._id } });
    }

    await branch.populate('shopId', 'name category shopCode isActive');
    emitRealtimeUpdate(req.app, 'branch:updated', { action: 'UPDATE', branch });
    emitRealtimeUpdate(req.app, 'shop:updated', { action: 'UPDATE', shopId: branch.shopId?._id || branch.shopId });

    res.status(200).json({
      success: true,
      message: isActive === true
        ? `Branch "${branch.name}" activated successfully`
        : isActive === false
          ? `Branch "${branch.name}" deactivated`
          : 'Branch updated successfully',
      branch
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'Duplicate branch code for this shop.' });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

const deleteBranch = async (req, res) => {
  try {
    if (req.user && req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: 'Only the Master Owner is authorized to delete branches.'
      });
    }

    const branch = await Branch.findById(req.params.id);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    const unlinkRefs = req.query?.unlink === 'true' || req.body?.unlink === true;

    const [
      categoryCount,
      productCount,
      staffCount,
      adminCount,
      orderCount,
      invoiceCount
    ] = await Promise.all([
      Category.countDocuments({ branchId: branch._id }),
      Product.countDocuments({ branchId: branch._id }),
      Staff.countDocuments({ branchId: branch._id }),
      Admin.countDocuments({ branchId: branch._id }),
      Order.countDocuments({ branchId: branch._id }),
      Invoice.countDocuments({ branchId: branch._id })
    ]);

    const totalLinked = categoryCount + productCount + staffCount + adminCount + orderCount + invoiceCount;
    if (totalLinked > 0 && !unlinkRefs) {
      return res.status(409).json({
        success: false,
        requiresUnlink: true,
        linkedCounts: { categoryCount, productCount, staffCount, adminCount, orderCount, invoiceCount },
        message: `Branch "${branch.name}" has linked records (${categoryCount} categories, ${productCount} products, ${staffCount} staff, ${adminCount} admins, ${orderCount} orders, ${invoiceCount} invoices). Confirm unlinking them to proceed with deletion.`
      });
    }

    await Promise.all([
      User.updateMany({ branchId: branch._id }, { $set: { branchId: null } }),
      Staff.updateMany({ branchId: branch._id }, { $set: { branchId: null } }),
      Admin.updateMany({ branchId: branch._id }, { $set: { branchId: null } }),
      Category.updateMany({ branchId: branch._id }, { $set: { branchId: null } }),
      Product.updateMany({ branchId: branch._id }, { $set: { branchId: null } }),
      Inventory.updateMany({ branchId: branch._id }, { $set: { branchId: null } }),
      Order.updateMany({ branchId: branch._id }, { $set: { branchId: null } }),
      Invoice.updateMany({ branchId: branch._id }, { $set: { branchId: null } })
    ]);

    await Branch.findByIdAndDelete(branch._id);
    emitRealtimeUpdate(req.app, 'branch:updated', { action: 'DELETE', branchId: branch._id });

    res.status(200).json({
      success: true,
      message: `Branch "${branch.name}" deleted permanently.`
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * ====================================================
 * ADMIN ACCOUNTS MANAGEMENT (OWNER)
 * ====================================================
 */
const getAdmins = async (req, res) => {
  try {
    const admins = await Admin.find().populate('shopId', 'name').populate('branchId', 'name').sort({ createdAt: -1 });
    res.status(200).json({ success: true, admins });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const createAdmin = async (req, res) => {
  try {
    const { fullName, email, phone, shopId, branchId, password } = req.body;

    const existing = await User.findOne({
      $or: [{ email: email.toLowerCase() }, { phone }]
    });

    if (existing) {
      return res.status(400).json({ success: false, message: 'User with this email or phone already exists' });
    }

    const adminCount = await Admin.countDocuments();
    const adminId = `ADM-${adminCount + 101}`;

    const user = await User.create({
      name: fullName,
      email: email.toLowerCase(),
      phone,
      password: password || 'Admin123!',
      role: 'admin',
      shopId,
      branchId: branchId || null
    });

    const admin = await Admin.create({
      userId: user._id,
      adminId,
      shopId,
      branchId: branchId || null,
      fullName,
      email: user.email,
      phone
    });

    res.status(201).json({ success: true, message: 'Admin account created successfully', admin });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const updateAdmin = async (req, res) => {
  try {
    const { fullName, email, phone, shopId, branchId, isActive } = req.body;
    const admin = await Admin.findById(req.params.id);

    if (!admin) {
      return res.status(404).json({ success: false, message: 'Admin not found' });
    }

    if (email) {
      const normalizedEmail = email.toLowerCase().trim();
      const dupEmail = await User.findOne({ email: normalizedEmail, _id: { $ne: admin.userId } });
      if (dupEmail) {
        return res.status(409).json({ success: false, message: 'Another account already uses this email.' });
      }
      admin.email = normalizedEmail;
    }

    if (phone) {
      const cleanPhone = String(phone).trim();
      const dupPhone = await User.findOne({ phone: cleanPhone, _id: { $ne: admin.userId } });
      if (dupPhone) {
        return res.status(409).json({ success: false, message: 'Another account already uses this phone number.' });
      }
      admin.phone = cleanPhone;
    }

    if (fullName !== undefined && String(fullName).trim()) admin.fullName = String(fullName).trim();
    if (shopId) admin.shopId = shopId;
    if (branchId !== undefined) admin.branchId = branchId || null;
    if (isActive !== undefined) admin.isActive = Boolean(isActive);

    await admin.save();
    await User.findByIdAndUpdate(admin.userId, {
      name: admin.fullName,
      email: admin.email,
      phone: admin.phone,
      shopId: admin.shopId,
      branchId: admin.branchId,
      isActive: admin.isActive
    });

    await admin.populate('shopId', 'name');
    await admin.populate('branchId', 'name');

    res.status(200).json({
      success: true,
      message: isActive === true ? 'Admin activated successfully' : isActive === false ? 'Admin deactivated' : 'Admin updated successfully',
      admin
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const deleteAdmin = async (req, res) => {
  try {
    const admin = await Admin.findById(req.params.id);
    if (!admin) {
      return res.status(404).json({ success: false, message: 'Admin not found' });
    }

    const targetUser = await User.findById(admin.userId);
    if (targetUser && targetUser.role === 'owner') {
      return res.status(403).json({
        success: false,
        message: 'Protected Owner accounts cannot be deleted.'
      });
    }

    if (String(admin.userId) === String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You cannot delete your own active session account.'
      });
    }

    const totalAdmins = await Admin.countDocuments({});
    if (admin.adminId === 'ADM-101' || totalAdmins <= 1) {
      return res.status(409).json({
        success: false,
        message: 'The primary administrator account is protected and cannot be deleted. You can edit or deactivate it instead.'
      });
    }

    await User.findByIdAndDelete(admin.userId);
    await Admin.findByIdAndDelete(admin._id);
    res.status(200).json({ success: true, message: 'Admin deleted permanently' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * ====================================================
 * INVESTMENT MANAGEMENT (OWNER)
 * ====================================================
 */
const getInvestments = async (req, res) => {
  try {
    const { shopId } = req.query;
    const filter = shopId ? { shopId } : {};
    const investments = await Investment.find(filter).populate('shopId', 'name').sort({ date: -1 });

    const totalInvestment = investments.reduce((sum, i) => sum + i.amount, 0);

    res.status(200).json({ success: true, totalInvestment, investments });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const createInvestment = async (req, res) => {
  try {
    const {
      title,
      amount,
      category,
      shopId,
      branchId,
      sourceOfFunds,
      notes,
      date,
      purpose,
      expectedProfit,
      duration,
      expectedReturnPercentage
    } = req.body;

    const numericAmount = Number(amount);
    const numericExpectedProfit = Number(expectedProfit);
    const numericExpectedReturn = Number(expectedReturnPercentage);
    const investmentDate = date ? new Date(date) : new Date();
    const invalidDateOnly = Number.isFinite(investmentDate.getTime()) &&
      typeof date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      investmentDate.toISOString().slice(0, 10) !== date;

    if (!shopId || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Select a shop and enter a valid investment amount greater than zero.'
      });
    }

    if (
      expectedProfit === undefined ||
      expectedProfit === null ||
      expectedProfit === '' ||
      !Number.isFinite(numericExpectedProfit) ||
      numericExpectedProfit < 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid expected profit amount.'
      });
    }

    if (
      !purpose ||
      !investmentPurposes.includes(purpose) ||
      !duration ||
      !investmentDurations.includes(duration)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Select a valid investment purpose and duration.'
      });
    }

    if (
      expectedReturnPercentage === undefined ||
      expectedReturnPercentage === null ||
      expectedReturnPercentage === '' ||
      !Number.isFinite(numericExpectedReturn) ||
      numericExpectedReturn < 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid expected return percentage.'
      });
    }

    if (!Number.isFinite(investmentDate.getTime()) || invalidDateOnly) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid investment date.'
      });
    }

    const investmentId = `INV-${crypto.randomUUID()}`;

    const investment = await Investment.create({
      investmentId,
      shopId,
      branchId: branchId || null,
      title: title || `Investment - ${purpose}`,
      amount: numericAmount,
      category: category || 'Additional Working Capital',
      purpose,
      expectedProfit: numericExpectedProfit,
      duration,
      expectedReturnPercentage: numericExpectedReturn,
      sourceOfFunds: sourceOfFunds || 'Owner Equity',
      notes: notes || '',
      date: investmentDate,
      recordedBy: req.user._id
    });

    res.status(201).json({ success: true, message: 'Investment recorded successfully', investment });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const updateInvestment = async (req, res) => {
  try {
    const {
      title,
      amount,
      shopId,
      expectedProfit,
      date,
      duration,
      expectedReturnPercentage,
      purpose,
      notes
    } = req.body;
    const numericAmount = Number(amount);
    const numericExpectedProfit = Number(expectedProfit);
    const numericExpectedReturn = Number(expectedReturnPercentage);
    const investmentDate = new Date(date);
    const invalidDateOnly = Number.isFinite(investmentDate.getTime()) &&
      typeof date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      investmentDate.toISOString().slice(0, 10) !== date;

    if (!title?.trim() || !shopId || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Enter an investment name, select a shop, and provide a valid amount.'
      });
    }

    if (
      expectedProfit === undefined ||
      expectedProfit === null ||
      expectedProfit === '' ||
      !Number.isFinite(numericExpectedProfit) ||
      numericExpectedProfit < 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid expected profit amount.'
      });
    }

    if (!purpose || !investmentPurposes.includes(purpose) || !duration || !investmentDurations.includes(duration)) {
      return res.status(400).json({
        success: false,
        message: 'Select a valid investment purpose and duration.'
      });
    }

    if (
      expectedReturnPercentage === undefined ||
      expectedReturnPercentage === null ||
      expectedReturnPercentage === '' ||
      !Number.isFinite(numericExpectedReturn) ||
      numericExpectedReturn < 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid expected return percentage.'
      });
    }

    if (!Number.isFinite(investmentDate.getTime()) || invalidDateOnly) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid investment date.'
      });
    }

    const investment = await Investment.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          title: title.trim(),
          amount: numericAmount,
          shopId,
          expectedProfit: numericExpectedProfit,
          date: investmentDate,
          duration,
          expectedReturnPercentage: numericExpectedReturn,
          purpose,
          notes: notes || ''
        }
      },
      { new: true, runValidators: true }
    ).populate('shopId', 'name');

    if (!investment) {
      return res.status(404).json({ success: false, message: 'Investment not found.' });
    }

    return res.status(200).json({
      success: true,
      message: 'Investment updated successfully.',
      investment
    });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(404).json({ success: false, message: 'Investment not found.' });
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};

const deleteInvestment = async (req, res) => {
  try {
    const investment = await Investment.findByIdAndDelete(req.params.id);
    if (!investment) {
      return res.status(404).json({ success: false, message: 'Investment not found.' });
    }

    return res.status(200).json({
      success: true,
      message: 'Investment deleted successfully.',
      investmentId: investment._id
    });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(404).json({ success: false, message: 'Investment not found.' });
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * ====================================================
 * EXPENSE MANAGEMENT (OWNER)
 * ====================================================
 */
const getExpenses = async (req, res) => {
  try {
    const { shopId, category } = req.query;
    const filter = {};
    if (shopId) filter.shopId = shopId;
    if (category) filter.category = category;

    const expenses = await Expense.find(filter).populate('shopId', 'name').sort({ date: -1 });
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

    res.status(200).json({ success: true, totalExpenses, expenses });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const createExpense = async (req, res) => {
  try {
    const { title, amount, category, shopId, branchId, paymentMethod, vendorName, invoiceNumber, notes, date } = req.body;

    const count = await Expense.countDocuments();
    const expenseId = `EXP-${Date.now().toString().slice(-6)}-${count + 1}`;

    const expense = await Expense.create({
      expenseId,
      shopId,
      branchId: branchId || null,
      title,
      amount: Number(amount),
      category,
      paymentMethod: paymentMethod || 'Bank Transfer',
      vendorName: vendorName || '',
      invoiceNumber: invoiceNumber || '',
      notes: notes || '',
      date: date || new Date(),
      approvedBy: req.user._id
    });

    res.status(201).json({ success: true, message: 'Expense recorded successfully', expense });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const updateExpense = async (req, res) => {
  try {
    const { title, amount, category, shopId, branchId, paymentMethod, vendorName, invoiceNumber, notes, date } = req.body;
    const expense = await Expense.findById(req.params.id);
    if (!expense) {
      return res.status(404).json({ success: false, message: 'Expense record not found.' });
    }
    if (title !== undefined && String(title).trim()) expense.title = String(title).trim();
    if (amount !== undefined) {
      const numericAmount = Number(amount);
      if (!Number.isFinite(numericAmount) || numericAmount < 0) {
        return res.status(400).json({ success: false, message: 'Expense amount must be zero or positive.' });
      }
      expense.amount = numericAmount;
    }
    if (category) expense.category = category;
    if (shopId) expense.shopId = shopId;
    if (branchId !== undefined) expense.branchId = branchId || null;
    if (paymentMethod) expense.paymentMethod = paymentMethod;
    if (vendorName !== undefined) expense.vendorName = vendorName;
    if (invoiceNumber !== undefined) expense.invoiceNumber = invoiceNumber;
    if (notes !== undefined) expense.notes = notes;
    if (date) expense.date = new Date(date);

    await expense.save();
    await expense.populate('shopId', 'name');
    res.status(200).json({ success: true, message: 'Expense updated successfully', expense });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const deleteExpense = async (req, res) => {
  try {
    const expense = await Expense.findByIdAndDelete(req.params.id);
    if (!expense) {
      return res.status(404).json({ success: false, message: 'Expense record not found.' });
    }
    res.status(200).json({ success: true, message: 'Expense deleted permanently.', expenseId: expense._id });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * ====================================================
 * PROFIT & LOSS MANAGEMENT (OWNER)
 * ====================================================
 */
const getProfitLossReport = async (req, res) => {
  try {
    const { shopId, startDate, endDate } = req.query;

    const orderFilter = {
      paymentStatus: { $in: ['PAID', 'PENDING'] },
      orderStatus: { $ne: 'CANCELLED' }
    };
    const expFilter = {};

    if (shopId) {
      orderFilter.shopId = shopId;
      expFilter.shopId = shopId;
    }

    if (startDate || endDate) {
      orderFilter.createdAt = {};
      expFilter.date = {};
      if (startDate) {
        orderFilter.createdAt.$gte = new Date(startDate);
        expFilter.date.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        orderFilter.createdAt.$lte = end;
        expFilter.date.$lte = end;
      }
    }

    const orders = await Order.find(orderFilter);
    const expenses = await Expense.find(expFilter);

    // Revenue
    const totalSalesRevenue = orders.reduce((sum, o) => sum + (o.grandTotal || 0), 0);
    // Cost of Goods Sold (Purchase Cost)
    const costOfGoodsSold = orders.reduce((sum, o) => sum + (o.totalCost || 0), 0);
    // Gross Profit
    const grossProfit = Math.round((totalSalesRevenue - costOfGoodsSold) * 100) / 100;

    // Operating Expenses breakdown by category
    const expenseBreakdown = {};
    let totalOperatingExpenses = 0;
    expenses.forEach(e => {
      totalOperatingExpenses += e.amount;
      expenseBreakdown[e.category] = (expenseBreakdown[e.category] || 0) + e.amount;
    });

    // Net Profit
    const netProfit = Math.round((grossProfit - totalOperatingExpenses) * 100) / 100;

    // Margins
    const grossMarginPercent = totalSalesRevenue > 0 ? Math.round((grossProfit / totalSalesRevenue) * 1000) / 10 : 0;
    const netMarginPercent = totalSalesRevenue > 0 ? Math.round((netProfit / totalSalesRevenue) * 1000) / 10 : 0;

    res.status(200).json({
      success: true,
      summary: {
        totalSalesRevenue: Math.round(totalSalesRevenue * 100) / 100,
        costOfGoodsSold: Math.round(costOfGoodsSold * 100) / 100,
        grossProfit,
        totalOperatingExpenses: Math.round(totalOperatingExpenses * 100) / 100,
        netProfit,
        grossMarginPercent,
        netMarginPercent,
        ordersProcessed: orders.length
      },
      expenseBreakdown
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getOwnerDashboardStats,
  getShops,
  createShop,
  updateShop,
  deleteShop,
  getBranches,
  createBranch,
  updateBranch,
  deleteBranch,
  getAdmins,
  createAdmin,
  updateAdmin,
  deleteAdmin,
  getInvestments,
  createInvestment,
  updateInvestment,
  deleteInvestment,
  getExpenses,
  createExpense,
  updateExpense,
  deleteExpense,
  getProfitLossReport
};

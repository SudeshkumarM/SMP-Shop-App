const express = require('express');
const router = express.Router();
const {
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
} = require('../controllers/ownerController');
const { protect, authorize } = require('../middleware/authMiddleware');

const {
  getWhatsAppSettings,
  updateWhatsAppSettings,
  getWhatsAppLogs
} = require('../controllers/adminController');

router.use(protect);
router.use(authorize('owner'));

router.get('/dashboard-stats', getOwnerDashboardStats);

// WhatsApp Master Owner Settings
router.get('/whatsapp-settings', getWhatsAppSettings);
router.put('/whatsapp-settings', updateWhatsAppSettings);
router.get('/whatsapp-logs', getWhatsAppLogs);

// Store Management (Owner Only)
router.get('/shops', getShops);
router.post('/shops', createShop);
router.put('/shops/:id', updateShop);
router.delete('/shops/:id', deleteShop);

// Branch Management (Owner Only)
router.get('/branches', getBranches);
router.post('/branches', createBranch);
router.put('/branches/:id', updateBranch);
router.delete('/branches/:id', deleteBranch);

// Admin Management
router.get('/admins', getAdmins);
router.post('/admins', createAdmin);
router.put('/admins/:id', updateAdmin);
router.delete('/admins/:id', deleteAdmin);

// Investment Management
router.get('/investments', getInvestments);
router.post('/investments', createInvestment);
router.put('/investments/:id', updateInvestment);
router.delete('/investments/:id', deleteInvestment);

// Expense Management
router.get('/expenses', getExpenses);
router.post('/expenses', createExpense);
router.put('/expenses/:id', updateExpense);
router.delete('/expenses/:id', deleteExpense);

// Profit & Loss
router.get('/profit-loss', getProfitLossReport);

module.exports = router;

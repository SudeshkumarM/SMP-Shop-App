const mongoose = require('mongoose');

const shopSchema = new mongoose.Schema({
  shopCode: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  category: {
    type: String,
    required: true,
    enum: [
      'Dress & Apparel',
      'Clothing Shop',
      'Electronics',
      'Grocery & Supermarket',
      'Footwear',
      'Accessories',
      'Multi-Department Retail'
    ],
    default: 'Dress & Apparel'
  },
  description: {
    type: String,
    default: ''
  },
  logo: {
    type: String,
    default: ''
  },
  gstNumber: {
    type: String,
    trim: true,
    default: '33AAAAA0000A1Z5'
  },
  contactEmail: {
    type: String,
    required: true,
    lowercase: true,
    trim: true
  },
  contactPhone: {
    type: String,
    required: true,
    trim: true
  },
  address: {
    fullAddress: { type: String, default: '', trim: true },
    street: { type: String, default: '', trim: true },
    area: { type: String, default: '', trim: true },
    city: { type: String, default: '', trim: true },
    district: { type: String, default: '', trim: true },
    state: { type: String, default: '', trim: true },
    pincode: { type: String, default: '', trim: true },
    country: { type: String, default: 'India', trim: true }
  },
  primaryBranchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Branch',
    default: null
  },
  isActive: {
    type: Boolean,
    default: true
  },
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  settings: {
    currency: { type: String, default: 'INR' },
    currencySymbol: { type: String, default: '₹' },
    updatedAt: { type: Date, default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    customerAccess: {
      customerLoginEnabled: { type: Boolean, default: true },
      customerRegistrationEnabled: { type: Boolean, default: true },
      temporaryUnavailable: { type: Boolean, default: false },
      unavailableTitle: { type: String, default: 'Temporarily Unavailable', trim: true },
      unavailableMessage: { type: String, default: '', maxlength: 1000 },
      updatedAt: { type: Date, default: null },
      updatedBy: { type: String, default: '' }
    },
    customerSystem: {
      customerSystemEnabled: { type: Boolean, default: true },
      maintenanceMode: { type: Boolean, default: false },
      maintenanceTitle: { type: String, default: 'Temporarily Unavailable', trim: true, maxlength: 120 },
      maintenanceReason: { type: String, default: '', maxlength: 1000 },
      updatedAt: { type: Date, default: null },
      updatedBy: { type: String, default: '' }
    },
    defaultGstPercent: { type: Number, default: 5 },
    lowStockThreshold: { type: Number, default: 10 },
    enablePosBarcodeScan: { type: Boolean, default: true },
    invoicePrefix: { type: String, default: 'SMP' },
    deliverySettings: {
      enabled: { type: Boolean, default: true },
      deliveryCharge: { type: Number, default: 50 },
      freeDeliveryThreshold: { type: Number, default: 1000 },
      chargeType: { type: String, enum: ['FLAT', 'PERCENT'], default: 'FLAT' },
      description: { type: String, default: 'Standard Express Shipping (2-3 business days)' },
      updatedAt: { type: Date, default: null },
      updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
    },
    gstSettings: {
      enabled: { type: Boolean, default: true },
      defaultGstPercent: { type: Number, default: 5 },
      gstNumber: { type: String, default: '33AAAAA0000A1Z5' },
      compositionScheme: { type: Boolean, default: false },
      updatedAt: { type: Date, default: null },
      updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
    },
    whatsappSettings: {
      enabled: { type: Boolean, default: false },
      apiUrl: { type: String, default: 'https://graph.facebook.com/v18.0' },
      apiKey: { type: String, default: '' },
      phoneNumberId: { type: String, default: '' },
      businessAccountId: { type: String, default: '' },
      businessPhoneNumber: { type: String, default: '+91 98400 12345' },
      adminNotificationNumber: { type: String, default: '+91 98400 23456' },
      ownerNotificationNumber: { type: String, default: '+91 98400 12345' },
      notifyOnNewBill: { type: Boolean, default: true },
      notifyOnOrderConfirmation: { type: Boolean, default: true },
      notifyOnPaymentConfirmation: { type: Boolean, default: true },
      notifyOnOffer: { type: Boolean, default: false },
      notifyOnCoupon: { type: Boolean, default: false },
      notifyOnInvoice: { type: Boolean, default: true },
      notifyOnFailedMessage: { type: Boolean, default: true },
      notifyOnSystemAlerts: { type: Boolean, default: true },
      apiConnectionStatus: { type: String, enum: ['CONNECTED', 'SIMULATED', 'DISCONNECTED'], default: 'SIMULATED' },
      updatedAt: { type: Date, default: null },
      updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
    }
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Shop', shopSchema);

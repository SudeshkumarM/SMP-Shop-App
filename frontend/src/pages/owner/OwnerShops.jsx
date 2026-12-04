import React, { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import socket from '../../services/socket';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

const emptyShopForm = {
  shopCode: '',
  name: '',
  category: 'Dress & Apparel',
  contactEmail: '',
  contactPhone: '',
  gstNumber: '33AAAAA0000A1Z5',
  fullAddress: '',
  street: '',
  area: '',
  city: '',
  district: '',
  state: '',
  pincode: '',
  country: 'India',
  description: ''
};

const formatShopAddress = (address = {}) => (
  address.fullAddress ||
  [
    address.street,
    address.area,
    address.city,
    address.district,
    address.state,
    address.pincode,
    address.country
  ].filter(Boolean).join(', ')
);

const OwnerShops = () => {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingShopId, setDeletingShopId] = useState(null);
  const [actionNotice, setActionNotice] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingShop, setEditingShop] = useState(null);
  const { addToast } = useToast();

  const [formData, setFormData] = useState(emptyShopForm);

  const fetchShops = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/owner/shops');
      if (res.data?.success) {
        setShops(res.data.shops || []);
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to load shops', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    if (!isOwner) {
      setLoading(false);
      return undefined;
    }
    fetchShops();

    const handleRealtimeShop = () => {
      fetchShops();
    };
    socket.on('shop:updated', handleRealtimeShop);
    socket.on('branch:updated', handleRealtimeShop);
    return () => {
      socket.off('shop:updated', handleRealtimeShop);
      socket.off('branch:updated', handleRealtimeShop);
    };
  }, [isOwner, fetchShops]);

  const handleCreateShop = async (e) => {
    e.preventDefault();
    if (!isOwner) {
      addToast('Only the Owner account can create shops.', 'error');
      return;
    }
    setSubmitting(true);
    setActionNotice(null);
    try {
      const res = await api.post('/owner/shops', formData);
      if (res.data?.success) {
        const msg = res.data.message || 'Shop created successfully!';
        addToast(msg, 'success');
        setActionNotice({ type: 'success', text: msg });
        setShowAddModal(false);
        setFormData(emptyShopForm);
        await fetchShops();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to create shop';
      addToast(msg, 'error');
      setActionNotice({ type: 'danger', text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEdit = (shop) => {
    setActionNotice(null);
    setEditingShop({
      ...shop,
      shopCode: shop.shopCode || '',
      name: shop.name || '',
      category: shop.category || 'Dress & Apparel',
      contactEmail: shop.contactEmail || '',
      contactPhone: shop.contactPhone || '',
      gstNumber: shop.gstNumber || '',
      description: shop.description || '',
      isActive: shop.isActive !== false,
      fullAddress: shop.address?.fullAddress || '',
      street: shop.address?.street || '',
      area: shop.address?.area || '',
      city: shop.address?.city || '',
      district: shop.address?.district || '',
      state: shop.address?.state || '',
      pincode: shop.address?.pincode || '',
      country: shop.address?.country || 'India'
    });
  };

  const handleUpdateShop = async (e) => {
    e.preventDefault();
    if (!isOwner || !editingShop) return;
    setSubmitting(true);
    setActionNotice(null);
    try {
      const res = await api.put(`/owner/shops/${editingShop._id}`, {
        shopCode: editingShop.shopCode,
        name: editingShop.name,
        category: editingShop.category,
        contactEmail: editingShop.contactEmail,
        contactPhone: editingShop.contactPhone,
        gstNumber: editingShop.gstNumber,
        description: editingShop.description,
        isActive: editingShop.isActive,
        fullAddress: editingShop.fullAddress,
        street: editingShop.street,
        area: editingShop.area,
        city: editingShop.city,
        district: editingShop.district,
        state: editingShop.state,
        pincode: editingShop.pincode,
        country: editingShop.country
      });
      if (res.data?.success) {
        const msg = res.data.message || 'Shop details updated';
        addToast(msg, 'success');
        setActionNotice({ type: 'success', text: msg });
        setEditingShop(null);
        await fetchShops();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Update failed';
      addToast(msg, 'error');
      setActionNotice({ type: 'danger', text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (shop) => {
    if (!isOwner) {
      addToast('Only the Owner account can activate or deactivate shops.', 'error');
      return;
    }
    const nextActive = !shop.isActive;
    const actionLabel = nextActive ? 'activate' : 'deactivate';
    if (!window.confirm(`Are you sure you want to ${actionLabel} "${shop.name}"?`)) return;
    setActionNotice(null);
    try {
      const res = await api.put(`/owner/shops/${shop._id}`, { isActive: nextActive });
      if (res.data?.success) {
        const msg = res.data.message || `Shop ${actionLabel}d`;
        addToast(msg, nextActive ? 'success' : 'info');
        setActionNotice({ type: 'success', text: msg });
        await fetchShops();
      }
    } catch (err) {
      const msg = err.response?.data?.message || `Failed to ${actionLabel} shop`;
      addToast(msg, 'error');
      setActionNotice({ type: 'danger', text: msg });
    }
  };

  const handlePermanentDeleteShop = async (shop) => {
    if (!isOwner) {
      addToast('Only the Owner account can delete shops.', 'error');
      return;
    }
    if (!window.confirm(`Permanently delete shop "${shop.name}" (${shop.shopCode})? This cannot be undone.`)) {
      return;
    }
    setDeletingShopId(shop._id);
    setActionNotice(null);
    try {
      const res = await api.delete(`/owner/shops/${shop._id}?permanent=true`);
      if (res.data?.success) {
        const msg = res.data.message || 'Shop permanently deleted';
        addToast(msg, 'success');
        setActionNotice({ type: 'success', text: msg });
        await fetchShops();
      }
    } catch (err) {
      const data = err.response?.data;
      if (err.response?.status === 409 && data?.requiresUnlink) {
        const proceedUnlink = window.confirm(
          `${data.message}\n\nNote: This will remove branches linked only to "${shop.name}" and unlink associated accounts, categories, products, and records without deleting products or accounts. Proceed?`
        );
        if (proceedUnlink) {
          try {
            const unlinkRes = await api.delete(`/owner/shops/${shop._id}?permanent=true&unlink=true`);
            if (unlinkRes.data?.success) {
              const msg = unlinkRes.data.message || 'Shop permanently deleted';
              addToast(msg, 'success');
              setActionNotice({ type: 'success', text: msg });
              await fetchShops();
              return;
            }
          } catch (unlinkErr) {
            const uMsg = unlinkErr.response?.data?.message || 'Failed to delete shop';
            addToast(uMsg, 'error');
            setActionNotice({ type: 'danger', text: uMsg });
            return;
          }
        }
      }
      const msg = data?.message || 'Failed to delete shop';
      addToast(msg, 'error');
      setActionNotice({ type: 'danger', text: msg });
    } finally {
      setDeletingShopId(null);
    }
  };

  return (
    <div className="fade-in">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
        <div>
          <h3 className="fw-bold brand-font mb-0">Multi-Shop Platform Directory</h3>
          <small className="text-muted">Owner-only shop governance, status management, and branch associations</small>
        </div>

        <button onClick={() => setShowAddModal(true)} disabled={!isOwner} className="btn btn-primary btn-sm rounded-pill px-3 fw-semibold">
          <i className="bi bi-plus-lg me-1"></i> Add New Retail Shop
        </button>
      </div>

      {actionNotice && (
        <div className={`alert alert-${actionNotice.type} alert-dismissible fade show d-flex align-items-center justify-content-between mb-3`} role="alert">
          <div>
            <i className={`bi ${actionNotice.type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'} me-2`}></i>
            {actionNotice.text}
          </div>
          <button type="button" className="btn-close" aria-label="Close" onClick={() => setActionNotice(null)}></button>
        </div>
      )}

      <div className="row g-3 mb-4">
        {loading ? (
          <div className="col-12 text-center py-5">
            <div className="spinner-border text-primary" role="status"></div>
          </div>
        ) : shops.length === 0 ? (
          <div className="col-12 text-center py-5 text-muted">No shops registered yet.</div>
        ) : (
          shops.map((shop) => (
            <div className="col-lg-6" key={shop._id}>
              <div className="smp-card p-4 bg-white h-100 shadow-sm border-0 d-flex flex-column justify-content-between">
                <div>
                  <div className="d-flex justify-content-between align-items-start mb-2">
                    <div>
                      <span className="badge bg-primary text-uppercase me-2">{shop.shopCode}</span>
                      <span className="badge bg-secondary">{shop.category}</span>
                      <h4 className="fw-bold brand-font text-dark mt-2 mb-1">{shop.name}</h4>
                    </div>
                    {shop.isActive ? (
                      <span className="badge bg-success">Active</span>
                    ) : (
                      <span className="badge bg-danger">Deactivated</span>
                    )}
                  </div>

                  <p className="small text-secondary mb-3">{shop.description || 'Retail establishment under SMP Platform'}</p>

                  <div className="small text-muted mb-2">
                    <i className="bi bi-geo-alt me-1 text-danger"></i>
                    {formatShopAddress(shop.address) || 'No address set'}
                  </div>
                  <div className="small text-muted mb-2">
                    <i className="bi bi-telephone me-1 text-primary"></i> {shop.contactPhone} | <i className="bi bi-envelope me-1 text-primary"></i> {shop.contactEmail}
                  </div>
                  <div className="small text-muted mb-2 font-monospace">
                    <strong>GSTIN:</strong> {shop.gstNumber}
                  </div>
                  <div className="small text-muted mb-3">
                    <i className="bi bi-building me-1 text-info"></i>
                    <strong>Branch:</strong>{' '}
                    {shop.primaryBranch
                      ? `${shop.primaryBranch.name} (${shop.primaryBranch.branchCode})`
                      : shop.branchCount > 0
                        ? `${shop.branchCount} branch(es) linked`
                        : 'No branch configured yet'}
                  </div>
                </div>

                <div className="pt-3 border-top d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <small className="text-muted">Currency: {shop.settings?.currencySymbol || '₹'} ({shop.settings?.currency || 'INR'})</small>
                  <div className="btn-group btn-group-sm">
                    <button onClick={() => handleOpenEdit(shop)} className="btn btn-outline-secondary">
                      <i className="bi bi-pencil me-1"></i> Edit
                    </button>
                    <button
                      onClick={() => handleToggleActive(shop)}
                      className={`btn ${shop.isActive ? 'btn-outline-warning' : 'btn-outline-success'}`}
                    >
                      <i className={`bi ${shop.isActive ? 'bi-pause-circle' : 'bi-check-circle'} me-1`}></i>
                      {shop.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      onClick={() => handlePermanentDeleteShop(shop)}
                      disabled={deletingShopId === shop._id}
                      className="btn btn-outline-danger"
                      title="Permanently Delete Shop"
                    >
                      {deletingShopId === shop._id ? (
                        <span className="spinner-border spinner-border-sm" role="status"></span>
                      ) : (
                        <i className="bi bi-trash3"></i>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add Shop Modal */}
      {showAddModal && (
        <div className="modal show d-block bg-dark bg-opacity-75 fade-in" tabIndex="-1">
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-0 pb-0">
                <h5 className="modal-title fw-bold">Register New Retail Shop</h5>
                <button type="button" className="btn-close" onClick={() => setShowAddModal(false)}></button>
              </div>
              <form onSubmit={handleCreateShop}>
                <div className="modal-body">
                  <div className="row g-3">
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Unique Shop Code *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. SMP-02"
                        className="form-control text-uppercase"
                        value={formData.shopCode}
                        onChange={(e) => setFormData({ ...formData, shopCode: e.target.value })}
                      />
                    </div>
                    <div className="col-md-8">
                      <label className="form-label small fw-semibold">Shop Name *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. SMP Tech World"
                        className="form-control"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Retail Category *</label>
                      <select
                        className="form-select"
                        value={formData.category}
                        onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                      >
                        <option value="Dress & Apparel">Dress & Apparel</option>
                        <option value="Clothing Shop">Clothing Shop</option>
                        <option value="Electronics">Electronics & Appliances</option>
                        <option value="Grocery & Supermarket">Grocery & Supermarket</option>
                        <option value="Footwear">Footwear & Shoes</option>
                        <option value="Accessories">Accessories & Jewelry</option>
                        <option value="Multi-Department Retail">Multi-Department Mall Retail</option>
                      </select>
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">GSTIN *</label>
                      <input
                        type="text"
                        required
                        className="form-control font-monospace text-uppercase"
                        value={formData.gstNumber}
                        onChange={(e) => setFormData({ ...formData, gstNumber: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Shop Mobile Number *</label>
                      <input
                        type="tel"
                        required
                        className="form-control"
                        value={formData.contactPhone}
                        onChange={(e) => setFormData({ ...formData, contactPhone: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Shop Email *</label>
                      <input
                        type="email"
                        required
                        className="form-control"
                        value={formData.contactEmail}
                        onChange={(e) => setFormData({ ...formData, contactEmail: e.target.value })}
                      />
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Complete Shop Address</label>
                      <textarea
                        rows="2"
                        className="form-control"
                        placeholder="Complete formatted shop address"
                        value={formData.fullAddress}
                        onChange={(e) => setFormData({ ...formData, fullAddress: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Street Address</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Door No, Street, Mall Level"
                        value={formData.street}
                        onChange={(e) => setFormData({ ...formData, street: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Area / Locality</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Area / Locality"
                        value={formData.area}
                        onChange={(e) => setFormData({ ...formData, area: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4 col-6">
                      <label className="form-label small fw-semibold">City</label>
                      <input
                        type="text"
                        className="form-control"
                        value={formData.city}
                        onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4 col-6">
                      <label className="form-label small fw-semibold">District</label>
                      <input
                        type="text"
                        className="form-control"
                        value={formData.district}
                        onChange={(e) => setFormData({ ...formData, district: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4 col-6">
                      <label className="form-label small fw-semibold">State</label>
                      <input
                        type="text"
                        className="form-control"
                        value={formData.state}
                        onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6 col-6">
                      <label className="form-label small fw-semibold">PIN Code</label>
                      <input
                        type="text"
                        maxLength="6"
                        className="form-control"
                        value={formData.pincode}
                        onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Country</label>
                      <input
                        type="text"
                        className="form-control"
                        value={formData.country}
                        onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                      />
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Shop Description</label>
                      <textarea
                        rows="2"
                        className="form-control"
                        value={formData.description}
                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      ></textarea>
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-0 pt-0">
                  <button type="button" className="btn btn-outline-secondary" onClick={() => setShowAddModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="btn btn-primary px-4 fw-semibold">
                    {submitting ? 'Creating...' : 'Create Retail Shop'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Complete Edit Shop Modal */}
      {editingShop && (
        <div className="modal show d-block bg-dark bg-opacity-75 fade-in" tabIndex="-1">
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-0 pb-0">
                <h5 className="modal-title fw-bold">Edit Complete Shop Details ({editingShop.shopCode})</h5>
                <button type="button" className="btn-close" onClick={() => setEditingShop(null)}></button>
              </div>
              <form onSubmit={handleUpdateShop}>
                <div className="modal-body">
                  <div className="row g-3">
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Shop Code *</label>
                      <input
                        type="text"
                        required
                        className="form-control text-uppercase"
                        value={editingShop.shopCode}
                        onChange={(e) => setEditingShop({ ...editingShop, shopCode: e.target.value })}
                      />
                    </div>
                    <div className="col-md-8">
                      <label className="form-label small fw-semibold">Shop Name *</label>
                      <input
                        type="text"
                        required
                        className="form-control"
                        value={editingShop.name}
                        onChange={(e) => setEditingShop({ ...editingShop, name: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Retail Category</label>
                      <select
                        className="form-select"
                        value={editingShop.category || 'Dress & Apparel'}
                        onChange={(e) => setEditingShop({ ...editingShop, category: e.target.value })}
                      >
                        <option value="Dress & Apparel">Dress & Apparel</option>
                        <option value="Clothing Shop">Clothing Shop</option>
                        <option value="Electronics">Electronics</option>
                        <option value="Grocery & Supermarket">Grocery & Supermarket</option>
                        <option value="Footwear">Footwear</option>
                        <option value="Accessories">Accessories</option>
                        <option value="Multi-Department Retail">Multi-Department Retail</option>
                      </select>
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">GST Number (GSTIN) *</label>
                      <input
                        type="text"
                        required
                        className="form-control font-monospace text-uppercase"
                        value={editingShop.gstNumber}
                        onChange={(e) => setEditingShop({ ...editingShop, gstNumber: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Shop Mobile Number *</label>
                      <input
                        type="tel"
                        required
                        className="form-control"
                        value={editingShop.contactPhone}
                        onChange={(e) => setEditingShop({ ...editingShop, contactPhone: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Shop Email *</label>
                      <input
                        type="email"
                        required
                        className="form-control"
                        value={editingShop.contactEmail}
                        onChange={(e) => setEditingShop({ ...editingShop, contactEmail: e.target.value })}
                      />
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Complete Shop Address</label>
                      <textarea
                        rows="2"
                        className="form-control"
                        value={editingShop.fullAddress || ''}
                        onChange={(e) => setEditingShop({ ...editingShop, fullAddress: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Street Address</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingShop.street || ''}
                        onChange={(e) => setEditingShop({ ...editingShop, street: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Area / Locality</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingShop.area || ''}
                        onChange={(e) => setEditingShop({ ...editingShop, area: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4 col-6">
                      <label className="form-label small fw-semibold">City</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingShop.city || ''}
                        onChange={(e) => setEditingShop({ ...editingShop, city: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4 col-6">
                      <label className="form-label small fw-semibold">District</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingShop.district || ''}
                        onChange={(e) => setEditingShop({ ...editingShop, district: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4 col-6">
                      <label className="form-label small fw-semibold">State</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingShop.state || ''}
                        onChange={(e) => setEditingShop({ ...editingShop, state: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6 col-6">
                      <label className="form-label small fw-semibold">PIN Code</label>
                      <input
                        type="text"
                        maxLength="6"
                        className="form-control"
                        value={editingShop.pincode || ''}
                        onChange={(e) => setEditingShop({ ...editingShop, pincode: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Country</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingShop.country || 'India'}
                        onChange={(e) => setEditingShop({ ...editingShop, country: e.target.value })}
                      />
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Description</label>
                      <textarea
                        rows="2"
                        className="form-control"
                        value={editingShop.description || ''}
                        onChange={(e) => setEditingShop({ ...editingShop, description: e.target.value })}
                      />
                    </div>
                    <div className="col-12">
                      <div className="form-check">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          id="shopActiveEditCheck"
                          checked={Boolean(editingShop.isActive)}
                          onChange={(e) => setEditingShop({ ...editingShop, isActive: e.target.checked })}
                        />
                        <label className="form-check-label small fw-semibold" htmlFor="shopActiveEditCheck">
                          Shop Active
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-0 pt-0">
                  <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setEditingShop(null)}>
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="btn btn-primary btn-sm px-4 fw-semibold">
                    {submitting ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OwnerShops;

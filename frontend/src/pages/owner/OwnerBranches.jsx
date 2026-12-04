import React, { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import socket from '../../services/socket';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

const emptyBranchForm = {
  shopId: '',
  branchCode: '',
  name: '',
  phone: '',
  email: '',
  gstNumber: '',
  fullAddress: '',
  street: '',
  area: '',
  city: '',
  district: '',
  state: '',
  pincode: '',
  country: 'India',
  isMainBranch: false
};

const formatBranchAddress = (address = {}) => (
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

const OwnerBranches = () => {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';

  const [branches, setBranches] = useState([]);
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingBranchId, setDeletingBranchId] = useState(null);
  const [actionNotice, setActionNotice] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingBranch, setEditingBranch] = useState(null);
  const [viewingBranch, setViewingBranch] = useState(null);
  const { addToast } = useToast();

  const [formData, setFormData] = useState(emptyBranchForm);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, sRes] = await Promise.all([
        api.get('/owner/branches'),
        api.get('/owner/shops')
      ]);
      if (bRes.data?.success) setBranches(bRes.data.branches || []);
      if (sRes.data?.success) {
        const shopList = sRes.data.shops || [];
        setShops(shopList);
        if (shopList.length > 0) {
          setFormData((prev) => ({ ...prev, shopId: prev.shopId || shopList[0]._id }));
        }
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to load branches', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    if (!isOwner) {
      setLoading(false);
      return undefined;
    }
    fetchData();

    const handleRealtimeBranch = () => {
      fetchData();
    };
    socket.on('branch:updated', handleRealtimeBranch);
    socket.on('shop:updated', handleRealtimeBranch);
    return () => {
      socket.off('branch:updated', handleRealtimeBranch);
      socket.off('shop:updated', handleRealtimeBranch);
    };
  }, [isOwner, fetchData]);

  const handleOpenAdd = () => {
    if (!isOwner) {
      addToast('Only the Owner account can manage branches.', 'error');
      return;
    }
    setActionNotice(null);
    setFormData({
      ...emptyBranchForm,
      shopId: shops[0]?._id || ''
    });
    setShowAddModal(true);
  };

  const handleCreateBranch = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setActionNotice(null);
    try {
      const res = await api.post('/owner/branches', formData);
      if (res.data.success) {
        const msg = res.data.message || 'Branch created successfully';
        addToast(msg, 'success');
        setActionNotice({ type: 'success', text: msg });
        setShowAddModal(false);
        await fetchData();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to add branch';
      addToast(msg, 'error');
      setActionNotice({ type: 'danger', text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEdit = (b) => {
    setEditingBranch({
      _id: b._id,
      shopId: b.shopId?._id || b.shopId || '',
      branchCode: b.branchCode || '',
      name: b.name || '',
      phone: b.phone || '',
      email: b.email || '',
      gstNumber: b.gstNumber || '',
      fullAddress: b.address?.fullAddress || '',
      street: b.address?.street || '',
      area: b.address?.area || '',
      city: b.address?.city || '',
      district: b.address?.district || '',
      state: b.address?.state || '',
      pincode: b.address?.pincode || '',
      country: b.address?.country || 'India',
      isMainBranch: Boolean(b.isMainBranch),
      isActive: b.isActive !== false
    });
  };

  const handleUpdateBranch = async (e) => {
    e.preventDefault();
    if (!editingBranch) return;
    setSubmitting(true);
    setActionNotice(null);
    try {
      const res = await api.put(`/owner/branches/${editingBranch._id}`, {
        shopId: editingBranch.shopId,
        branchCode: editingBranch.branchCode,
        name: editingBranch.name,
        phone: editingBranch.phone,
        email: editingBranch.email,
        gstNumber: editingBranch.gstNumber,
        fullAddress: editingBranch.fullAddress,
        street: editingBranch.street,
        area: editingBranch.area,
        city: editingBranch.city,
        district: editingBranch.district,
        state: editingBranch.state,
        pincode: editingBranch.pincode,
        country: editingBranch.country,
        isMainBranch: editingBranch.isMainBranch,
        isActive: editingBranch.isActive
      });
      if (res.data.success) {
        const msg = res.data.message || 'Branch updated successfully';
        addToast(msg, 'success');
        setActionNotice({ type: 'success', text: msg });
        setEditingBranch(null);
        await fetchData();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to update branch';
      addToast(msg, 'error');
      setActionNotice({ type: 'danger', text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (b) => {
    setActionNotice(null);
    const nextActive = b.isActive === false;
    try {
      const res = await api.put(`/owner/branches/${b._id}`, { isActive: nextActive });
      if (res.data.success) {
        const msg = res.data.message || `Branch ${nextActive ? 'activated' : 'deactivated'}`;
        addToast(msg, 'success');
        setActionNotice({ type: 'success', text: msg });
        await fetchData();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to change branch status';
      addToast(msg, 'error');
      setActionNotice({ type: 'danger', text: msg });
    }
  };

  const handleDeleteBranch = async (b) => {
    if (!isOwner) {
      addToast('Only the Owner account can delete branches.', 'error');
      return;
    }
    if (!window.confirm(`Permanently delete branch "${b.name}" (${b.branchCode})? This cannot be undone.`)) {
      return;
    }
    setDeletingBranchId(b._id);
    setActionNotice(null);
    try {
      const res = await api.delete(`/owner/branches/${b._id}`);
      if (res.data?.success) {
        const msg = res.data.message || `Branch "${b.name}" deleted permanently`;
        addToast(msg, 'success');
        setActionNotice({ type: 'success', text: msg });
        await fetchData();
      }
    } catch (err) {
      const data = err.response?.data;
      if (err.response?.status === 409 && data?.requiresUnlink) {
        const proceedUnlink = window.confirm(
          `${data.message}\n\nNote: Staff/Admin accounts, Categories, Products, and Orders will NOT be deleted — they will simply be unlinked from this branch so you can assign new branches later. Proceed?`
        );
        if (proceedUnlink) {
          try {
            const unlinkRes = await api.delete(`/owner/branches/${b._id}?unlink=true`);
            if (unlinkRes.data?.success) {
              const msg = unlinkRes.data.message || `Branch "${b.name}" deleted permanently`;
              addToast(msg, 'success');
              setActionNotice({ type: 'success', text: msg });
              await fetchData();
              return;
            }
          } catch (unlinkErr) {
            const uMsg = unlinkErr.response?.data?.message || 'Failed to delete branch';
            addToast(uMsg, 'error');
            setActionNotice({ type: 'danger', text: uMsg });
            return;
          }
        }
      }
      const msg = data?.message || 'Failed to delete branch';
      addToast(msg, 'error');
      setActionNotice({ type: 'danger', text: msg });
    } finally {
      setDeletingBranchId(null);
    }
  };

  return (
    <div className="fade-in">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
        <div>
          <h3 className="fw-bold brand-font mb-0">Store Branches &amp; Locations</h3>
          <small className="text-muted">Owner-only control to create, edit, activate, deactivate, and delete branches</small>
        </div>
        <button onClick={handleOpenAdd} disabled={!isOwner} className="btn btn-primary btn-sm rounded-pill px-3 fw-semibold">
          <i className="bi bi-plus-lg me-1"></i> Add Branch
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

      <div className="smp-card p-3 p-md-4 bg-white shadow-sm">
        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status"></div>
          </div>
        ) : branches.length === 0 ? (
          <div className="text-center py-5 text-muted">No branches registered yet.</div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle small mb-0">
              <thead className="table-light">
                <tr>
                  <th>Branch Code</th>
                  <th>Branch Name</th>
                  <th>Assigned Shop</th>
                  <th>Contact Info</th>
                  <th>Location</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {branches.map((b) => {
                  const isActive = b.isActive !== false;
                  const shopIdStr = String(b.shopId?._id || b.shopId || '');
                  const siblingsInShop = branches.filter((item) => String(item.shopId?._id || item.shopId || '') === shopIdStr).length;
                  const isSoleMainBranch = Boolean(b.isMainBranch) && siblingsInShop <= 1;
                  return (
                    <tr key={b._id}>
                      <td>
                        <span className="badge bg-primary-subtle text-primary fw-bold font-monospace">
                          {b.branchCode}
                        </span>
                      </td>
                      <td className="fw-bold text-dark">{b.name}</td>
                      <td>{b.shopId?.name || 'SMP Store'}</td>
                      <td>
                        <div>{b.phone}</div>
                        {b.email && <small className="text-muted">{b.email}</small>}
                      </td>
                      <td>{[b.address?.street, b.address?.city].filter(Boolean).join(', ') || 'N/A'}</td>
                      <td>
                        {b.isMainBranch ? (
                          <span className="badge bg-primary">Main Flagship</span>
                        ) : (
                          <span className="badge bg-secondary">Branch Store</span>
                        )}
                      </td>
                      <td>
                        {isActive ? (
                          <span className="badge bg-success">Active</span>
                        ) : (
                          <span className="badge bg-danger">Inactive</span>
                        )}
                      </td>
                      <td className="text-end">
                        <div className="btn-group btn-group-sm">
                          <button
                            type="button"
                            onClick={() => setViewingBranch(b)}
                            className="btn btn-outline-info"
                            title="View Branch Details"
                          >
                            <i className="bi bi-eye"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(b)}
                            className="btn btn-outline-secondary"
                            title="Edit Branch"
                          >
                            <i className="bi bi-pencil"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(b)}
                            className={`btn ${isActive ? 'btn-outline-warning' : 'btn-outline-success'}`}
                            title={isActive ? 'Deactivate Branch' : 'Activate Branch'}
                          >
                            <i className={`bi ${isActive ? 'bi-pause-circle' : 'bi-check-circle'}`}></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBranch(b)}
                            disabled={deletingBranchId === b._id}
                            className="btn btn-outline-danger"
                            title="Delete Branch"
                          >
                            {deletingBranchId === b._id ? (
                              <span className="spinner-border spinner-border-sm" role="status"></span>
                            ) : (
                              <i className="bi bi-trash3"></i>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* View Branch Modal */}
      {viewingBranch && (
        <div className="modal show d-block bg-dark bg-opacity-75 fade-in" tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold">
                  Branch Details ({viewingBranch.branchCode})
                </h5>
                <button type="button" className="btn-close" onClick={() => setViewingBranch(null)}></button>
              </div>
              <div className="modal-body small">
                <div className="mb-2"><strong>Name:</strong> {viewingBranch.name}</div>
                <div className="mb-2"><strong>Shop:</strong> {viewingBranch.shopId?.name || 'SMP Store'}</div>
                <div className="mb-2"><strong>Status:</strong> {viewingBranch.isActive !== false ? 'Active' : 'Inactive'}</div>
                <div className="mb-2"><strong>Type:</strong> {viewingBranch.isMainBranch ? 'Main Flagship Branch' : 'Branch Store'}</div>
                <div className="mb-2"><strong>Phone:</strong> {viewingBranch.phone}</div>
                <div className="mb-2"><strong>Email:</strong> {viewingBranch.email || 'N/A'}</div>
                <div className="mb-2"><strong>GSTIN:</strong> {viewingBranch.gstNumber || 'N/A'}</div>
                <div className="mb-0">
                  <strong>Complete Address:</strong>{' '}
                  {formatBranchAddress(viewingBranch.address) || 'N/A'}
                </div>
              </div>
              <div className="modal-footer border-top">
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setViewingBranch(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Branch Modal */}
      {showAddModal && (
        <div className="modal show d-block bg-dark bg-opacity-75 fade-in" tabIndex="-1">
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-0 pb-0">
                <h5 className="modal-title fw-bold">Add Store Branch</h5>
                <button type="button" className="btn-close" onClick={() => setShowAddModal(false)}></button>
              </div>
              <form onSubmit={handleCreateBranch}>
                <div className="modal-body">
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Parent Shop *</label>
                      <select
                        className="form-select"
                        required
                        value={formData.shopId}
                        onChange={(e) => setFormData({ ...formData, shopId: e.target.value })}
                      >
                        <option value="">-- Select Shop --</option>
                        {shops.map((s) => (
                          <option key={s._id} value={s._id}>{s.name} ({s.shopCode})</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">GST Number (GSTIN)</label>
                      <input
                        type="text"
                        placeholder="e.g. 33AAAAA0000A1Z5"
                        className="form-control font-monospace text-uppercase"
                        value={formData.gstNumber}
                        onChange={(e) => setFormData({ ...formData, gstNumber: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Branch Code *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. BR-01"
                        className="form-control text-uppercase"
                        value={formData.branchCode}
                        onChange={(e) => setFormData({ ...formData, branchCode: e.target.value })}
                      />
                    </div>
                    <div className="col-md-8">
                      <label className="form-label small fw-semibold">Branch Name *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. SMP Elite Fashions - Main Branch"
                        className="form-control"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Branch Mobile Number *</label>
                      <input
                        type="tel"
                        required
                        className="form-control"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Branch Email</label>
                      <input
                        type="email"
                        className="form-control"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      />
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Complete Branch Address</label>
                      <textarea
                        rows="2"
                        className="form-control"
                        placeholder="Complete formatted branch address"
                        value={formData.fullAddress}
                        onChange={(e) => setFormData({ ...formData, fullAddress: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Street Address</label>
                      <input
                        type="text"
                        className="form-control"
                        value={formData.street}
                        onChange={(e) => setFormData({ ...formData, street: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Area / Locality</label>
                      <input
                        type="text"
                        className="form-control"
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
                      <div className="form-check">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          id="addBranchMainCheck"
                          checked={formData.isMainBranch}
                          onChange={(e) => setFormData({ ...formData, isMainBranch: e.target.checked })}
                        />
                        <label className="form-check-label small fw-semibold" htmlFor="addBranchMainCheck">
                          Main Flagship Branch
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-0 pt-0">
                  <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowAddModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="btn btn-primary btn-sm px-4 fw-semibold">
                    {submitting ? 'Creating...' : 'Create Branch'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Complete Edit Branch Modal */}
      {editingBranch && (
        <div className="modal show d-block bg-dark bg-opacity-75 fade-in" tabIndex="-1">
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-0 pb-0">
                <h5 className="modal-title fw-bold">Edit Complete Branch Details ({editingBranch.branchCode})</h5>
                <button type="button" className="btn-close" onClick={() => setEditingBranch(null)}></button>
              </div>
              <form onSubmit={handleUpdateBranch}>
                <div className="modal-body">
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Parent Shop *</label>
                      <select
                        className="form-select"
                        required
                        value={editingBranch.shopId}
                        onChange={(e) => setEditingBranch({ ...editingBranch, shopId: e.target.value })}
                      >
                        {shops.map((s) => (
                          <option key={s._id} value={s._id}>{s.name} ({s.shopCode})</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">GST Number (GSTIN)</label>
                      <input
                        type="text"
                        className="form-control font-monospace text-uppercase"
                        value={editingBranch.gstNumber || ''}
                        onChange={(e) => setEditingBranch({ ...editingBranch, gstNumber: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Branch Code *</label>
                      <input
                        type="text"
                        required
                        className="form-control text-uppercase"
                        value={editingBranch.branchCode}
                        onChange={(e) => setEditingBranch({ ...editingBranch, branchCode: e.target.value })}
                      />
                    </div>
                    <div className="col-md-8">
                      <label className="form-label small fw-semibold">Branch Name *</label>
                      <input
                        type="text"
                        required
                        className="form-control"
                        value={editingBranch.name}
                        onChange={(e) => setEditingBranch({ ...editingBranch, name: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Branch Mobile Number *</label>
                      <input
                        type="tel"
                        required
                        className="form-control"
                        value={editingBranch.phone}
                        onChange={(e) => setEditingBranch({ ...editingBranch, phone: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Branch Email</label>
                      <input
                        type="email"
                        className="form-control"
                        value={editingBranch.email}
                        onChange={(e) => setEditingBranch({ ...editingBranch, email: e.target.value })}
                      />
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Complete Branch Address</label>
                      <textarea
                        rows="2"
                        className="form-control"
                        value={editingBranch.fullAddress || ''}
                        onChange={(e) => setEditingBranch({ ...editingBranch, fullAddress: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Street Address</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingBranch.street}
                        onChange={(e) => setEditingBranch({ ...editingBranch, street: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Area / Locality</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingBranch.area || ''}
                        onChange={(e) => setEditingBranch({ ...editingBranch, area: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4 col-6">
                      <label className="form-label small fw-semibold">City</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingBranch.city}
                        onChange={(e) => setEditingBranch({ ...editingBranch, city: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4 col-6">
                      <label className="form-label small fw-semibold">District</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingBranch.district || ''}
                        onChange={(e) => setEditingBranch({ ...editingBranch, district: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4 col-6">
                      <label className="form-label small fw-semibold">State</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingBranch.state}
                        onChange={(e) => setEditingBranch({ ...editingBranch, state: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6 col-6">
                      <label className="form-label small fw-semibold">PIN Code</label>
                      <input
                        type="text"
                        maxLength="6"
                        className="form-control"
                        value={editingBranch.pincode}
                        onChange={(e) => setEditingBranch({ ...editingBranch, pincode: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Country</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingBranch.country || 'India'}
                        onChange={(e) => setEditingBranch({ ...editingBranch, country: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="d-flex flex-wrap gap-4 mt-3">
                    <div className="form-check">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        id="branchActiveCheck"
                        checked={editingBranch.isActive}
                        onChange={(e) => setEditingBranch({ ...editingBranch, isActive: e.target.checked })}
                      />
                      <label className="form-check-label small fw-semibold" htmlFor="branchActiveCheck">
                        Branch Active
                      </label>
                    </div>
                    <div className="form-check">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        id="branchMainCheck"
                        checked={editingBranch.isMainBranch}
                        onChange={(e) => setEditingBranch({ ...editingBranch, isMainBranch: e.target.checked })}
                      />
                      <label className="form-check-label small fw-semibold" htmlFor="branchMainCheck">
                        Main Flagship Branch
                      </label>
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-0 pt-0">
                  <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setEditingBranch(null)}>
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="btn btn-primary btn-sm px-4 fw-semibold">
                    {submitting ? 'Saving...' : 'Update Branch'}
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

export default OwnerBranches;

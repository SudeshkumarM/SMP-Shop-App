import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

const OwnerAdmins = () => {
  const { user } = useAuth();
  const [admins, setAdmins] = useState([]);
  const [shops, setShops] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState(null);
  const [viewingAdmin, setViewingAdmin] = useState(null);
  const { addToast } = useToast();

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    shopId: '',
    branchId: '',
    password: 'AdminPassword123'
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [aRes, sRes, bRes] = await Promise.all([
        api.get('/owner/admins'),
        api.get('/owner/shops'),
        api.get('/owner/branches')
      ]);
      if (aRes.data.success) setAdmins(aRes.data.admins || []);
      if (sRes.data.success) {
        const shopList = sRes.data.shops || [];
        setShops(shopList);
        if (shopList.length > 0) {
          setFormData((prev) => ({ ...prev, shopId: prev.shopId || shopList[0]._id }));
        }
      }
      if (bRes.data.success) setBranches(bRes.data.branches || []);
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to load admin accounts', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'owner') {
      fetchData();
    } else {
      setLoading(false);
    }
  }, [user?.role]);

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/owner/admins', {
        ...formData,
        branchId: formData.branchId || null
      });
      if (res.data.success) {
        addToast('Admin created and assigned successfully', 'success');
        setShowAddModal(false);
        setFormData({
          fullName: '',
          email: '',
          phone: '',
          shopId: shops[0]?._id || '',
          branchId: '',
          password: 'AdminPassword123'
        });
        await fetchData();
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to create admin', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEdit = (a) => {
    setEditingAdmin({
      _id: a._id,
      adminId: a.adminId,
      fullName: a.fullName || '',
      email: a.email || '',
      phone: a.phone || '',
      shopId: a.shopId?._id || a.shopId || '',
      branchId: a.branchId?._id || a.branchId || '',
      isActive: a.isActive !== false
    });
  };

  const handleUpdateAdmin = async (e) => {
    e.preventDefault();
    if (!editingAdmin) return;
    setSubmitting(true);
    try {
      const res = await api.put(`/owner/admins/${editingAdmin._id}`, {
        fullName: editingAdmin.fullName,
        email: editingAdmin.email,
        phone: editingAdmin.phone,
        shopId: editingAdmin.shopId,
        branchId: editingAdmin.branchId || null,
        isActive: editingAdmin.isActive
      });
      if (res.data.success) {
        addToast(res.data.message || 'Admin account updated', 'success');
        setEditingAdmin(null);
        await fetchData();
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to update admin account', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (a) => {
    const nextActive = a.isActive === false;
    try {
      const res = await api.put(`/owner/admins/${a._id}`, { isActive: nextActive });
      if (res.data.success) {
        addToast(res.data.message || `Admin ${nextActive ? 'activated' : 'deactivated'}`, 'success');
        await fetchData();
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to update status', 'error');
    }
  };

  const handleDeleteAdmin = async (a) => {
    if (!window.confirm(`Permanently delete admin account "${a.fullName}" (${a.adminId})?`)) return;
    try {
      const res = await api.delete(`/owner/admins/${a._id}`);
      if (res.data.success) {
        addToast(res.data.message || 'Admin account deleted permanently', 'info');
        await fetchData();
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Delete failed', 'error');
    }
  };

  return (
    <div className="fade-in">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
        <div>
          <h3 className="fw-bold brand-font mb-0">Shop Administrators Governance</h3>
          <small className="text-muted">View, edit, activate/deactivate, and manage shop administrators</small>
        </div>
        <button onClick={() => setShowAddModal(true)} className="btn btn-primary btn-sm rounded-pill px-3 fw-semibold">
          <i className="bi bi-person-plus-fill me-1"></i> Provision Shop Admin
        </button>
      </div>

      <div className="smp-card p-3 p-md-4 bg-white shadow-sm">
        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status"></div>
          </div>
        ) : admins.length === 0 ? (
          <div className="text-center py-5 text-muted">No administrator accounts found.</div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle small mb-0">
              <thead className="table-light">
                <tr>
                  <th>Admin ID</th>
                  <th>Full Name</th>
                  <th>Assigned Retail Shop</th>
                  <th>Branch Scope</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {admins.map((a) => {
                  const isProtectedPrimary = a.adminId === 'ADM-101';
                  return (
                    <tr key={a._id}>
                      <td>
                        <span className="badge bg-warning text-dark font-monospace fw-bold">
                          {a.adminId}
                        </span>
                      </td>
                      <td className="fw-bold text-dark">
                        {a.fullName}
                        {isProtectedPrimary && (
                          <span className="badge bg-info bg-opacity-25 text-info border border-info ms-2" style={{ fontSize: '0.68rem' }}>
                            Primary
                          </span>
                        )}
                      </td>
                      <td>
                        <span className="badge bg-primary">{a.shopId?.name || 'SMP Store'}</span>
                      </td>
                      <td>
                        <span className="badge bg-secondary">
                          {a.branchId?.name || 'All Branches'}
                        </span>
                      </td>
                      <td>{a.email}</td>
                      <td>{a.phone}</td>
                      <td>
                        {a.isActive ? <span className="badge bg-success">Active</span> : <span className="badge bg-danger">Deactivated</span>}
                      </td>
                      <td className="text-end">
                        <div className="btn-group btn-group-sm">
                          <button
                            type="button"
                            onClick={() => setViewingAdmin(a)}
                            className="btn btn-outline-info"
                            title="View Details"
                          >
                            <i className="bi bi-eye"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(a)}
                            className="btn btn-outline-secondary"
                            title="Edit Admin"
                          >
                            <i className="bi bi-pencil"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(a)}
                            className={`btn ${a.isActive ? 'btn-outline-warning' : 'btn-outline-success'}`}
                            title={a.isActive ? 'Deactivate Account' : 'Activate Account'}
                          >
                            <i className={`bi ${a.isActive ? 'bi-person-dash' : 'bi-person-check'}`}></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAdmin(a)}
                            className="btn btn-outline-danger"
                            title={isProtectedPrimary ? 'Primary administrator is protected' : 'Delete Admin'}
                          >
                            <i className="bi bi-trash3"></i>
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

      {/* View Admin Modal */}
      {viewingAdmin && (
        <div className="modal show d-block bg-dark bg-opacity-75 fade-in" tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold">Admin Account ({viewingAdmin.adminId})</h5>
                <button type="button" className="btn-close" onClick={() => setViewingAdmin(null)}></button>
              </div>
              <div className="modal-body small">
                <div className="mb-2"><strong>Full Name:</strong> {viewingAdmin.fullName}</div>
                <div className="mb-2"><strong>Email:</strong> {viewingAdmin.email}</div>
                <div className="mb-2"><strong>Phone:</strong> {viewingAdmin.phone}</div>
                <div className="mb-2"><strong>Assigned Shop:</strong> {viewingAdmin.shopId?.name || 'SMP Store'}</div>
                <div className="mb-2"><strong>Branch Scope:</strong> {viewingAdmin.branchId?.name || 'All Branches'}</div>
                <div className="mb-0"><strong>Status:</strong> {viewingAdmin.isActive ? 'Active' : 'Deactivated'}</div>
              </div>
              <div className="modal-footer border-top">
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setViewingAdmin(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Admin Modal */}
      {showAddModal && (
        <div className="modal show d-block bg-dark bg-opacity-75 fade-in" tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-0 pb-0">
                <h5 className="modal-title fw-bold">Provision Shop Administrator</h5>
                <button type="button" className="btn-close" onClick={() => setShowAddModal(false)}></button>
              </div>
              <form onSubmit={handleCreateAdmin}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Admin Full Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Priya Sharma"
                      className="form-control"
                      value={formData.fullName}
                      onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    />
                  </div>
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Assigned Retail Shop *</label>
                      <select
                        className="form-select"
                        required
                        value={formData.shopId}
                        onChange={(e) => setFormData({ ...formData, shopId: e.target.value, branchId: '' })}
                      >
                        {shops.map((s) => (
                          <option key={s._id} value={s._id}>{s.name} ({s.shopCode})</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Branch Scope</label>
                      <select
                        className="form-select"
                        value={formData.branchId}
                        onChange={(e) => setFormData({ ...formData, branchId: e.target.value })}
                      >
                        <option value="">All Branches</option>
                        {branches
                          .filter((b) => String(b.shopId?._id || b.shopId) === String(formData.shopId))
                          .map((b) => (
                            <option key={b._id} value={b._id}>{b.name}</option>
                          ))}
                      </select>
                    </div>
                  </div>
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Admin Email *</label>
                      <input
                        type="email"
                        required
                        placeholder="admin@smp.com"
                        className="form-control"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Contact Phone *</label>
                      <input
                        type="tel"
                        required
                        placeholder="10-digit phone"
                        className="form-control"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Temporary Password *</label>
                    <input
                      type="text"
                      required
                      className="form-control font-monospace"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    />
                  </div>
                </div>
                <div className="modal-footer border-0 pt-0">
                  <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowAddModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="btn btn-primary btn-sm px-4 fw-semibold">
                    {submitting ? 'Creating...' : 'Create & Assign Admin'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Edit Admin Modal */}
      {editingAdmin && (
        <div className="modal show d-block bg-dark bg-opacity-75 fade-in" tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-0 pb-0">
                <h5 className="modal-title fw-bold">Edit Administrator ({editingAdmin.adminId})</h5>
                <button type="button" className="btn-close" onClick={() => setEditingAdmin(null)}></button>
              </div>
              <form onSubmit={handleUpdateAdmin}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Full Name *</label>
                    <input
                      type="text"
                      required
                      className="form-control"
                      value={editingAdmin.fullName}
                      onChange={(e) => setEditingAdmin({ ...editingAdmin, fullName: e.target.value })}
                    />
                  </div>
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Assigned Shop *</label>
                      <select
                        className="form-select"
                        required
                        value={editingAdmin.shopId}
                        onChange={(e) => setEditingAdmin({ ...editingAdmin, shopId: e.target.value, branchId: '' })}
                      >
                        {shops.map((s) => (
                          <option key={s._id} value={s._id}>{s.name} ({s.shopCode})</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Branch Scope</label>
                      <select
                        className="form-select"
                        value={editingAdmin.branchId}
                        onChange={(e) => setEditingAdmin({ ...editingAdmin, branchId: e.target.value })}
                      >
                        <option value="">All Branches</option>
                        {branches
                          .filter((b) => String(b.shopId?._id || b.shopId) === String(editingAdmin.shopId))
                          .map((b) => (
                            <option key={b._id} value={b._id}>{b.name}</option>
                          ))}
                      </select>
                    </div>
                  </div>
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Email *</label>
                      <input
                        type="email"
                        required
                        className="form-control"
                        value={editingAdmin.email}
                        onChange={(e) => setEditingAdmin({ ...editingAdmin, email: e.target.value })}
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Phone *</label>
                      <input
                        type="tel"
                        required
                        className="form-control"
                        value={editingAdmin.phone}
                        onChange={(e) => setEditingAdmin({ ...editingAdmin, phone: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="form-check">
                    <input
                      type="checkbox"
                      className="form-check-input"
                      id="adminActiveCheck"
                      checked={editingAdmin.isActive}
                      onChange={(e) => setEditingAdmin({ ...editingAdmin, isActive: e.target.checked })}
                    />
                    <label className="form-check-label small fw-semibold" htmlFor="adminActiveCheck">
                      Administrator Account is Active
                    </label>
                  </div>
                </div>
                <div className="modal-footer border-0 pt-0">
                  <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setEditingAdmin(null)}>
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="btn btn-primary btn-sm px-4 fw-semibold">
                    {submitting ? 'Saving...' : 'Update Admin'}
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

export default OwnerAdmins;

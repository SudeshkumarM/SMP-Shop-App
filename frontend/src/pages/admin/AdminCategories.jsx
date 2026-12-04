import React, { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import socket from '../../services/socket';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import CategoryImagePicker from '../../components/common/CategoryImagePicker';
import { downloadExcelReport, downloadPdfReport } from '../../utils/exportReports';

const DEFAULT_CATEGORY_IMAGE = '/images/category-default.svg';

const AdminCategories = () => {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const [branches, setBranches] = useState([]);
  const [shops, setShops] = useState([]);
  const [branchesLoading, setBranchesLoading] = useState(true);
  const [selectedBranchId, setSelectedBranchId] = useState(user?.branchId ? String(user.branchId) : 'all');
  const [selectedShopId, setSelectedShopId] = useState(user?.shopId ? String(user.shopId) : '');
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editCategory, setEditCategory] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    categoryId: '',
    branchId: '',
    shopId: '',
    name: '',
    description: '',
    image: DEFAULT_CATEGORY_IMAGE,
    status: 'ACTIVE'
  });

  const { addToast } = useToast();

  const isAuthorizedManager = user?.role === 'admin' || user?.role === 'owner';

  const loadBranches = useCallback(async () => {
    if (!isAuthorizedManager) {
      setBranchesLoading(false);
      return;
    }
    setBranchesLoading(true);
    try {
      const [brRes, shRes] = await Promise.all([
        api.get('/products/branches/list'),
        isOwner ? api.get('/owner/shops') : Promise.resolve({ data: { success: true, shops: [] } })
      ]);
      if (brRes.data?.success) {
        const list = brRes.data.branches || [];
        setBranches(list);
        if (user?.branchId) {
          setSelectedBranchId(String(user.branchId));
          const matched = list.find((b) => String(b._id) === String(user.branchId));
          if (matched?.shopId?._id || matched?.shopId) {
            setSelectedShopId(String(matched.shopId?._id || matched.shopId));
          }
        }
      }
      if (shRes.data?.success && Array.isArray(shRes.data.shops)) {
        setShops(shRes.data.shops);
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Error loading branches and shops', 'error');
    } finally {
      setBranchesLoading(false);
    }
  }, [isAuthorizedManager, isOwner, user?.branchId, addToast]);

  const fetchCategories = useCallback(async () => {
    if (!isAuthorizedManager || !selectedBranchId) {
      setCategories([]);
      return;
    }
    try {
      setLoading(true);
      const params = { search, status: statusFilter, branchId: selectedBranchId };
      if (selectedShopId) params.shopId = selectedShopId;
      const res = await api.get('/products/categories/list', { params });
      if (res.data?.success) {
        setCategories(res.data.categories || []);
      }
    } catch (err) {
      console.error('Failed to fetch categories:', err);
      addToast(err.response?.data?.message || 'Error loading categories', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAuthorizedManager, selectedBranchId, selectedShopId, search, statusFilter, addToast]);

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  // Real-time updates via Socket.IO
  useEffect(() => {
    const handleCategoryEvent = () => {
      fetchCategories();
    };
    const handleBranchEvent = () => {
      loadBranches();
      fetchCategories();
    };

    socket.on('category:created', handleCategoryEvent);
    socket.on('category:updated', handleCategoryEvent);
    socket.on('category:deleted', handleCategoryEvent);
    socket.on('branch:updated', handleBranchEvent);

    return () => {
      socket.off('category:created', handleCategoryEvent);
      socket.off('category:updated', handleCategoryEvent);
      socket.off('category:deleted', handleCategoryEvent);
      socket.off('branch:updated', handleBranchEvent);
    };
  }, [fetchCategories, loadBranches]);

  const selectedBranchObj = branches.find((b) => String(b._id) === String(selectedBranchId));
  const selectedBranchShopId = selectedBranchObj?.shopId?._id || selectedBranchObj?.shopId || '';
  const availableFilterShops = selectedBranchObj
    ? shops.filter((s) => String(s._id) === String(selectedBranchShopId))
    : shops;

  const handleBranchFilterChange = (nextBranchId) => {
    setSelectedBranchId(nextBranchId);
    if (nextBranchId && nextBranchId !== 'all' && nextBranchId !== 'unassigned') {
      const branch = branches.find((b) => String(b._id) === String(nextBranchId));
      setSelectedShopId(branch ? String(branch.shopId?._id || branch.shopId || '') : '');
    } else {
      setSelectedShopId('');
    }
  };

  const selectedBranchLabel = selectedBranchId === 'all'
    ? 'All Branches & Unassigned'
    : selectedBranchId === 'unassigned'
      ? 'Unassigned (Legacy Categories)'
      : selectedBranchObj
        ? `${selectedBranchObj.name}${selectedBranchObj.branchCode ? ` (${selectedBranchObj.branchCode})` : ''}`
        : '';

  const handleOpenAdd = () => {
    if (!isOwner) {
      addToast('Only the Owner account can add or assign categories to branches and shops.', 'error');
      return;
    }
    const defaultBranch =
      (selectedBranchId && selectedBranchId !== 'all' && selectedBranchId !== 'unassigned')
        ? selectedBranchId
        : (branches.length === 1 ? String(branches[0]._id) : '');
    const defaultBranchObj = branches.find((b) => String(b._id) === String(defaultBranch));
    const defaultShop = defaultBranchObj ? String(defaultBranchObj.shopId?._id || defaultBranchObj.shopId || '') : '';

    setFormData({
      categoryId: `CAT-${Math.floor(1000 + Math.random() * 9000)}`,
      branchId: defaultBranch,
      shopId: defaultShop,
      name: '',
      description: '',
      image: DEFAULT_CATEGORY_IMAGE,
      status: 'ACTIVE'
    });
    setShowAddModal(true);
  };

  const handleOpenEdit = (cat) => {
    if (!isOwner) {
      addToast('Only the Owner account can assign or edit branch categories.', 'error');
      return;
    }
    const initialBranchId = cat.branchId?._id || cat.branchId || (selectedBranchId !== 'unassigned' && selectedBranchId !== 'all' ? selectedBranchId : '');
    const initialBranchObj = branches.find((b) => String(b._id) === String(initialBranchId));
    const initialShopId = cat.shopId?._id || cat.shopId || initialBranchObj?.shopId?._id || initialBranchObj?.shopId || '';
    setEditCategory(cat);
    setFormData({
      categoryId: cat.categoryId || '',
      branchId: initialBranchId,
      shopId: initialShopId ? String(initialShopId) : '',
      name: cat.name || '',
      description: cat.description || '',
      image: cat.image || DEFAULT_CATEGORY_IMAGE,
      status: cat.status || (cat.isActive ? 'ACTIVE' : 'INACTIVE')
    });
  };

  const handleModalBranchChange = (nextBranchId) => {
    const branch = branches.find((b) => String(b._id) === String(nextBranchId));
    const correspondingShopId = branch ? String(branch.shopId?._id || branch.shopId || '') : '';
    setFormData((prev) => ({
      ...prev,
      branchId: nextBranchId,
      shopId: correspondingShopId
    }));
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!isOwner) {
      addToast('Only the Owner account can create or update categories.', 'error');
      return;
    }
    if (!formData.branchId) {
      addToast('Please select a Branch first.', 'warning');
      return;
    }
    if (!formData.shopId) {
      addToast('Please select the corresponding Shop for the branch.', 'warning');
      return;
    }
    if (!formData.name.trim()) {
      addToast('Category name is required', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      if (editCategory) {
        const res = await api.put(`/products/categories/${editCategory._id}`, formData);
        if (res.data?.success) {
          addToast('Category updated successfully!', 'success');
          setEditCategory(null);
          fetchCategories();
        }
      } else {
        const res = await api.post('/products/categories', formData);
        if (res.data?.success) {
          addToast('New category created successfully!', 'success');
          setShowAddModal(false);
          fetchCategories();
        }
      }
    } catch (err) {
      console.error('Save category error:', err);
      addToast(err.response?.data?.message || 'Failed to save category', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCategory = async () => {
    if (!deleteConfirm) return;
    setSubmitting(true);
    try {
      const res = await api.delete(`/products/categories/${deleteConfirm._id}`);
      if (res.data?.success) {
        addToast('Category deleted successfully', 'success');
        setDeleteConfirm(null);
        fetchCategories();
      }
    } catch (err) {
      console.error('Delete category error:', err);
      addToast(err.response?.data?.message || 'Cannot delete category with linked products', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStatus = async (cat) => {
    const newStatus = (cat.status === 'ACTIVE' || cat.isActive) ? 'INACTIVE' : 'ACTIVE';
    try {
      const res = await api.put(`/products/categories/${cat._id}`, {
        name: cat.name,
        categoryId: cat.categoryId,
        description: cat.description,
        image: cat.image,
        status: newStatus
      });
      if (res.data?.success) {
        addToast(`Category ${cat.name} marked ${newStatus}`, 'success');
        fetchCategories();
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to update category status', 'error');
    }
  };

  const handleExportExcel = () => {
    downloadExcelReport({
      filename: `smp-categories-${selectedBranchObj?.branchCode || 'branch'}`,
      sheetName: 'Categories',
      columns: [
        { header: 'Category ID', accessor: (c) => c.categoryId || c._id },
        { header: 'Category Name', accessor: (c) => c.name },
        { header: 'Branch', accessor: (c) => c.branchId?.name || 'Unassigned (Legacy)' },
        { header: 'Description', accessor: (c) => c.description || '' },
        { header: 'Linked Products', accessor: (c) => c.productCount || 0 },
        { header: 'Status', accessor: (c) => (c.status === 'ACTIVE' || c.isActive) ? 'Active' : 'Inactive' },
        { header: 'Created Date', accessor: (c) => c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN') : 'N/A' },
      ],
      rows: categories,
    });
  };

  const handleExportPdf = () => {
    downloadPdfReport({
      filename: `smp-categories-${selectedBranchObj?.branchCode || 'branch'}`,
      title: 'Branch Category Report',
      subtitle: `Branch: ${selectedBranchLabel || 'All'} | Filter: ${statusFilter}`,
      summaryItems: [
        { label: 'Total Categories', value: categories.length },
        { label: 'Active', value: categories.filter((c) => c.status === 'ACTIVE' || c.isActive).length },
        { label: 'Linked Products', value: categories.reduce((acc, c) => acc + (c.productCount || 0), 0) },
      ],
      columns: [
        { header: 'Category ID', accessor: (c) => c.categoryId || c._id.slice(-6).toUpperCase() },
        { header: 'Name', accessor: (c) => c.name },
        { header: 'Branch', accessor: (c) => c.branchId?.name || 'Unassigned' },
        { header: 'Products', accessor: (c) => c.productCount || 0 },
        { header: 'Status', accessor: (c) => (c.status === 'ACTIVE' || c.isActive) ? 'Active' : 'Inactive' },
        { header: 'Created', accessor: (c) => c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN') : 'N/A' },
      ],
      rows: categories,
    });
  };

  return (
    <div className="fade-in pb-5">
      {/* Header */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h2 className="fw-bold brand-font text-dark mb-1">
            <i className="bi bi-tags-fill text-primary me-2"></i>Category Management
          </h2>
          <p className="text-muted mb-0">
            Select a branch first to view, create, edit, and export branch-wise categories.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          {selectedBranchId && categories.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportExcel}
                className="btn btn-outline-success btn-sm rounded-pill px-3 fw-semibold"
              >
                <i className="bi bi-file-earmark-excel me-1"></i> Export Excel
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="btn btn-outline-danger btn-sm rounded-pill px-3 fw-semibold"
              >
                <i className="bi bi-file-earmark-pdf me-1"></i> Export PDF
              </button>
            </>
          )}
          <button
            onClick={fetchCategories}
            disabled={!selectedBranchId}
            className="btn btn-outline-primary btn-sm rounded-pill px-3"
            title="Refresh list"
          >
            <i className="bi bi-arrow-clockwise me-1"></i> Refresh
          </button>
          {isOwner && (
            <button
              onClick={handleOpenAdd}
              className="btn btn-primary btn-sm px-3 fw-bold rounded-pill"
            >
              <i className="bi bi-plus-circle me-1"></i> Add Category
            </button>
          )}
        </div>
      </div>

      {/* Step 1: Select Branch -> Step 2: Corresponding Shop */}
      <div className="smp-card p-3 p-md-4 mb-4 border border-primary border-opacity-50">
        <div className="row g-3 align-items-end">
          <div className="col-lg-4">
            <h6 className="fw-bold text-white mb-1">
              <i className="bi bi-diagram-3-fill text-info me-2"></i>
              Filter by Branch &amp; Shop
            </h6>
            <small className="text-muted">
              Select a Branch first, then confirm its corresponding Shop.
            </small>
          </div>
          <div className="col-lg-4 col-md-6">
            <label className="form-label small fw-semibold text-info mb-1">1. Branch</label>
            <select
              className="form-select fw-semibold"
              value={selectedBranchId}
              disabled={branchesLoading || Boolean(user?.branchId)}
              onChange={(e) => handleBranchFilterChange(e.target.value)}
            >
              {!user?.branchId && (
                <option value="all">All Branches &amp; Unassigned Categories</option>
              )}
              {branches.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name} {b.branchCode ? `(${b.branchCode})` : ''} {b.isMainBranch ? '· Main' : ''}
                </option>
              ))}
              {!user?.branchId && (
                <option value="unassigned">Legacy Unassigned Categories Only</option>
              )}
            </select>
          </div>
          <div className="col-lg-4 col-md-6">
            <label className="form-label small fw-semibold text-info mb-1">2. Corresponding Shop</label>
            <select
              className="form-select fw-semibold"
              value={selectedShopId}
              disabled={branchesLoading || !isOwner || Boolean(selectedBranchObj)}
              onChange={(e) => setSelectedShopId(e.target.value)}
            >
              <option value="">{selectedBranchObj ? 'Matching Shop Auto-Selected' : 'All Shops'}</option>
              {availableFilterShops.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name} ({s.shopCode}){s.isActive ? '' : ' [Deactivated]'}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!selectedBranchId && !branchesLoading && branches.length > 0 && (
          <div className="mt-3 pt-3 border-top border-secondary border-opacity-50">
            <div className="small text-info fw-semibold mb-2">Choose a branch below:</div>
            <div className="d-flex flex-wrap gap-2">
              {branches.map((b) => (
                <button
                  key={b._id}
                  type="button"
                  onClick={() => setSelectedBranchId(String(b._id))}
                  className="btn btn-outline-info btn-sm rounded-pill px-3 fw-semibold"
                >
                  <i className="bi bi-building me-1"></i>
                  {b.name} {b.branchCode ? `(${b.branchCode})` : ''}
                </button>
              ))}
              {!user?.branchId && (
                <button
                  type="button"
                  onClick={() => setSelectedBranchId('unassigned')}
                  className="btn btn-outline-secondary btn-sm rounded-pill px-3"
                >
                  <i className="bi bi-archive me-1"></i> Legacy Unassigned
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {!selectedBranchId ? (
        <div className="smp-card p-5 text-center text-muted">
          <i className="bi bi-building-check display-4 text-info d-block mb-3"></i>
          <h5 className="text-white fw-bold">Select a Branch First</h5>
          <p className="mb-0">
            Please select a Branch above to view existing categories or create a new branch-specific category.
          </p>
        </div>
      ) : (
        <>
          {/* Filter Toolbar */}
          <div className="smp-card p-3 mb-4">
            <div className="row g-3 align-items-center">
              <div className="col-md-7 col-lg-8">
                <div className="input-group">
                  <span className="input-group-text bg-transparent border-end-0 text-muted">
                    <i className="bi bi-search"></i>
                  </span>
                  <input
                    type="text"
                    className="form-control border-start-0"
                    placeholder="Search by category name, ID or description..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  {search && (
                    <button
                      className="btn btn-outline-secondary"
                      onClick={() => setSearch('')}
                    >
                      <i className="bi bi-x-lg"></i>
                    </button>
                  )}
                </div>
              </div>
              <div className="col-md-5 col-lg-4 d-flex align-items-center gap-2">
                <label className="text-muted small fw-semibold text-nowrap">Status:</label>
                <select
                  className="form-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="ALL">All Categories</option>
                  <option value="ACTIVE">Active Only</option>
                  <option value="INACTIVE">Inactive Only</option>
                </select>
              </div>
            </div>
          </div>

          {/* Categories Table View */}
          <div className="smp-card overflow-hidden mb-4">
            <div className="table-responsive">
              <table className="table align-middle mb-0">
                <thead>
                  <tr>
                    <th style={{ width: '60px' }}>#</th>
                    <th>Category ID</th>
                    <th>Category Name</th>
                    <th>Branch</th>
                    <th>Shop</th>
                    <th>Description</th>
                    <th className="text-center">Linked Products</th>
                    <th className="text-center">Status</th>
                    <th>Created Date</th>
                    {isOwner && <th className="text-end">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={isOwner ? '10' : '9'} className="text-center py-5">
                        <div className="spinner-border text-primary" role="status">
                          <span className="visually-hidden">Loading...</span>
                        </div>
                      </td>
                    </tr>
                  ) : categories.length === 0 ? (
                    <tr>
                      <td colSpan={isOwner ? '10' : '9'} className="text-center py-5 text-muted">
                        <i className="bi bi-inbox fs-1 d-block mb-2 text-secondary"></i>
                        No categories found for <strong>{selectedBranchLabel}</strong>.
                      </td>
                    </tr>
                  ) : (
                    categories.map((cat, idx) => {
                      const isActive = cat.status === 'ACTIVE' || cat.isActive;
                      return (
                        <tr key={cat._id}>
                          <td className="text-muted small">{idx + 1}</td>
                          <td>
                            <span className="badge bg-secondary font-monospace text-info border border-secondary">
                              {cat.categoryId || `CAT-${cat._id.slice(-4).toUpperCase()}`}
                            </span>
                          </td>
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              <div
                                className="rounded-3 bg-secondary d-flex align-items-center justify-content-center text-primary fw-bold"
                                style={{ width: '38px', height: '38px', overflow: 'hidden' }}
                              >
                                <img
                                  src={cat.image || DEFAULT_CATEGORY_IMAGE}
                                  alt={cat.name}
                                  loading="lazy"
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                  onError={(event) => {
                                    event.currentTarget.onerror = null;
                                    event.currentTarget.src = DEFAULT_CATEGORY_IMAGE;
                                  }}
                                />
                              </div>
                              <div>
                                <span className="fw-bold text-dark d-block">{cat.name}</span>
                                <small className="text-muted font-monospace">/{cat.slug || cat.name.toLowerCase()}</small>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className={`badge ${cat.branchId?.name ? 'bg-info bg-opacity-25 text-info border border-info' : 'bg-secondary text-light'}`}>
                              {cat.branchId?.name || 'Unassigned (Legacy)'}
                            </span>
                          </td>
                          <td>
                            <span className="badge bg-primary bg-opacity-25 text-primary border border-primary">
                              {cat.shopId?.name || 'SMP Store'}
                            </span>
                          </td>
                          <td>
                            <small className="text-muted line-clamp-1" style={{ maxWidth: '280px', display: 'inline-block' }}>
                              {cat.description || 'No description provided.'}
                            </small>
                          </td>
                          <td className="text-center">
                            <span className={`badge ${cat.productCount > 0 ? 'bg-primary' : 'bg-secondary text-muted'}`}>
                              <i className="bi bi-box-seam me-1"></i>
                              {cat.productCount || 0} Products
                            </span>
                          </td>
                          <td className="text-center">
                            {isOwner ? (
                              <button
                                onClick={() => toggleStatus(cat)}
                                className={`btn btn-sm ${isActive ? 'btn-outline-success' : 'btn-outline-secondary'} py-0 px-2 rounded-pill`}
                                title="Click to toggle status"
                              >
                                <i className={`bi ${isActive ? 'bi-check-circle-fill text-success' : 'bi-dash-circle'} me-1`}></i>
                                {isActive ? 'Active' : 'Inactive'}
                              </button>
                            ) : (
                              <span className={`badge ${isActive ? 'bg-success' : 'bg-secondary'}`}>
                                {isActive ? 'Active' : 'Inactive'}
                              </span>
                            )}
                          </td>
                          <td className="small text-muted">
                            {cat.createdAt ? new Date(cat.createdAt).toLocaleDateString() : 'N/A'}
                          </td>
                          {isOwner && (
                            <td className="text-end">
                              <div className="btn-group btn-group-sm">
                                <button
                                  onClick={() => handleOpenEdit(cat)}
                                  className="btn btn-info btn-sm text-white"
                                  title="Edit Category"
                                >
                                  <i className="bi bi-pencil-fill"></i> Edit
                                </button>
                                <button
                                  onClick={() => setDeleteConfirm(cat)}
                                  className="btn btn-danger btn-sm"
                                  title="Delete Category"
                                >
                                  <i className="bi bi-trash-fill"></i>
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Add / Edit Category Modal */}
      {(showAddModal || editCategory) && (
        <div className="modal show d-block bg-dark bg-opacity-50 fade-in" tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold text-dark">
                  <i className={`bi ${editCategory ? 'bi-pencil-square text-primary' : 'bi-plus-circle text-primary'} me-2`}></i>
                  {editCategory ? 'Edit Category' : 'Create New Category'}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => {
                    setShowAddModal(false);
                    setEditCategory(null);
                  }}
                ></button>
              </div>
              <form onSubmit={handleSaveCategory}>
                <div className="modal-body p-4">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark">1. Select Branch <span className="text-danger">*</span></label>
                    <select
                      className="form-select"
                      required
                      disabled={!isOwner}
                      value={formData.branchId}
                      onChange={(e) => handleModalBranchChange(e.target.value)}
                    >
                      <option value="">-- Select Branch First --</option>
                      {branches.map((b) => (
                        <option key={b._id} value={b._id}>
                          {b.name} {b.branchCode ? `(${b.branchCode})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark">2. Corresponding Shop <span className="text-danger">*</span></label>
                    <select
                      className="form-select"
                      required
                      disabled={!formData.branchId || !isOwner}
                      value={formData.shopId}
                      onChange={(e) => setFormData({ ...formData, shopId: e.target.value })}
                    >
                      <option value="">
                        {formData.branchId ? '-- Select Corresponding Shop --' : '-- Select Branch First --'}
                      </option>
                      {(() => {
                        const modalBranch = branches.find((b) => String(b._id) === String(formData.branchId));
                        const modalShopId = String(modalBranch?.shopId?._id || modalBranch?.shopId || '');
                        const matchingShops = modalShopId
                          ? shops.filter((s) => String(s._id) === modalShopId)
                          : shops;
                        if (matchingShops.length === 0 && modalBranch?.shopId?.name) {
                          return (
                            <option value={modalShopId}>
                              {modalBranch.shopId.name} {modalBranch.shopId.shopCode ? `(${modalBranch.shopId.shopCode})` : ''}
                            </option>
                          );
                        }
                        return matchingShops.map((s) => (
                          <option key={s._id} value={s._id}>
                            {s.name} ({s.shopCode})
                          </option>
                        ));
                      })()}
                    </select>
                    <small className="text-muted">
                      Category is strictly bound to the selected Branch and its corresponding Shop.
                    </small>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark">Category ID</label>
                    <input
                      type="text"
                      className="form-control font-monospace"
                      value={formData.categoryId}
                      onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                      placeholder="e.g. CAT-1001"
                      required
                    />
                    <small className="text-muted">Unique alphanumeric identification code</small>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark">Category Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g. Clothing, Footwear, Accessories"
                      required
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark">Description</label>
                    <textarea
                      rows="3"
                      className="form-control"
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      placeholder="Enter a brief summary of apparel or items in this category..."
                    ></textarea>
                  </div>

                  <CategoryImagePicker
                    image={formData.image}
                    onChange={(image) => setFormData((previous) => ({ ...previous, image }))}
                  />

                  <div className="mb-3">
                    <label className="form-label small fw-semibold text-dark">Status</label>
                    <select
                      className="form-select"
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    >
                      <option value="ACTIVE">ACTIVE (Visible in Store and POS)</option>
                      <option value="INACTIVE">INACTIVE (Hidden from Store)</option>
                    </select>
                  </div>
                </div>

                <div className="modal-footer border-top bg-light">
                  <button
                    type="button"
                    className="btn btn-outline-secondary rounded-pill px-4"
                    onClick={() => {
                      setShowAddModal(false);
                      setEditCategory(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary rounded-pill px-4 fw-bold"
                    disabled={submitting}
                  >
                    {submitting ? (
                      <>
                        <span className="spinner-border spinner-border-sm me-1" role="status"></span>
                        Saving...
                      </>
                    ) : (
                      <>
                        <i className="bi bi-check2-circle me-1"></i>
                        {editCategory ? 'Update Category' : 'Create Category'}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="modal show d-block bg-dark bg-opacity-50 fade-in" tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold text-danger">
                  <i className="bi bi-exclamation-triangle-fill me-2"></i>Confirm Category Deletion
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setDeleteConfirm(null)}
                ></button>
              </div>
              <div className="modal-body p-4 text-center">
                <p className="text-dark mb-2">
                  Are you sure you want to permanently delete category <strong>{deleteConfirm.name}</strong>?
                </p>
                {deleteConfirm.productCount > 0 ? (
                  <div className="alert alert-danger text-start small mb-0">
                    <i className="bi bi-shield-lock-fill me-1"></i>
                    <strong>Cannot Delete:</strong> This category currently has <strong>{deleteConfirm.productCount}</strong> linked product(s). You must reassign or remove the products before deleting this category.
                  </div>
                ) : (
                  <p className="small text-muted mb-0">
                    This action cannot be undone. Category ID: <code>{deleteConfirm.categoryId || deleteConfirm._id}</code>.
                  </p>
                )}
              </div>
              <div className="modal-footer border-top bg-light">
                <button
                  type="button"
                  className="btn btn-outline-secondary rounded-pill px-4"
                  onClick={() => setDeleteConfirm(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger rounded-pill px-4 fw-bold"
                  disabled={submitting || deleteConfirm.productCount > 0}
                  onClick={handleDeleteCategory}
                >
                  {submitting ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminCategories;

import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import socket from '../../services/socket';
import ProductImageUploader from '../../components/common/ProductImageUploader';
import { downloadPdfReport } from '../../utils/exportReports';

const AdminProducts = () => {
  const location = useLocation();
  const { user } = useAuth();
  const isOwnerPortal = location.pathname.startsWith('/go-to-smp-owner');
  const isAuthorizedManager = user?.role === 'admin' || user?.role === 'owner';
  const categoriesPath = isOwnerPortal ? '/go-to-smp-owner/categories' : '/go-to-smp-admin/categories';

  const [branches, setBranches] = useState([]);
  const [selectedBranchId, setSelectedBranchId] = useState(user?.branchId ? String(user.branchId) : '');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [allCategories, setAllCategories] = useState([]);
  const [addModalCategories, setAddModalCategories] = useState([]);
  const [editModalCategories, setEditModalCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState('');
  const [productPage, setProductPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalProducts, setTotalProducts] = useState(0);
  const { addToast } = useToast();

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignBranchId, setAssignBranchId] = useState('');
  const [assignCategoryId, setAssignCategoryId] = useState('');
  const [assignProductIds, setAssignProductIds] = useState([]);
  const [assignRecoverInactive, setAssignRecoverInactive] = useState(true);
  const [assigningCatalogue, setAssigningCatalogue] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingProductImage, setUploadingProductImage] = useState(false);

  const initialNewProd = {
    branchId: '',
    name: '',
    sku: '',
    barcode: '',
    brand: 'SMP',
    category: '',
    description: '',
    costPrice: '',
    originalPrice: '',
    sellingPrice: '',
    discountPercent: 0,
    gstPercent: 5,
    availableQuantity: '',
    lowStockThreshold: 5,
    sizes: '',
    colours: '',
    images: [],
    isFeatured: false,
    isTrending: false
  };

  const [newProd, setNewProd] = useState(initialNewProd);

  const fetchBranchCategories = async (branchId) => {
    if (!branchId) return [];
    const res = await api.get('/products/categories/list', { params: { branchId } });
    return res.data?.success ? (res.data.categories || []) : [];
  };

  const fetchProducts = async (page = productPage, branchOverride = selectedBranchId, statusOverride = statusFilter) => {
    if (!isAuthorizedManager) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const productParams = { keyword, page, limit: 25, status: statusOverride };
      if (branchOverride) productParams.branchId = branchOverride;
      const categoryParams = branchOverride && branchOverride !== 'unassigned'
        ? { branchId: branchOverride }
        : { branchId: 'all' };

      const [prodRes, catRes] = await Promise.all([
        api.get('/products', { params: productParams }),
        api.get('/products/categories/list', { params: categoryParams })
      ]);
      if (prodRes.data.success) {
        setProducts(prodRes.data.products || []);
        setTotalPages(prodRes.data.totalPages || 1);
        setTotalProducts(prodRes.data.total || 0);
        setProductPage(prodRes.data.currentPage || page);
      }
      if (catRes.data.success) {
        setCategories(catRes.data.categories || []);
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to load products and categories.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthorizedManager) return undefined;
    const loadBranches = () => {
      api.get('/products/branches/list')
        .then((res) => {
          if (res.data?.success) {
            const branchList = res.data.branches || [];
            setBranches(branchList);
            if (user?.branchId) {
              setSelectedBranchId(String(user.branchId));
            }
          }
        })
        .catch(() => {});
    };

    loadBranches();
    const handleBranchSync = () => {
      loadBranches();
      fetchProducts(1, selectedBranchId, statusFilter);
    };
    socket.on('branch:updated', handleBranchSync);
    socket.on('category:updated', handleBranchSync);
    return () => {
      socket.off('branch:updated', handleBranchSync);
      socket.off('category:updated', handleBranchSync);
    };
  }, [isAuthorizedManager, user?.branchId]);

  useEffect(() => {
    fetchProducts(1, selectedBranchId, statusFilter);
  }, [selectedBranchId, statusFilter, isAuthorizedManager]);

  const handleOpenAddModal = async () => {
    const defaultBranch = selectedBranchId || (user?.branchId ? String(user.branchId) : (branches.length === 1 ? String(branches[0]._id) : ''));
    let scopedCats = [];
    if (defaultBranch) {
      try {
        scopedCats = await fetchBranchCategories(defaultBranch);
      } catch {
        scopedCats = [];
      }
    }
    setAddModalCategories(scopedCats);
    setNewProd({
      ...initialNewProd,
      branchId: defaultBranch,
      category: scopedCats.length > 0 ? scopedCats[0]._id : ''
    });
    setShowAddModal(true);
  };

  const handleAddBranchChange = async (branchId) => {
    setNewProd((prev) => ({ ...prev, branchId, category: '' }));
    if (!branchId) {
      setAddModalCategories([]);
      return;
    }
    try {
      const scopedCats = await fetchBranchCategories(branchId);
      setAddModalCategories(scopedCats);
      setNewProd((prev) => ({ ...prev, branchId, category: scopedCats[0]?._id || '' }));
    } catch (err) {
      setAddModalCategories([]);
      addToast(err.response?.data?.message || 'Failed to load branch categories.', 'error');
    }
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();

    if (!newProd.branchId) {
      addToast('Please select a Branch first.', 'error');
      return;
    }
    if (!newProd.name.trim() || !newProd.description.trim() || !newProd.category) {
      addToast('Product name, description, and branch category are required.', 'error');
      return;
    }

    setSavingProduct(true);
    try {
      const payload = {
        ...newProd,
        costPrice: Number(newProd.costPrice) || 0,
        originalPrice: Number(newProd.originalPrice) || 0,
        sellingPrice: Number(newProd.sellingPrice) || 0,
        availableQuantity: Number(newProd.availableQuantity) || 0,
        discountPercent: Number(newProd.discountPercent) || 0,
        gstPercent: Number(newProd.gstPercent) || 5,
        sizes: typeof newProd.sizes === 'string' ? newProd.sizes.split(',').map(s => s.trim()).filter(Boolean) : newProd.sizes,
        colours: typeof newProd.colours === 'string' ? newProd.colours.split(',').map(c => c.trim()).filter(Boolean) : newProd.colours,
        images: newProd.images || []
      };

      const res = await api.post('/products', payload);
      if (res.data.success) {
        addToast('Product created successfully in catalog', 'success');
        setShowAddModal(false);
        setNewProd(initialNewProd);
        await fetchProducts(1);
      } else {
        addToast(res.data.message || 'Product was not saved.', 'error');
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to create product', 'error');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleUpdateProduct = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...editingProduct,
        costPrice: Number(editingProduct.costPrice) || 0,
        originalPrice: Number(editingProduct.originalPrice) || 0,
        sellingPrice: Number(editingProduct.sellingPrice) || 0,
        availableQuantity: Number(editingProduct.availableQuantity) || 0,
        discountPercent: Number(editingProduct.discountPercent) || 0,
        gstPercent: Number(editingProduct.gstPercent) || 5,
        sizes: typeof editingProduct.sizes === 'string' ? editingProduct.sizes.split(',').map(s => s.trim()).filter(Boolean) : editingProduct.sizes,
        colours: typeof editingProduct.colours === 'string' ? editingProduct.colours.split(',').map(c => c.trim()).filter(Boolean) : editingProduct.colours,
        images: editingProduct.images || []
      };

      const res = await api.put(`/products/${editingProduct._id}`, payload);
      if (res.data.success) {
        addToast('Product updated successfully', 'success');
        setEditingProduct(null);
        await fetchProducts(productPage);
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Update failed', 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to deactivate this product?')) return;
    try {
      const res = await api.delete(`/products/${id}`);
      if (res.data.success) {
        addToast('Product deactivated from active catalog', 'info');
        await fetchProducts(productPage);
      }
    } catch (e) {
      addToast('Delete failed', 'error');
    }
  };

  const handlePermanentDelete = async (product) => {
    if (!window.confirm(`Permanently delete "${product.name}"? This cannot be undone and only works for products with no existing orders or invoices.`)) return;
    try {
      const res = await api.delete(`/products/${product._id}?permanent=true`);
      if (res.data.success) {
        addToast(res.data.message || 'Product permanently deleted', 'success');
        await fetchProducts(productPage);
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Permanent delete failed', 'error');
    }
  };

  const handleReactivate = async (product) => {
    if (!isAuthorizedManager) {
      addToast('Only authorized Admin or Owner accounts can recover products.', 'error');
      return;
    }
    if (!window.confirm(`Recover and reactivate "${product.name}" for purchase in the active catalog?`)) return;
    try {
      const res = await api.put(`/products/${product._id}/recover`);
      if (res.data.success) {
        addToast(res.data.message || 'Product recovered successfully', 'success');
        await fetchProducts(productPage);
      } else {
        addToast(res.data.message || 'Product was not recovered.', 'error');
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Product could not be recovered.', 'error');
    }
  };

  const handleOpenAssignModal = async () => {
    if (!isAuthorizedManager) {
      addToast('Only authorized Admin or Owner accounts can configure branch catalogues.', 'error');
      return;
    }
    try {
      const catRes = await api.get('/products/categories/list', { params: { branchId: 'all' } });
      const fetchedCats = catRes.data?.success ? (catRes.data.categories || []) : categories;
      setAllCategories(fetchedCats);
      const defaultBranch = user?.branchId
        ? String(user.branchId)
        : (selectedBranchId && selectedBranchId !== 'unassigned' ? selectedBranchId : '');
      setAssignBranchId(defaultBranch);
      setAssignCategoryId('');
      setAssignProductIds(products.filter((p) => !p.branchId).map((p) => p._id));
      setAssignRecoverInactive(true);
      setShowAssignModal(true);
    } catch (err) {
      addToast(err.response?.data?.message || 'Could not load categories for assignment.', 'error');
    }
  };

  const handleAssignCatalogue = async (e) => {
    e.preventDefault();
    if (!assignBranchId) {
      addToast('Please select the target Branch first.', 'warning');
      return;
    }
    if (!assignCategoryId) {
      addToast('Please select an existing Category to assign to this branch.', 'warning');
      return;
    }
    if (assignProductIds.length === 0) {
      addToast('Please select at least one existing product to assign.', 'warning');
      return;
    }

    setAssigningCatalogue(true);
    try {
      const res = await api.post('/products/assign-catalogue', {
        branchId: assignBranchId,
        categoryId: assignCategoryId,
        productIds: assignProductIds,
        recoverInactive: assignRecoverInactive
      });
      if (res.data?.success) {
        addToast(res.data.message || 'Branch and catalogue configured successfully.', 'success');
        setShowAssignModal(false);
        await fetchProducts(1, selectedBranchId, statusFilter);
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to assign branch and catalogue.', 'error');
    } finally {
      setAssigningCatalogue(false);
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const res = await api.get('/products/export-excel', {
        params: { branchId: selectedBranchId || undefined },
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `smp-products-${selectedBranchId || 'all-branches'}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      addToast('Product catalog Excel downloaded successfully', 'success');
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to export products Excel', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      const res = await api.get('/products', {
        params: {
          keyword: keyword || undefined,
          branchId: selectedBranchId || undefined,
          page: 1,
          limit: 500
        }
      });
      const list = res.data?.products || products;
      const activeCount = list.filter((p) => p.isActive !== false).length;
      const totalStock = list.reduce((sum, p) => sum + (Number(p.availableQuantity) || 0), 0);
      downloadPdfReport({
        filename: `smp-products-${selectedBranchId || 'all-branches'}`,
        title: 'SMP Product Catalog Report',
        subtitle: `Branch Filter: ${selectedBranchId ? (branches.find((b) => String(b._id) === String(selectedBranchId))?.name || 'Selected Branch') : 'All Branches'}`,
        summaryItems: [
          { label: 'Total Products', value: list.length },
          { label: 'Active Products', value: activeCount },
          { label: 'Total Stock Units', value: totalStock },
        ],
        columns: [
          { header: 'SKU', accessor: (p) => p.sku },
          { header: 'Product Name', accessor: (p) => p.name },
          { header: 'Branch', accessor: (p) => p.branchId?.name || 'Unassigned Branch' },
          { header: 'Category', accessor: (p) => p.category?.name || 'Uncategorized' },
          { header: 'Price', accessor: (p) => `INR ${Number(p.finalPrice || p.sellingPrice || 0).toFixed(2)}` },
          { header: 'Stock', accessor: (p) => p.availableQuantity ?? 0 },
          { header: 'Status', accessor: (p) => (p.isActive !== false ? 'Active' : 'Inactive') },
        ],
        rows: list,
      });
      addToast('Product catalog PDF downloaded successfully', 'success');
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to export products PDF', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleOpenEditModal = async (p) => {
    const productBranchId = p.branchId?._id || p.branchId || selectedBranchId || (branches[0]?._id ? String(branches[0]._id) : '');
    let scopedCats = categories;
    if (productBranchId) {
      try {
        scopedCats = await fetchBranchCategories(productBranchId);
      } catch {
        scopedCats = categories;
      }
    }
    setEditModalCategories(scopedCats);
    setEditingProduct({
      ...p,
      branchId: productBranchId,
      category: p.category?._id || p.category,
      sizes: Array.isArray(p.sizes) ? p.sizes.join(', ') : (p.sizes || ''),
      colours: Array.isArray(p.colours) ? p.colours.join(', ') : (p.colours || ''),
      images: Array.isArray(p.images) ? p.images : []
    });
  };

  const handleEditBranchChange = async (branchId) => {
    setEditingProduct((prev) => ({ ...prev, branchId, category: '' }));
    if (!branchId) {
      setEditModalCategories([]);
      return;
    }
    try {
      const scopedCats = await fetchBranchCategories(branchId);
      setEditModalCategories(scopedCats);
      setEditingProduct((prev) => ({ ...prev, branchId, category: scopedCats[0]?._id || '' }));
    } catch (err) {
      setEditModalCategories([]);
      addToast(err.response?.data?.message || 'Failed to load branch categories.', 'error');
    }
  };

  const handleImportExcel = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const targetBranch = user?.branchId
      ? String(user.branchId)
      : (selectedBranchId && selectedBranchId !== 'unassigned' ? selectedBranchId : '');
    const targetCategory = categories.find((c) => !targetBranch || String(c.branchId?._id || c.branchId) === targetBranch)?._id;

    if (!targetBranch || !targetCategory) {
      addToast('Please filter to a target Branch with an existing Category before importing Excel products.', 'warning');
      e.target.value = '';
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('branchId', targetBranch);
    formData.append('categoryId', targetCategory);

    setImporting(true);
    try {
      const res = await api.post('/products/import-excel', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res.data.success) {
        addToast(res.data.message, 'success');
        await fetchProducts(1);
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Import failed', 'error');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  return (
    <div className="fade-in">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
        <div>
          <h3 className="fw-bold brand-font mb-0 text-slate-900">Product Catalog Management</h3>
          <small className="text-muted">Manage items, prices, barcodes, sizes, variants & bulk Excel sync</small>
        </div>

        <div className="d-flex flex-wrap gap-2">
          {/* Excel Import */}
          <label className="btn btn-outline-secondary btn-sm rounded-pill px-3 fw-semibold cursor-pointer mb-0">
            <i className="bi bi-file-earmark-arrow-up me-1"></i>
            {importing ? 'Importing...' : 'Import Excel'}
            <input type="file" accept=".xlsx, .xls" onChange={handleImportExcel} style={{ display: 'none' }} />
          </label>

          <button onClick={handleExportExcel} disabled={exporting} className="btn btn-outline-success btn-sm rounded-pill px-3 fw-semibold">
            <i className="bi bi-file-earmark-excel me-1"></i> Export Excel
          </button>

          <button onClick={handleExportPdf} disabled={exporting} className="btn btn-outline-danger btn-sm rounded-pill px-3 fw-semibold">
            <i className="bi bi-file-earmark-pdf me-1"></i> Export PDF
          </button>

          {user?.role === 'owner' && (
            <button onClick={handleOpenAssignModal} className="btn btn-outline-info btn-sm rounded-pill px-3 fw-semibold">
              <i className="bi bi-diagram-3 me-1"></i> Assign Branch &amp; Catalogue
            </button>
          )}

          <button onClick={handleOpenAddModal} disabled={!isAuthorizedManager} className="btn btn-primary btn-sm rounded-pill px-3 fw-semibold">
            <i className="bi bi-plus-lg me-1"></i> Add Product
          </button>
        </div>
      </div>

      {/* Category First Warning Banner */}
      {categories.length === 0 && !loading && (
        <div className="alert alert-warning d-flex align-items-center justify-content-between shadow-sm rounded-3 mb-4">
          <div className="d-flex align-items-center gap-2">
            <i className="bi bi-exclamation-triangle-fill fs-5 text-warning"></i>
            <div>
              <strong>No Categories Found:</strong> You must create at least one category in your branch before adding products to the catalog.
            </div>
          </div>
          <Link to={categoriesPath} className="btn btn-warning btn-sm fw-bold text-dark px-3 rounded-pill">
            <i className="bi bi-plus-circle me-1"></i> Create Category First
          </Link>
        </div>
      )}

      {/* Search & Branch Filter Header */}
      <div className="smp-card p-3 mb-4 bg-white shadow-sm">
        <div className="row g-2 align-items-center">
          <div className="col-md-3">
            <select
              className="form-select"
              value={selectedBranchId}
              disabled={Boolean(user?.branchId)}
              onChange={(e) => setSelectedBranchId(e.target.value)}
            >
              <option value="">All Branches</option>
              {branches.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name} {b.branchCode ? `(${b.branchCode})` : ''}
                </option>
              ))}
              {!user?.branchId && (
                <option value="unassigned">Unassigned Products Only</option>
              )}
            </select>
          </div>
          <div className="col-md-3">
            <select
              className="form-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">Status: All (Active &amp; Inactive)</option>
              <option value="ACTIVE">Status: Active Only</option>
              <option value="INACTIVE">Status: Inactive / Recoverable</option>
            </select>
          </div>
          <div className="col-md-6">
            <div className="d-flex gap-2">
              <input
                type="text"
                className="form-control"
                placeholder="Search by Product Name, SKU, Barcode, or Brand..."
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
              <button onClick={() => fetchProducts(1, selectedBranchId, statusFilter)} className="btn btn-primary px-4 fw-semibold">
                Search
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Products Table */}
      <div className="smp-card p-4 bg-white shadow-sm">
        {!loading && (
          <div className="d-flex justify-content-between align-items-center mb-3">
            <small className="text-muted">Showing {products.length} of {totalProducts} products</small>
          </div>
        )}
        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status"></div>
            <p className="small text-muted mt-2">Loading products...</p>
          </div>
        ) : products.length === 0 ? (
          <div className="text-center py-5 text-muted">
            <i className="bi bi-box-seam display-4 text-secondary mb-2 d-block"></i>
            <h5 className="text-dark fw-bold">No Products in Catalog</h5>
            <p className="small mb-3 text-muted">
              {categories.length === 0
                ? 'Create your first Category before adding products.'
                : "Click 'Add Product' above or import via Excel to add items to your shop."}
            </p>
            {categories.length === 0 ? (
              <Link to={categoriesPath} className="btn btn-warning text-dark btn-sm px-3 rounded-pill fw-bold">
                <i className="bi bi-plus-circle me-1"></i> Create Category
              </Link>
            ) : (
              <button onClick={handleOpenAddModal} className="btn btn-primary btn-sm px-3 rounded-pill fw-semibold">
                <i className="bi bi-plus-lg me-1"></i> Add First Product
              </button>
            )}
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle small mb-0">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU / Barcode</th>
                  <th>Branch</th>
                  <th>Category</th>
                  <th>Cost Price</th>
                  <th>Selling Price</th>
                  <th>GST %</th>
                  <th>Final Price</th>
                  <th>Stock</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p._id}>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        {p.images && p.images[0] ? (
                          <img
                            src={p.images[0]}
                            alt={p.name}
                            className="rounded-2 object-fit-cover border"
                            style={{ width: '45px', height: '45px' }}
                          />
                        ) : (
                          <div
                            className="rounded-2 bg-light d-flex align-items-center justify-content-center text-muted border"
                            style={{ width: '45px', height: '45px' }}
                          >
                            <i className="bi bi-image"></i>
                          </div>
                        )}
                        <div>
                          <div className="fw-bold text-dark">{p.name}</div>
                          <small className="text-muted">{p.brand || 'SMP'} · </small>
                          <span className={`badge ${p.isActive ? 'bg-success' : 'bg-secondary'}`}>
                            {p.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="fw-semibold text-dark">{p.sku}</div>
                      <small className="text-muted">{p.barcode}</small>
                    </td>
                    <td>
                      <span className={`badge ${p.branchId?.name ? 'bg-info bg-opacity-25 text-info border border-info' : 'bg-warning bg-opacity-25 text-warning border border-warning'}`}>
                        {p.branchId?.name || 'Unassigned Branch'}
                      </span>
                    </td>
                    <td>
                      <span className="badge bg-light text-primary border">
                        {p.category?.name || 'Uncategorized'}
                      </span>
                    </td>
                    <td>₹{p.costPrice}</td>
                    <td className="fw-semibold text-dark">₹{p.sellingPrice}</td>
                    <td>{p.gstPercent || 5}%</td>
                    <td className="fw-bold text-primary">₹{p.finalPrice}</td>
                    <td>
                      <span className={`badge ${p.availableQuantity <= (p.lowStockThreshold || 5) ? 'bg-danger' : 'bg-success'}`}>
                        {p.availableQuantity} in stock
                      </span>
                    </td>
                    <td className="text-end">
                      <div className="btn-group btn-group-sm">
                        <button
                          onClick={() => handleOpenEditModal(p)}
                          className="btn btn-outline-secondary"
                          title="Edit"
                        >
                          <i className="bi bi-pencil"></i>
                        </button>
                        {p.isActive ? (
                          <button
                            onClick={() => handleDelete(p._id)}
                            className="btn btn-outline-danger"
                            title="Deactivate"
                          >
                            <i className="bi bi-trash3"></i>
                          </button>
                        ) : (
                          <button
                            onClick={() => handleReactivate(p)}
                            className="btn btn-outline-success"
                            title="Reactivate"
                          >
                            <i className="bi bi-arrow-counterclockwise"></i>
                          </button>
                        )}
                        {isOwnerPortal && (
                          <button
                            onClick={() => handlePermanentDelete(p)}
                            className="btn btn-danger"
                            title="Permanently Delete Product"
                          >
                            <i className="bi bi-x-octagon"></i>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && totalPages > 1 && (
          <nav className="d-flex justify-content-center mt-3" aria-label="Product pages">
            <ul className="pagination pagination-sm mb-0">
              <li className={`page-item ${productPage <= 1 ? 'disabled' : ''}`}>
                <button type="button" className="page-link" disabled={productPage <= 1} onClick={() => fetchProducts(productPage - 1)}>
                  Previous
                </button>
              </li>
              <li className="page-item disabled">
                <span className="page-link">Page {productPage} of {totalPages}</span>
              </li>
              <li className={`page-item ${productPage >= totalPages ? 'disabled' : ''}`}>
                <button type="button" className="page-link" disabled={productPage >= totalPages} onClick={() => fetchProducts(productPage + 1)}>
                  Next
                </button>
              </li>
            </ul>
          </nav>
        )}
      </div>

      {/* Add Product Modal */}
      {showAddModal && (
        <div className="modal show d-block bg-dark bg-opacity-50 fade-in" tabIndex="-1">
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable product-form-modal">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold text-dark">
                  <i className="bi bi-box-seam text-primary me-2"></i>Add New Product
                </h5>
                <button type="button" className="btn-close" onClick={() => setShowAddModal(false)} disabled={uploadingProductImage}></button>
              </div>
              <form onSubmit={handleCreateProduct}>
                <div className="modal-body p-4">
                  {categories.length === 0 && (
                    <div className="alert alert-danger small mb-3">
                      <strong>Category Required:</strong> You cannot save a product without a Category. Please close this and create a category first.
                    </div>
                  )}

                  <div className="row g-3">
                    <div className="col-md-8">
                      <label className="form-label small fw-semibold">Product Name <span className="text-danger">*</span></label>
                      <input
                        type="text"
                        required
                        className="form-control"
                        placeholder="e.g. Premium Silk Saree"
                        value={newProd.name}
                        onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Brand</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. SMP"
                        value={newProd.brand}
                        onChange={(e) => setNewProd({ ...newProd, brand: e.target.value })}
                      />
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Branch <span className="text-danger">*</span></label>
                      <select
                        className="form-select"
                        required
                        disabled={Boolean(user?.branchId)}
                        value={newProd.branchId}
                        onChange={(e) => handleAddBranchChange(e.target.value)}
                      >
                        <option value="">-- Select Branch --</option>
                        {branches.map((b) => (
                          <option key={b._id} value={b._id}>
                            {b.name} {b.branchCode ? `(${b.branchCode})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Category <span className="text-danger">*</span></label>
                      <select
                        className="form-select"
                        required
                        disabled={!newProd.branchId}
                        value={newProd.category}
                        onChange={(e) => setNewProd({ ...newProd, category: e.target.value })}
                      >
                        <option value="">
                          {!newProd.branchId
                            ? '-- Select Branch First --'
                            : addModalCategories.length === 0
                              ? '-- No Categories in Branch --'
                              : '-- Select Category --'}
                        </option>
                        {addModalCategories.map((c) => (
                          <option key={c._id} value={c._id}>{c.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">SKU (Auto or Custom)</label>
                      <input
                        type="text"
                        placeholder="e.g. SMP-DRS-01"
                        className="form-control text-uppercase"
                        value={newProd.sku}
                        onChange={(e) => setNewProd({ ...newProd, sku: e.target.value })}
                      />
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Stock Quantity <span className="text-danger">*</span></label>
                      <input
                        type="number"
                        required
                        min="0"
                        placeholder="0"
                        className="form-control"
                        value={newProd.availableQuantity}
                        onChange={(e) => setNewProd({ ...newProd, availableQuantity: e.target.value })}
                      />
                    </div>

                    <div className="col-md-3 col-6">
                      <label className="form-label small fw-semibold">Cost Price (₹) <span className="text-danger">*</span></label>
                      <input
                        type="number"
                        required
                        min="0"
                        placeholder="0"
                        className="form-control"
                        value={newProd.costPrice}
                        onChange={(e) => setNewProd({ ...newProd, costPrice: e.target.value })}
                      />
                    </div>

                    <div className="col-md-3 col-6">
                      <label className="form-label small fw-semibold">Original Price (₹) <span className="text-danger">*</span></label>
                      <input
                        type="number"
                        required
                        min="0"
                        placeholder="0"
                        className="form-control"
                        value={newProd.originalPrice}
                        onChange={(e) => setNewProd({ ...newProd, originalPrice: e.target.value })}
                      />
                    </div>

                    <div className="col-md-3 col-6">
                      <label className="form-label small fw-semibold">Selling Price (₹) <span className="text-danger">*</span></label>
                      <input
                        type="number"
                        required
                        min="0"
                        placeholder="0"
                        className="form-control"
                        value={newProd.sellingPrice}
                        onChange={(e) => setNewProd({ ...newProd, sellingPrice: e.target.value })}
                      />
                    </div>

                    <div className="col-md-3 col-6">
                      <label className="form-label small fw-semibold">GST Rate (%)</label>
                      <select
                        className="form-select"
                        value={newProd.gstPercent}
                        onChange={(e) => setNewProd({ ...newProd, gstPercent: Number(e.target.value) })}
                      >
                        <option value="5">5% (Standard Apparel)</option>
                        <option value="12">12% (Luxury Apparel)</option>
                        <option value="18">18% (Accessories / Footwear)</option>
                      </select>
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Available Sizes (Comma separated)</label>
                      <input
                        type="text"
                        placeholder="e.g. S, M, L, XL"
                        className="form-control"
                        value={newProd.sizes}
                        onChange={(e) => setNewProd({ ...newProd, sizes: e.target.value })}
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Available Colours (Comma separated)</label>
                      <input
                        type="text"
                        placeholder="e.g. Navy Blue, Maroon, Teal"
                        className="form-control"
                        value={newProd.colours}
                        onChange={(e) => setNewProd({ ...newProd, colours: e.target.value })}
                      />
                    </div>

                    {/* Multi-Image Upload */}
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Product Images (Gallery / Camera / Files)</label>
                      <ProductImageUploader
                        images={newProd.images}
                        onChange={(imgs) => setNewProd({ ...newProd, images: imgs })}
                        onUploadStateChange={setUploadingProductImage}
                      />
                    </div>

                    <div className="col-12">
                      <label className="form-label small fw-semibold">Product Description <span className="text-danger">*</span></label>
                      <textarea
                        rows="5"
                        required
                        placeholder="Enter comprehensive product details, fabric, fit, and care instructions..."
                        className="form-control"
                        value={newProd.description}
                        onChange={(e) => setNewProd({ ...newProd, description: e.target.value })}
                      ></textarea>
                    </div>
                  </div>
                </div>

                <div className="modal-footer border-top bg-light">
                  <button type="button" className="btn btn-outline-secondary rounded-pill px-4" onClick={() => setShowAddModal(false)} disabled={uploadingProductImage}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!newProd.branchId || addModalCategories.length === 0 || savingProduct || uploadingProductImage}
                    className="btn btn-primary rounded-pill px-4 fw-semibold"
                  >
                    {savingProduct ? 'Saving Product...' : 'Save Product'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Edit Product Modal */}
      {editingProduct && (
        <div className="modal show d-block bg-dark bg-opacity-50 fade-in" tabIndex="-1">
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable product-form-modal">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold text-dark">
                  <i className="bi bi-pencil-square text-primary me-2"></i>Edit Product ({editingProduct.sku})
                </h5>
                <button type="button" className="btn-close" onClick={() => setEditingProduct(null)} disabled={uploadingProductImage}></button>
              </div>
              <form onSubmit={handleUpdateProduct}>
                <div className="modal-body p-4">
                  <div className="row g-3">
                    <div className="col-md-8">
                      <label className="form-label small fw-semibold">Product Name <span className="text-danger">*</span></label>
                      <input
                        type="text"
                        required
                        className="form-control"
                        value={editingProduct.name}
                        onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Brand</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingProduct.brand}
                        onChange={(e) => setEditingProduct({ ...editingProduct, brand: e.target.value })}
                      />
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Branch <span className="text-danger">*</span></label>
                      <select
                        className="form-select"
                        required
                        disabled={Boolean(user?.branchId)}
                        value={editingProduct.branchId || ''}
                        onChange={(e) => handleEditBranchChange(e.target.value)}
                      >
                        <option value="">-- Select Branch --</option>
                        {branches.map((b) => (
                          <option key={b._id} value={b._id}>
                            {b.name} {b.branchCode ? `(${b.branchCode})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Category <span className="text-danger">*</span></label>
                      <select
                        className="form-select"
                        required
                        value={editingProduct.category}
                        onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                      >
                        <option value="">-- Select Category --</option>
                        {editModalCategories.map((c) => (
                          <option key={c._id} value={c._id}>{c.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Stock Quantity <span className="text-danger">*</span></label>
                      <input
                        type="number"
                        required
                        min="0"
                        className="form-control"
                        value={editingProduct.availableQuantity}
                        onChange={(e) => setEditingProduct({ ...editingProduct, availableQuantity: e.target.value })}
                      />
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Cost Price (₹)</label>
                      <input
                        type="number"
                        min="0"
                        className="form-control"
                        value={editingProduct.costPrice}
                        onChange={(e) => setEditingProduct({ ...editingProduct, costPrice: e.target.value })}
                      />
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Original Price (₹)</label>
                      <input
                        type="number"
                        min="0"
                        className="form-control"
                        value={editingProduct.originalPrice}
                        onChange={(e) => setEditingProduct({ ...editingProduct, originalPrice: e.target.value })}
                      />
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Selling Price (₹)</label>
                      <input
                        type="number"
                        min="0"
                        className="form-control"
                        value={editingProduct.sellingPrice}
                        onChange={(e) => setEditingProduct({ ...editingProduct, sellingPrice: e.target.value })}
                      />
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">GST %</label>
                      <input
                        type="number"
                        className="form-control"
                        value={editingProduct.gstPercent}
                        onChange={(e) => setEditingProduct({ ...editingProduct, gstPercent: Number(e.target.value) })}
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Available Sizes</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingProduct.sizes}
                        onChange={(e) => setEditingProduct({ ...editingProduct, sizes: e.target.value })}
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Available Colours</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingProduct.colours}
                        onChange={(e) => setEditingProduct({ ...editingProduct, colours: e.target.value })}
                      />
                    </div>

                    {/* Multi-Image Upload */}
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Product Images</label>
                      <ProductImageUploader
                        images={editingProduct.images || []}
                        onChange={(imgs) => setEditingProduct({ ...editingProduct, images: imgs })}
                        onUploadStateChange={setUploadingProductImage}
                      />
                    </div>

                    <div className="col-12">
                      <label className="form-label small fw-semibold">Description</label>
                      <textarea
                        rows="3"
                        className="form-control"
                        value={editingProduct.description}
                        onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                      ></textarea>
                    </div>
                  </div>
                </div>

                <div className="modal-footer border-top bg-light">
                  <button type="button" className="btn btn-outline-secondary rounded-pill px-4" onClick={() => setEditingProduct(null)} disabled={uploadingProductImage}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary rounded-pill px-4 fw-semibold" disabled={uploadingProductImage}>
                    Save Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Single-Branch & Single-Catalogue Assignment Modal */}
      {showAssignModal && (
        <div className="modal show d-block bg-dark bg-opacity-75 fade-in" tabIndex="-1">
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-bottom">
                <h5 className="modal-title fw-bold text-white">
                  <i className="bi bi-diagram-3-fill text-info me-2"></i>Assign Existing Branch &amp; Catalogue
                </h5>
                <button type="button" className="btn-close" onClick={() => setShowAssignModal(false)}></button>
              </div>
              <form onSubmit={handleAssignCatalogue}>
                <div className="modal-body p-4">
                  <p className="small text-muted mb-3">
                    Select one target branch and one existing category, then choose the exact products to display under that catalogue. No other branches or products are modified.
                  </p>
                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Target Branch <span className="text-danger">*</span></label>
                      <select
                        className="form-select"
                        required
                        disabled={Boolean(user?.branchId)}
                        value={assignBranchId}
                        onChange={(e) => setAssignBranchId(e.target.value)}
                      >
                        <option value="">-- Select Branch --</option>
                        {branches.map((b) => (
                          <option key={b._id} value={b._id}>
                            {b.name} {b.branchCode ? `(${b.branchCode})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Existing Category / Catalogue <span className="text-danger">*</span></label>
                      <select
                        className="form-select"
                        required
                        value={assignCategoryId}
                        onChange={(e) => setAssignCategoryId(e.target.value)}
                      >
                        <option value="">-- Select Existing Category --</option>
                        {allCategories
                          .filter((c) => !c.branchId || !assignBranchId || String(c.branchId?._id || c.branchId) === String(assignBranchId))
                          .map((c) => (
                            <option key={c._id} value={c._id}>
                              {c.name} {c.branchId?.name ? `(${c.branchId.name})` : '(Unassigned)'}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div className="form-check mb-3">
                    <input
                      type="checkbox"
                      id="assignRecoverInactiveCheck"
                      className="form-check-input"
                      checked={assignRecoverInactive}
                      onChange={(e) => setAssignRecoverInactive(e.target.checked)}
                    />
                    <label className="form-check-label small" htmlFor="assignRecoverInactiveCheck">
                      Reactivate any selected inactive products under this catalogue
                    </label>
                  </div>

                  <div className="border rounded-3 p-3" style={{ maxHeight: '260px', overflowY: 'auto' }}>
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <span className="small fw-semibold">Select Existing Products ({assignProductIds.length} selected)</span>
                      <div className="d-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-link btn-sm p-0 text-info text-decoration-none"
                          onClick={() => setAssignProductIds(products.map((p) => p._id))}
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          className="btn btn-link btn-sm p-0 text-secondary text-decoration-none"
                          onClick={() => setAssignProductIds([])}
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    {products.length === 0 ? (
                      <div className="small text-muted">No products loaded in current view. Set Branch filter to &quot;All Branches&quot; or &quot;Unassigned Products Only&quot; first.</div>
                    ) : (
                      products.map((p) => {
                        const checked = assignProductIds.includes(p._id);
                        return (
                          <div className="form-check py-1" key={p._id}>
                            <input
                              type="checkbox"
                              className="form-check-input"
                              id={`assign-prod-${p._id}`}
                              checked={checked}
                              onChange={() => {
                                setAssignProductIds((prev) =>
                                  checked ? prev.filter((id) => id !== p._id) : [...prev, p._id]
                                );
                              }}
                            />
                            <label className="form-check-label small" htmlFor={`assign-prod-${p._id}`}>
                              <strong>{p.name}</strong> ({p.sku}) · {p.branchId?.name || 'Unassigned Branch'} · {p.category?.name || 'No Category'}
                            </label>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
                <div className="modal-footer border-top">
                  <button type="button" className="btn btn-outline-secondary rounded-pill px-4" onClick={() => setShowAssignModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary rounded-pill px-4 fw-semibold" disabled={assigningCatalogue}>
                    {assigningCatalogue ? 'Applying...' : 'Confirm Assignment'}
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

export default AdminProducts;
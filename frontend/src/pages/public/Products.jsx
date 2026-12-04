import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import socket from '../../services/socket';
import ProductCard from '../../components/customer/ProductCard';

const Products = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);

  // Filters State
  const [keyword, setKeyword] = useState(searchParams.get('keyword') || '');
  const [branchId, setBranchId] = useState(searchParams.get('branchId') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [brand, setBrand] = useState(searchParams.get('brand') || '');
  const [size, setSize] = useState(searchParams.get('size') || '');
  const [colour, setColour] = useState(searchParams.get('colour') || '');
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [inStock, setInStock] = useState(searchParams.get('inStock') === 'true');
  const [sort, setSort] = useState(searchParams.get('sort') || 'newest');

  // Load branches on mount and sync in real time
  useEffect(() => {
    const loadBranches = () => {
      api.get('/products/branches/list')
        .then((res) => {
          if (res.data?.success) setBranches(res.data.branches || []);
        })
        .catch(() => {});
    };
    loadBranches();
    socket.on('branch:updated', loadBranches);
    return () => {
      socket.off('branch:updated', loadBranches);
    };
  }, []);

  // Load categories (filtered by branch when selected)
  useEffect(() => {
    const fetchCats = async () => {
      try {
        const res = await api.get('/products/categories/list', {
          params: branchId ? { branchId } : {}
        });
        if (res.data.success) setCategories(res.data.categories);
      } catch (e) {
        console.error('Failed to load categories', e);
      }
    };
    fetchCats();
  }, [branchId]);

  // Fetch filtered products
  const fetchProducts = async () => {
    setLoading(true);
    try {
      const params = {};
      if (keyword) params.keyword = keyword;
      if (branchId) params.branchId = branchId;
      if (category) params.category = category;
      if (brand) params.brand = brand;
      if (size) params.size = size;
      if (colour) params.colour = colour;
      if (minPrice) params.minPrice = minPrice;
      if (maxPrice) params.maxPrice = maxPrice;
      if (inStock) params.inStock = 'true';
      if (sort) params.sort = sort;

      const res = await api.get('/products', { params });
      if (res.data.success) {
        setProducts(res.data.products);
        setTotal(res.data.total);
      }
    } catch (err) {
      console.error('Error fetching products:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();

    const handleRealtimeUpdate = () => {
      fetchProducts();
    };

    socket.on('product:updated', handleRealtimeUpdate);
    socket.on('inventory:updated', handleRealtimeUpdate);

    return () => {
      socket.off('product:updated', handleRealtimeUpdate);
      socket.off('inventory:updated', handleRealtimeUpdate);
    };
  }, [branchId, category, brand, size, colour, sort, inStock]);

  const handleApplyFilter = (e) => {
    e.preventDefault();
    fetchProducts();
  };

  const handleClearFilters = () => {
    setKeyword('');
    setBranchId('');
    setCategory('');
    setBrand('');
    setSize('');
    setColour('');
    setMinPrice('');
    setMaxPrice('');
    setInStock(false);
    setSort('newest');
    setSearchParams({});
  };

  return (
    <div className="container py-4 fade-in">
      {/* Breadcrumb & Header */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <h2 className="fw-bold brand-font text-white mb-0">SMP Product Catalog</h2>
          <small style={{ color: '#94A3B8' }}>Showing {products.length} of {total} products</small>
        </div>

        {/* Sort selector */}
        <div className="d-flex align-items-center gap-2">
          <label className="text-nowrap small fw-semibold text-white">Sort by:</label>
          <select
            className="form-select form-select-sm"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            style={{ width: '190px' }}
          >
            <option value="newest">Newest Arrivals</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Customer Rating</option>
            <option value="popular">Popularity</option>
          </select>
        </div>
      </div>

      <div className="row g-4">
        {/* Filters Sidebar */}
        <div className="col-lg-3 col-md-4">
          <div className="smp-card p-3 sticky-top" style={{ top: '80px', zIndex: 10, backgroundColor: '#1E293B', border: '1px solid #334155' }}>
            <div className="d-flex align-items-center justify-content-between mb-3 border-bottom pb-2" style={{ borderColor: '#334155' }}>
              <h5 className="fw-bold text-white mb-0">Filters</h5>
              <button onClick={handleClearFilters} className="btn btn-link btn-sm text-danger p-0 text-decoration-none">
                Clear All
              </button>
            </div>

            <form onSubmit={handleApplyFilter}>
              {/* Keyword Search */}
              <div className="mb-3">
                <label className="form-label small fw-bold text-uppercase text-white">Search Item</label>
                <div className="input-group input-group-sm">
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Saree, Kurta..."
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                  />
                  <button className="btn btn-primary" type="submit">
                    <i className="bi bi-search"></i>
                  </button>
                </div>
              </div>

              {/* Branch (shown when multiple branches exist) */}
              {branches.length > 1 && (
                <div className="mb-3">
                  <label className="form-label small fw-bold text-uppercase text-white">Branch</label>
                  <select
                    className="form-select form-select-sm"
                    value={branchId}
                    onChange={(e) => {
                      setBranchId(e.target.value);
                      setCategory('');
                    }}
                  >
                    <option value="">All Branches</option>
                    {branches.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Category */}
              <div className="mb-3">
                <label className="form-label small fw-bold text-uppercase text-white">Category</label>
                <select
                  className="form-select form-select-sm"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c._id} value={c.slug || c._id}>
                      {c.name}{!branchId && c.branchId?.name && branches.length > 1 ? ` (${c.branchId.name})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sizes */}
              <div className="mb-3">
                <label className="form-label small fw-bold text-uppercase text-white">Size</label>
                <div className="d-flex flex-wrap gap-1">
                  {['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free Size'].map((s) => (
                    <button
                      type="button"
                      key={s}
                      onClick={() => setSize(size === s ? '' : s)}
                      className={`btn btn-sm ${size === s ? 'btn-primary' : 'btn-outline-secondary text-white'} py-0 px-2`}
                      style={{ fontSize: '0.78rem' }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Price Range */}
              <div className="mb-3">
                <label className="form-label small fw-bold text-uppercase text-white">Price Range (₹)</label>
                <div className="d-flex gap-2">
                  <input
                    type="number"
                    className="form-control form-control-sm"
                    placeholder="Min"
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                  />
                  <span className="text-muted align-self-center">-</span>
                  <input
                    type="number"
                    className="form-control form-control-sm"
                    placeholder="Max"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                  />
                </div>
              </div>

              {/* In Stock Only */}
              <div className="mb-3 form-check">
                <input
                  type="checkbox"
                  className="form-check-input"
                  id="inStockCheck"
                  checked={inStock}
                  onChange={(e) => setInStock(e.target.checked)}
                />
                <label className="form-check-label small text-white" htmlFor="inStockCheck">
                  In Stock Items Only
                </label>
              </div>

              <button type="submit" className="btn btn-primary btn-sm w-100 rounded-pill fw-semibold shadow-sm">
                Apply Filters
              </button>
            </form>
          </div>
        </div>

        {/* Products Grid */}
        <div className="col-lg-9 col-md-8">
          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" role="status"></div>
              <p className="mt-2 text-muted small">Loading apparel collection...</p>
            </div>
          ) : products.length === 0 ? (
            <div className="smp-card p-5 text-center" style={{ backgroundColor: '#1E293B', border: '1px solid #334155' }}>
              <i className="bi bi-box-seam display-4 mb-3" style={{ color: '#3b82f6' }}></i>
              <h4 className="fw-bold text-white mb-2">No Products Currently in Catalog</h4>
              <p className="small mb-4 mx-auto" style={{ color: '#B8C5D6', maxWidth: '420px' }}>
                New seasonal apparel collections are arriving soon. Store administrators can add new products in Product Management.
              </p>
              <button
                onClick={handleClearFilters}
                className="btn btn-primary rounded-pill px-4 py-2 fw-semibold"
                style={{
                  background: 'linear-gradient(135deg, #2563EB 0%, #1d4ed8 100%)',
                  border: '1px solid #60a5fa'
                }}
              >
                Reset Search Filters
              </button>
            </div>
          ) : (
            <div className="smp-product-grid smp-product-grid-catalog">
              {products.map((product) => (
                <div className="smp-product-grid-item" key={product._id}>
                  <ProductCard product={product} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Products;

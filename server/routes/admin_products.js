import express from 'express';
import { authenticateToken, requireAccess } from '../middleware/auth.js';
import productUpload from '../middleware/productUpload.js';
import fs from 'fs';

// A refused save must not leave its uploaded photos behind in uploads/products.
const removeUploads = (files) => {
  for (const f of files || []) {
    fs.unlink(f.path, () => {});
  }
};
import { verifyToken } from '../controllers/adminController.js';
import {
  listProducts,
  createProduct,
  getProductById,
  updateProduct,
  deleteProduct,
  listCategories,
  createCategory,
  updateProductStatus,
} from '../controllers/productController.js';

const router = express.Router();

/**
 * True when the request carries an admin panel token (optional auth). Any
 * admin role: product pickers on Banners/Promos/Prizes need hidden products too.
 */
function isAdminRequest(req) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  const user = token ? verifyToken(token) : null;
  return Boolean(user?.role) && user?.userType !== 'customer';
}

/**
 * GET /api/admin/products
 * List all products (public)
 */
router.get('/', async (req, res) => {
  // Public route, but an admin token unlocks hidden products (admin panel).
  const result = await listProducts({ includeHidden: isAdminRequest(req) });

  if (!result.success) {
    return res.status(500).json({ success: false, message: result.error });
  }

  res.json(result);
});

/**
 * GET /api/admin/products/:id
 * Admin token: full product details. No/customer token: the public list item
 * for that product (active products only), or 404.
 */
router.get('/:id', async (req, res) => {
  const productId = parseInt(req.params.id, 10);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(404).json({ success: false, message: 'Product not found' });
  }

  // Public (app): one item in exactly the public list shape; hidden products -> 404.
  if (!isAdminRequest(req)) {
    const list = await listProducts({ productId });
    if (!list.success) {
      return res.status(500).json({ success: false, message: list.error });
    }
    if (list.products.length === 0) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    return res.json({ success: true, product: list.products[0] });
  }

  // Admin: unchanged detail response.
  const result = await getProductById(productId);

  if (!result.success) {
    return res.status(404).json({ success: false, message: result.error });
  }

  res.json(result);
});

/**
 * POST /api/admin/products
 * Create product (admin)
 * Body expects JSON with:
 *  - name, slug, description, sku, price, sale_price, stock_quantity, status
 *  - category_ids: number[]
 *  - images: files (up to 10)
 */
router.post('/', authenticateToken, requireAccess('products'), productUpload.array('images', 10), async (req, res) => {
  try {
    const productData = req.body;
    
    // Handle uploaded images
    if (req.files && req.files.length > 0) {
      productData.image_urls = req.files.map(file => `/uploads/products/${file.filename}`);
    } else {
      productData.image_urls = [];
    }
    
    // Parse category_ids if sent as string
    if (typeof productData.category_ids === 'string') {
      productData.category_ids = JSON.parse(productData.category_ids);
    }
    
    console.log('🌐 [ROUTE] POST /products - Received data:');
    console.log('   campaign_id:', productData.campaign_id);
    console.log('   tickets_required:', productData.tickets_required);
    console.log('   countdown_start_tickets:', productData.countdown_start_tickets);
    
    const result = await createProduct(productData);

    if (!result.success) {
      removeUploads(req.files);
      return res.status(400).json({ success: false, message: result.error });
    }

    res.status(201).json(result);
  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /api/admin/products/:id
 * Update product (admin)
 */
router.put('/:id', authenticateToken, requireAccess('products'), productUpload.array('images', 10), async (req, res) => {
  try {
    const productId = parseInt(req.params.id);
    const productData = req.body;
    
    // Handle uploaded images (new images)
    if (req.files && req.files.length > 0) {
      const newImageUrls = req.files.map(file => `/uploads/products/${file.filename}`);
      
      // If there are existing images, combine them
      if (productData.existing_images) {
        const existingImages = typeof productData.existing_images === 'string' 
          ? JSON.parse(productData.existing_images) 
          : productData.existing_images;
        productData.image_urls = [...existingImages, ...newImageUrls];
      } else {
        productData.image_urls = newImageUrls;
      }
    } else if (productData.existing_images) {
      // No new images, keep existing ones
      productData.image_urls = typeof productData.existing_images === 'string'
        ? JSON.parse(productData.existing_images)
        : productData.existing_images;
    }
    
    // Parse category_ids if sent as string
    if (typeof productData.category_ids === 'string') {
      productData.category_ids = JSON.parse(productData.category_ids);
    }
    
    console.log('🌐 [ROUTE] PUT /products/:id - Received data:');
    console.log('   Product ID:', productId);
    console.log('   campaign_id:', productData.campaign_id);
    console.log('   tickets_required:', productData.tickets_required);
    console.log('   countdown_start_tickets:', productData.countdown_start_tickets);
    
    const result = await updateProduct(productId, productData);

    if (!result.success) {
      removeUploads(req.files);
      return res.status(400).json({ success: false, message: result.error });
    }

    res.json(result);
  } catch (error) {
    console.error('Error updating product:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PATCH /api/admin/products/:id/status
 * Update product status only (admin)
 */
router.patch('/:id/status', authenticateToken, requireAccess('products'), async (req, res) => {
  try {
    const productId = parseInt(req.params.id);
    const { status } = req.body;

    if (!status || !['active', 'inactive', 'draft'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    const result = await updateProductStatus(productId, status);

    if (!result.success) {
      return res.status(result.code === 'INCOMPLETE' ? 400 : 500).json({ success: false, code: result.code, message: result.error });
    }

    res.json(result);
  } catch (error) {
    console.error('Error updating product status:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * DELETE /api/admin/products/:id
 * Soft delete product (admin)
 */
router.delete('/:id', authenticateToken, requireAccess('products'), async (req, res) => {
  const productId = parseInt(req.params.id);
  const force = req.query.force === '1' || req.query.force === 'true';
  const result = await deleteProduct(productId, { force });

  if (!result.success) {
    return res.status(result.code === 'HAS_ORDERS' ? 409 : 400).json({
      success: false,
      code: result.code,
      orders_count: result.orders_count,
      tickets_count: result.tickets_count,
      message: result.error,
    });
  }

  res.json(result);
});

/**
 * GET /api/admin/products/categories
 * List categories for dropdowns
 */
router.get('/categories/list/all', authenticateToken, requireAccess('products'), async (req, res) => {
  const result = await listCategories();

  if (!result.success) {
    return res.status(500).json({ success: false, message: result.error });
  }

  res.json(result);
});

/**
 * POST /api/admin/products/categories
 * Create new category
 */
router.post('/categories', authenticateToken, requireAccess('products'), async (req, res) => {
  const result = await createCategory(req.body);

  if (!result.success) {
    return res.status(400).json({ success: false, message: result.error });
  }

  res.status(201).json(result);
});

export default router;

import express from 'express';
import { 
  adminSignIn, 
  adminSignUp, 
  getAdminByToken, 
  updateAdminInfo, 
  verifyToken, 
  listCustomersForAdmin,
  getCustomerActivity,
  CUSTOMER_STATUSES,
  getCustomerById,
  updateCustomer,
  updateCustomerStatus,
  listAdminUsers,
  updateAdminUser,
  deleteAdminUser,
  changeOwnPassword
} from '../controllers/adminController.js';
import { firebaseCustomerSignUp } from '../controllers/firebaseCustomerController.js';
import { authenticateToken, requireAdmin, requireAdminUser, requireAccess } from '../middleware/auth.js';
import customerAvatarUpload from '../middleware/customerAvatarUpload.js';
import adminAvatarUpload, { removeAdminAvatarFile } from '../middleware/adminAvatarUpload.js';
import pool from '../database/connection.js';

const router = express.Router();

/**
 * POST /api/admin/signin
 * Sign in admin user
 */
router.post('/signin', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      success: false,
      message: 'Email and password are required'
    });
  }

  const result = await adminSignIn(email, password);

  if (!result.success) {
    return res.status(401).json({
      success: false,
      message: result.error
    });
  }

  res.json(result);
});

/**
 * POST /api/admin/signup
 * Register new admin user (admin only)
 */
router.post('/signup', authenticateToken, requireAdmin, async (req, res) => {
  const result = await adminSignUp(req.body || {}, req.user);

  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: result.error
    });
  }

  res.status(201).json(result);
});

/**
 * GET /api/admin/userinfo
 * Get current admin user info
 */
router.get('/userinfo', authenticateToken, requireAdminUser, async (req, res) => {
  const user = await getAdminByToken(req.user.userId);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  res.json({
    success: true,
    user
  });
});

/**
 * GET /api/admin/customers
 * Get list of all customers (admin only)
 */
router.get('/customers', authenticateToken, requireAccess('customers'), async (req, res) => {
  const result = await listCustomersForAdmin();

  if (!result.success) {
    return res.status(500).json({
      success: false,
      message: result.error,
    });
  }

  res.json({
    success: true,
    customers: result.customers,
  });
});

/**
 * GET /api/admin/customers/:id
 * Get single customer details (admin only)
 */
router.get('/customers/:id', authenticateToken, requireAccess('customers'), async (req, res) => {
  try {
    const { id } = req.params;
    
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: 'Valid customer ID is required'
      });
    }

    const result = await getCustomerById(parseInt(id));

    if (!result.success) {
      return res.status(404).json({
        success: false,
        message: result.error
      });
    }

    // Never send the push token itself; the admin only needs to know there is one.
    const { fcm_token, ...customer } = result.customer;
    const activity = await getCustomerActivity(customer.id);
    res.json({
      success: true,
      customer: { ...customer, has_push: Boolean(fcm_token && fcm_token.trim()) },
      ...activity
    });
  } catch (error) {
    console.error('Get customer details error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching customer details'
    });
  }
});

/**
 * POST /api/admin/customers
 * Create new customer (admin only)
 * Creates Firebase user and MySQL record
 */
router.post('/customers', authenticateToken, requireAccess('customers'), async (req, res) => {
  const { email, password, first_name, last_name, phone_number, date_of_birth, gender } = req.body;

  // Basic validation
  if (!email || !password || !first_name || !last_name) {
    return res.status(400).json({
      success: false,
      message: 'Email, password, first name, and last name are required'
    });
  }

  const result = await firebaseCustomerSignUp({
    email,
    password,
    first_name,
    last_name,
    phone_number,
    date_of_birth,
    gender
  });

  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: result.error
    });
  }

  res.status(201).json({
    success: true,
    message: 'Customer created successfully',
    customer: result.user
  });
});

/**
 * PUT /api/admin/edit
 * Update admin info
 */
router.put('/edit', authenticateToken, requireAdminUser, async (req, res) => {
  const result = await updateAdminInfo(req.user.userId, req.body || {});

  if (!result.success) {
    return res.status(result.status || 400).json({
      success: false,
      message: result.error
    });
  }

  res.json(result);
});

/**
 * POST /api/admin/avatar   (multipart, field "avatar": JPG/PNG/WebP, max 3 MB)
 * DELETE /api/admin/avatar
 * The signed-in admin's own profile photo.
 */
const readOwnPhoto = async (userId) => {
  const [rows] = await pool.execute('SELECT profile_url FROM admin_users WHERE id = ?', [userId]);
  return rows[0]?.profile_url || null;
};

router.post('/avatar', authenticateToken, requireAdminUser, (req, res) => {
  adminAvatarUpload.single('avatar')(req, res, async (err) => {
    if (err) {
      const message = err.code === 'LIMIT_FILE_SIZE' ? 'The photo must be 3 MB or smaller' : err.message;
      return res.status(400).json({ success: false, message });
    }
    if (!req.file) return res.status(400).json({ success: false, message: 'Choose a photo to upload' });
    try {
      const previous = await readOwnPhoto(req.user.userId);
      const result = await updateAdminInfo(req.user.userId, { profile_url: `/uploads/admins/${req.file.filename}` });
      if (!result.success) {
        removeAdminAvatarFile(`/uploads/admins/${req.file.filename}`);
        return res.status(result.status || 400).json({ success: false, message: result.error });
      }
      removeAdminAvatarFile(previous);
      res.json({ success: true, message: 'Photo updated', user: result.user });
    } catch (error) {
      console.error('❌ [ADMIN AVATAR] upload:', error.message);
      res.status(500).json({ success: false, message: 'Server error while saving the photo' });
    }
  });
});

router.delete('/avatar', authenticateToken, requireAdminUser, async (req, res) => {
  try {
    const previous = await readOwnPhoto(req.user.userId);
    const result = await updateAdminInfo(req.user.userId, { profile_url: '' });
    if (!result.success) return res.status(result.status || 400).json({ success: false, message: result.error });
    removeAdminAvatarFile(previous);
    res.json({ success: true, message: 'Photo removed', user: result.user });
  } catch (error) {
    console.error('❌ [ADMIN AVATAR] remove:', error.message);
    res.status(500).json({ success: false, message: 'Server error while removing the photo' });
  }
});

/**
 * POST /api/admin/logout
 * Logout admin user
 */
router.post('/logout', authenticateToken, requireAdminUser, (req, res) => {
  res.json({
    success: true,
    message: 'Logged out successfully'
  });
});

/**
 * PUT /api/admin/customers/:id
 * Update customer info (admin only)
 */
router.put('/customers/:id', authenticateToken, requireAccess('customers'), async (req, res) => {
  const result = await updateCustomer(req.params.id, req.body);

  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: result.error
    });
  }

  res.json(result);
});

/**
 * PATCH /api/admin/customers/:id/status
 * Update customer status (admin only)
 */
router.patch('/customers/:id/status', authenticateToken, requireAccess('customers'), async (req, res) => {
  const { status } = req.body;
  if (!CUSTOMER_STATUSES.includes(status)) {
    return res.status(400).json({
      success: false,
      message: `Status must be one of: ${CUSTOMER_STATUSES.join(', ')}`
    });
  }
  const result = await updateCustomerStatus(req.params.id, status);

  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: result.error
    });
  }

  res.json(result);
});

/**
 * POST /api/admin/customers/:id/avatar
 * Upload/update customer profile image (admin only)
 * Body: multipart/form-data with field "avatar"
 */
router.post('/customers/:id/avatar', authenticateToken, requireAccess('customers'), customerAvatarUpload.single('avatar'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'Avatar image is required'
    });
  }

  // Build relative URL for frontend/API consumers - always use consistent format
  const relativePath = `/uploads/customers/${req.file.filename}`;

  const result = await updateCustomer(req.params.id, { profile_url: relativePath });

  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: result.error
    });
  }

  res.status(200).json({
    success: true,
    message: 'Avatar updated successfully',
    customer: result.customer
  });
});

/**
 * GET /api/admin/users
 * List admin panel users (admin only)
 */
router.get('/users', authenticateToken, requireAdmin, async (req, res) => {
  try {
    res.json(await listAdminUsers());
  } catch (error) {
    console.error('❌ [ADMIN USERS] list:', error.message);
    res.status(500).json({ success: false, message: 'Server error while listing admin users' });
  }
});

/**
 * PUT /api/admin/users/:id
 * Body: { first_name?, last_name?, email?, phone_number?, role?, status?, permissions?, password? }
 * Super admins manage everyone; admins manage managers and staff. Never your
 * own role/status/access/password; always keep one active super admin.
 */
router.put('/users/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const result = await updateAdminUser(req.params.id, req.body || {}, req.user);
    if (!result.success) {
      return res.status(result.status || 400).json({ success: false, message: result.error });
    }
    res.json({ success: true, message: 'Admin user updated', data: result.data });
  } catch (error) {
    console.error('❌ [ADMIN USERS] update:', error.message);
    res.status(500).json({ success: false, message: 'Server error while updating admin user' });
  }
});

/**
 * DELETE /api/admin/users/:id
 * Same rules as editing; never yourself or the last active super admin.
 */
router.delete('/users/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const result = await deleteAdminUser(req.params.id, req.user);
    if (!result.success) {
      return res.status(result.status || 400).json({ success: false, message: result.error });
    }
    res.json({ success: true, message: 'Admin user deleted', data: result.data });
  } catch (error) {
    console.error('❌ [ADMIN USERS] delete:', error.message);
    res.status(500).json({ success: false, message: 'Server error while deleting admin user' });
  }
});

/**
 * PUT /api/admin/password
 * Body: { current_password, new_password }  (min 8 characters)
 */
router.put('/password', authenticateToken, requireAdminUser, async (req, res) => {
  try {
    const { current_password, new_password } = req.body || {};
    const result = await changeOwnPassword(req.user.userId, current_password, new_password);
    if (!result.success) {
      return res.status(result.status || 400).json({ success: false, message: result.error });
    }
    res.json({ success: true, message: 'Password changed' });
  } catch (error) {
    console.error('❌ [ADMIN PASSWORD] change:', error.message);
    res.status(500).json({ success: false, message: 'Server error while changing password' });
  }
});

export default router;

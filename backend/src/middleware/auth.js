const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const { ROLES } = require('../utils/constants');
const { ApiError } = require('../utils/helpers');

function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role, tv: user.tokenVersion || 0 }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

async function resolveUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch (_) {
    throw new ApiError(401, 'Invalid or expired token');
  }

  // The role and status are always re-read from the database, so a disabled
  // account or a changed role takes effect immediately — the token is not trusted for that.
  const user = await User.findById(payload.sub);
  if (!user) throw new ApiError(401, 'Account no longer exists');
  if (!user.isActive) throw new ApiError(401, 'Account is disabled');
  if ((user.tokenVersion || 0) !== (payload.tv || 0)) throw new ApiError(401, 'Session expired, please sign in again');
  return user;
}

/** Requires a valid JWT. Responds 401 otherwise. */
async function authenticateToken(req, res, next) {
  try {
    const user = await resolveUser(req);
    if (!user) throw new ApiError(401, 'Authentication required');
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/** Requires one of the given roles. Responds 403 otherwise. Use after authenticateToken. */
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(new ApiError(401, 'Authentication required'));
  if (!roles.includes(req.user.role)) {
    return next(new ApiError(403, 'You do not have permission to perform this action'));
  }
  return next();
};

const requireCustomer = requireRole(ROLES.CUSTOMER);
// Ordinary Admin ONLY. Super Admin is deliberately excluded: it is read-only for store data.
const requireAdmin = requireRole(ROLES.ADMIN);
const requireSuperAdmin = requireRole(ROLES.SUPER_ADMIN);
// Shared READ access for both staff roles.
const requireStaff = requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN);

module.exports = {
  signToken,
  authenticateToken,
  requireRole,
  requireCustomer,
  requireAdmin,
  requireSuperAdmin,
  requireStaff,
};

const AdminActivity = require('../models/AdminActivity');

/**
 * Writes one entry to the admin activity log.
 * Never throws — a logging failure must not break the business operation.
 * NEVER pass passwords or other secrets in `description`.
 */
async function logActivity(actor, actionType, description, entity = {}) {
  try {
    await AdminActivity.create({
      admin: actor._id || actor,
      actionType,
      description,
      entityType: entity.type || null,
      entityId: entity.id || null,
      entityLabel: entity.label,
    });
  } catch (err) {
    console.error('[activity] failed to write log entry:', err.message);
  }
}

module.exports = { logActivity };

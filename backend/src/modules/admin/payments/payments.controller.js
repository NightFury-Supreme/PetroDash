const paymentsService = require('./payments.service');
const { writeAudit } = require('../../../middleware/audit');
const { setPrivateNoCache } = require('../../../utils/controllerHelpers');
const { isAdminRole, assertStaffCanManageTarget } = require('../../../lib/roles');
const { isValidEntityId, buildIdFilter } = require('../../../utils/publicId');
const User = require('../../../models/User');
const AppError = require('../../../utils/AppError');
const {
  paymentIdParamSchema,
  ledgerQuerySchema,
  updatePaymentSchema,
} = require('./payments.schema');

function resolveInvoiceOrigin(req) {
  const configured = String(process.env.FRONTEND_URL || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return { frontendHost: parsed.host, protocol: parsed.protocol.replace(':', '') };
      }
    } catch {
      return { frontendHost: '', protocol: req.protocol || 'https' };
    }
  }
  return { frontendHost: '', protocol: req.protocol || 'https' };
}

const getLedger = async (req, res, next) => {
  try {
    const parsed = ledgerQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid ledger query parameters', 'ERR_LEDGER_QUERY_INVALID', parsed.error.flatten());
    }
    const viewerIsAdmin = isAdminRole(req.user?.role);
    let scopedUserId = null;
    if (!viewerIsAdmin) {
      const requestedUserId = String(parsed.data.userId || '').trim();
      if (!requestedUserId || !isValidEntityId(requestedUserId, 'user')) {
        throw AppError.forbidden('Staff members must filter invoices by a user account', 'ERR_FORBIDDEN');
      }
      const targetUser = await User.findOne(buildIdFilter(requestedUserId)).select('_id publicId role').lean();
      if (!targetUser) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
      assertStaffCanManageTarget(req, targetUser);
      scopedUserId = targetUser._id;
    }
    setPrivateNoCache(res);
    const result = await paymentsService.getLedger(parsed.data, { isAdmin: viewerIsAdmin, scopedUserId });
    return res.json(result);
  } catch (error) {
    next(error);
  }
};

const updatePayment = async (req, res, next) => {
  try {
    const paramParsed = paymentIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      throw AppError.badRequest('Invalid payment ID format', 'ERR_INVALID_ID', paramParsed.error.flatten());
    }
    const parsed = updatePaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid payment payload', 'ERR_PAYMENT_VALIDATION_FAILED', parsed.error.flatten());
    }
    const { p, changes } = await paymentsService.updatePayment(paramParsed.data.id, parsed.data);
    const payId = p.publicId;
    await writeAudit(req, 'admin.payment.update', 'payment', payId, { changes });
    setPrivateNoCache(res);
    return res.json({ ok: true, payment: p });
  } catch (error) {
    next(error);
  }
};

const getInvoice = async (req, res, next) => {
  try {
    const paramParsed = paymentIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      throw AppError.badRequest('Invalid payment ID format', 'ERR_INVALID_ID', paramParsed.error.flatten());
    }
    const { frontendHost, protocol } = resolveInvoiceOrigin(req);
    const { pdfBuffer, p } = await paymentsService.getInvoice(paramParsed.data.id, frontendHost, protocol, {
      req,
      isAdmin: isAdminRole(req.user?.role),
    });
    const payId = p.publicId;

    setPrivateNoCache(res);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="invoice-${payId}.pdf"`);
    return res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
};

const refundPayment = async (req, res, next) => {
  try {
    const paramParsed = paymentIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      throw AppError.badRequest('Invalid payment ID format', 'ERR_INVALID_ID', paramParsed.error.flatten());
    }
    const { p, changes } = await paymentsService.refundPayment(paramParsed.data.id);
    const payId = p.publicId;

    await writeAudit(req, 'admin.payment.refund', 'payment', payId, {
      providerCaptureId: p.providerCaptureId,
      changes,
      targetUserId: p.userId?.publicId,
    });

    setPrivateNoCache(res);
    return res.json({ ok: true });
  } catch (error) {
    next(error);
  }
};

const voidPayment = async (req, res, next) => {
  try {
    const paramParsed = paymentIdParamSchema.safeParse(req.params);
    if (!paramParsed.success) {
      throw AppError.badRequest('Invalid payment ID format', 'ERR_INVALID_ID', paramParsed.error.flatten());
    }
    const { p, changes } = await paymentsService.voidPayment(paramParsed.data.id);
    const payId = p.publicId;

    await writeAudit(req, 'admin.payment.void', 'payment', payId, {
      changes,
      targetUserId: p.userId?.publicId,
    });

    setPrivateNoCache(res);
    return res.json({ ok: true });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getLedger,
  updatePayment,
  getInvoice,
  refundPayment,
  voidPayment,
};

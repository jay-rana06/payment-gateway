import express from 'express';
import Cart from '../models/Cart.js';
import CheckoutSession from '../models/CheckoutSession.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { getPayPalAccessToken, paypalRequest } from '../lib/paypal.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();
const CURRENCY = 'INR';
const PAYMENT_CURRENCY = 'USD';
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

router.use(protect);

router.post('/paypal/create-order', async (req, res, next) => {
  let session;
  try {
    const { paymentMethod } = req.body;
    if (!['credit_card', 'debit_card'].includes(paymentMethod)) {
      throw fail('Select a credit or debit card to continue.');
    }

    const cart = await Cart.find({ userId: req.user._id }).populate('productId');
    if (!cart.length) throw fail('Your bag is empty.');

    const products = [];
    for (const item of cart) {
      if (!item.productId || item.quantity < 1 || item.quantity > item.productId.quantity) {
        throw fail(`${item.productId?.productName || 'An item'} is out of stock. Update your bag and try again.`, 409);
      }
      products.push({
        productId: item.productId._id,
        productName: item.productId.productName,
        price: item.productId.price,
        quantity: item.quantity,
      });
    }

    const totalAmount = Number(products.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2));
    const inrPerUsd = Number(process.env.INR_PER_USD);
    if (!Number.isFinite(inrPerUsd) || inrPerUsd <= 0) {
      throw fail('PayPal checkout is not configured. Set a valid INR_PER_USD exchange rate on the server.', 503);
    }
    if (totalAmount <= 0) throw fail('Your bag total must be greater than zero to pay with PayPal.');
    const paymentAmount = Number((totalAmount / inrPerUsd).toFixed(2));
    if (paymentAmount <= 0) throw fail('The converted PayPal total must be greater than zero.');

    session = await CheckoutSession.create({
      userId: req.user._id,
      products,
      totalAmount,
      currency: CURRENCY,
      exchangeRate: inrPerUsd,
      paymentAmount,
      paymentCurrency: PAYMENT_CURRENCY,
      paymentMethod,
    });

    const accessToken = await getPayPalAccessToken();
    const paypalOrder = await paypalRequest('/v2/checkout/orders', accessToken, {
      method: 'POST',
      requestId: `create-${session._id}`,
      body: {
        intent: 'CAPTURE',
        purchase_units: [{
          reference_id: String(session._id),
          custom_id: String(session._id),
          amount: { currency_code: PAYMENT_CURRENCY, value: paymentAmount.toFixed(2) },
        }],
        application_context: {
          brand_name: 'Nova Shop',
          landing_page: 'BILLING',
          user_action: 'PAY_NOW',
          shipping_preference: 'NO_SHIPPING',
          return_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/payment/success`,
          cancel_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/cart?payment=cancelled`,
        },
      },
    });

    const approvalLink = paypalOrder.links?.find(link => ['approve', 'payer-action'].includes(link.rel));
    if (!paypalOrder.id || !approvalLink?.href) {
      throw fail('PayPal did not provide an approval link for this checkout.', 502);
    }

    session.paypalOrderId = paypalOrder.id;
    await session.save();
    res.status(201).json({ approvalUrl: approvalLink.href });
  } catch (error) {
    if (session && !session.paypalOrderId) {
      session.status = 'failed';
      await session.save();
    }
    next(error);
  }
});

async function restoreInventory(items) {
  for (const item of items) {
    const result = await Product.updateOne(
      { _id: item.productId },
      { $inc: { quantity: item.quantity } },
    );
    if (result.modifiedCount !== 1) {
      throw new Error(`Could not restore stock for ${item.productName}.`);
    }
  }
}

async function refundCapture(captureId, accessToken) {
  const refund = await paypalRequest(`/v2/payments/captures/${captureId}/refund`, accessToken, {
    method: 'POST',
    requestId: `refund-${captureId}`,
    body: {},
  });
  if (refund.status !== 'COMPLETED') {
    throw fail('PayPal has not confirmed the refund yet.', 502);
  }
  return refund;
}

async function refundAndMark(session, capture, accessToken, inventoryToRestore, reason) {
  try {
    await restoreInventory(inventoryToRestore);
  } catch (error) {
    session.status = 'refund_required';
    await session.save();
    throw fail(`Payment was received, but inventory recovery failed. Contact support with checkout ${session._id}.`, 500);
  }

  try {
    await refundCapture(capture.id, accessToken);
    session.status = 'refunded';
    await session.save();
    throw fail(reason, 409);
  } catch (error) {
    if (error.status === 409) throw error;
    session.status = 'refund_required';
    await session.save();
    throw fail(`Payment was received but could not be refunded automatically. Contact support with checkout ${session._id}.`, 502);
  }
}

router.post('/paypal/capture-order', async (req, res, next) => {
  try {
    const { paypalOrderId } = req.body;
    if (typeof paypalOrderId !== 'string' || !paypalOrderId) {
      throw fail('PayPal checkout ID is required.');
    }

    const existingOrder = await Order.findOne({ userId: req.user._id, paypalOrderId });
    if (existingOrder) {
      await Cart.deleteMany({ userId: req.user._id });
      return res.json(existingOrder);
    }

    const session = await CheckoutSession.findOne({ userId: req.user._id, paypalOrderId });
    if (!session) throw fail('This PayPal checkout does not belong to your account.', 404);
    if (session.status !== 'pending') {
      throw fail('This payment is already being processed or cannot be captured.', 409);
    }

    const accessToken = await getPayPalAccessToken();
    const approvedOrder = await paypalRequest(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`, accessToken);
    const purchaseUnit = approvedOrder.purchase_units?.[0];
    if (purchaseUnit?.custom_id !== String(session._id)) {
      throw fail('PayPal checkout details did not match this bag.', 409);
    }

    const claimedSession = await CheckoutSession.findOneAndUpdate(
      { _id: session._id, status: 'pending' },
      { $set: { status: 'capturing' } },
      { new: true },
    );
    if (!claimedSession) throw fail('This payment is already being processed.', 409);

    let capturedOrder;
    try {
      capturedOrder = approvedOrder.status === 'COMPLETED'
        ? approvedOrder
        : await paypalRequest(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, accessToken, {
          method: 'POST',
          requestId: `capture-${session._id}`,
          body: {},
        });
    } catch (error) {
      claimedSession.status = 'pending';
      await claimedSession.save();
      throw error;
    }

    const capture = capturedOrder.purchase_units?.[0]?.payments?.captures?.[0];
    const capturedAmount = capture?.amount;
    if (capturedOrder.status !== 'COMPLETED' || capture?.status !== 'COMPLETED' || !capture.id) {
      claimedSession.status = 'failed';
      await claimedSession.save();
      throw fail('PayPal did not confirm the payment.', 402);
    }
    claimedSession.paymentCaptureId = capture.id;
    await claimedSession.save();

    if (capturedAmount?.currency_code !== session.paymentCurrency
      || Number(capturedAmount.value) !== session.paymentAmount) {
      await refundAndMark(
        claimedSession,
        capture,
        accessToken,
        [],
        'The captured amount did not match the bag. The payment has been refunded.',
      );
    }

    const adjustedInventory = [];
    try {
      for (const item of session.products) {
        const result = await Product.updateOne(
          { _id: item.productId, quantity: { $gte: item.quantity } },
          { $inc: { quantity: -item.quantity } },
        );
        if (result.modifiedCount !== 1) {
          throw fail(`${item.productName} is no longer available in the requested quantity.`, 409);
        }
        adjustedInventory.push(item);
      }
    } catch (error) {
      await refundAndMark(
        claimedSession,
        capture,
        accessToken,
        adjustedInventory,
        `${error.message} Your payment has been refunded.`,
      );
    }

    let order;
    try {
      order = await Order.create({
        userId: session.userId,
        checkoutSessionId: session._id,
        paypalOrderId,
        paymentId: capture.id,
        paymentProvider: 'paypal',
        paymentMethod: session.paymentMethod,
        currency: session.currency,
        exchangeRate: session.exchangeRate,
        paymentAmount: session.paymentAmount,
        paymentCurrency: session.paymentCurrency,
        products: session.products,
        totalAmount: session.totalAmount,
        paymentStatus: 'paid',
      });
    } catch (error) {
      await refundAndMark(
        claimedSession,
        capture,
        accessToken,
        adjustedInventory,
        'Could not save your order. Your payment has been refunded.',
      );
    }

    claimedSession.status = 'paid';
    claimedSession.orderId = order._id;
    await claimedSession.save();
    await Cart.deleteMany({ userId: req.user._id });
    res.status(201).json(order);
  } catch (error) {
    next(error);
  }
});

export default router;

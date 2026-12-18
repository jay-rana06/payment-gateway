import express from 'express';
import Cart from '../models/Cart.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { protect, admin } from '../middleware/auth.js';

const router = express.Router();
router.use(protect);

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

router.post('/cod', async (req, res, next) => {
  try {
    const { checkoutKey, shippingAddress, contactPhone } = req.body;
    if (typeof checkoutKey !== 'string' || !checkoutKey || checkoutKey.length > 100) {
      return res.status(400).json({ message: 'A valid checkout key is required.' });
    }
    if (typeof shippingAddress !== 'string' || shippingAddress.trim().length < 8 || shippingAddress.length > 500) {
      return res.status(400).json({ message: 'Enter a complete delivery address.' });
    }
    if (typeof contactPhone !== 'string' || !/^[+0-9()\-\s]{7,20}$/.test(contactPhone.trim())) {
      return res.status(400).json({ message: 'Enter a valid phone number for delivery.' });
    }

    const previousOrder = await Order.findOne({ userId: req.user._id, checkoutKey });
    if (previousOrder) {
      await Cart.deleteMany({ userId: req.user._id });
      return res.json(previousOrder);
    }

    const cart = await Cart.find({ userId: req.user._id }).populate('productId');
    if (!cart.length) return res.status(400).json({ message: 'Your bag is empty.' });

    const products = [];
    for (const item of cart) {
      if (!item.productId || item.quantity < 1 || item.quantity > item.productId.quantity) {
        return res.status(409).json({
          message: `${item.productId?.productName || 'An item'} is out of stock. Update your bag and try again.`,
        });
      }
      products.push({
        productId: item.productId._id,
        productName: item.productId.productName,
        price: item.productId.price,
        quantity: item.quantity,
      });
    }

    const totalAmount = Number(products.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2));
    if (totalAmount <= 0) return res.status(400).json({ message: 'Your bag total must be greater than zero.' });

    const adjustedInventory = [];
    try {
      for (const item of products) {
        const result = await Product.updateOne(
          { _id: item.productId, quantity: { $gte: item.quantity } },
          { $inc: { quantity: -item.quantity } },
        );
        if (result.modifiedCount !== 1) {
          throw Object.assign(new Error(`${item.productName} is no longer available in the requested quantity.`), { status: 409 });
        }
        adjustedInventory.push(item);
      }
    } catch (error) {
      await restoreInventory(adjustedInventory);
      throw error;
    }

    let order;
    try {
      order = await Order.create({
        userId: req.user._id,
        checkoutKey,
        paymentProvider: 'cash_on_delivery',
        paymentMethod: 'cash_on_delivery',
        shippingAddress: shippingAddress.trim(),
        contactPhone: contactPhone.trim(),
        currency: 'INR',
        products,
        totalAmount,
        paymentStatus: 'pending',
      });
    } catch (error) {
      await restoreInventory(adjustedInventory);
      if (error.code === 11000) {
        const existingOrder = await Order.findOne({ userId: req.user._id, checkoutKey });
        if (existingOrder) {
          await Cart.deleteMany({ userId: req.user._id });
          return res.json(existingOrder);
        }
      }
      throw error;
    }

    await Cart.deleteMany({ userId: req.user._id });
    res.status(201).json(order);
  } catch (error) {
    next(error);
  }
});

router.get('/mine', async (req, res) => {
  res.json(await Order.find({ userId: req.user._id }).sort('-createdAt'));
});

router.get('/', admin, async (_, res) => {
  res.json(await Order.find().populate('userId', 'name email').sort('-createdAt'));
});

router.patch('/:id/status', admin, async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) return res.status(404).json({ message: 'Order not found.' });
  order.orderStatus = req.body.orderStatus;
  if (order.paymentProvider === 'cash_on_delivery' && order.orderStatus === 'delivered') {
    order.paymentStatus = 'paid';
  }
  await order.save();
  res.json(order);
});

export default router;

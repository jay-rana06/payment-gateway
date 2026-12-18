import mongoose from 'mongoose';

const orderSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  checkoutSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'CheckoutSession', unique: true, sparse: true },
  checkoutKey: { type: String, unique: true, sparse: true },
  paypalOrderId: { type: String, unique: true, sparse: true },
  paymentId: String,
  paymentProvider: String,
  paymentMethod: String,
  shippingAddress: String,
  contactPhone: String,
  currency: { type: String, default: 'INR' },
  exchangeRate: Number,
  paymentAmount: Number,
  paymentCurrency: { type: String, default: 'USD' },
  products: [{
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    productName: String,
    price: Number,
    quantity: Number,
  }],
  totalAmount: { type: Number, required: true },
  paymentStatus: { type: String, default: 'pending' },
  orderStatus: {
    type: String,
    default: 'placed',
    enum: ['placed', 'processing', 'shipped', 'delivered', 'cancelled'],
  },
}, { timestamps: true });

export default mongoose.model('Order', orderSchema);

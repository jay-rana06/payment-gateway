import mongoose from 'mongoose';

const checkoutSessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  paypalOrderId: { type: String, unique: true, sparse: true },
  paymentCaptureId: String,
  products: [{
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
  }],
  totalAmount: { type: Number, required: true },
  currency: { type: String, required: true, default: 'INR' },
  exchangeRate: { type: Number, required: true },
  paymentAmount: { type: Number, required: true },
  paymentCurrency: { type: String, required: true, default: 'USD' },
  paymentMethod: { type: String, enum: ['credit_card', 'debit_card'] },
  status: {
    type: String,
    enum: ['pending', 'capturing', 'paid', 'failed', 'refunded', 'refund_required'],
    default: 'pending',
  },
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
}, { timestamps: true });

export default mongoose.model('CheckoutSession', checkoutSessionSchema);

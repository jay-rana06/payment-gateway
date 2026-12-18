import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api';
import formatPrice from '../currency';
import './Cart.css';

const createCheckoutKey = () => window.crypto?.randomUUID?.()
  || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function Cart() {
  const [items, setItems] = useState([]);
  const [message, setMessage] = useState('');
  const [paying, setPaying] = useState(false);
  const [showPaymentOptions, setShowPaymentOptions] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [checkoutKey] = useState(createCheckoutKey);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const load = async () => {
    try {
      const { data } = await api.get('/cart');
      setItems(data);
    } catch {
      setMessage('Sign in to view your bag.');
    }
  };

  useEffect(() => {
    load();
    if (searchParams.get('payment') === 'cancelled') {
      setMessage('Payment was cancelled. Your bag is unchanged.');
    }
  }, []);

  const changeQuantity = async (id, quantity) => {
    try {
      await api.patch(`/cart/${id}`, { quantity: Number(quantity) });
      await load();
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not update the quantity.');
    }
  };

  const removeItem = async id => {
    try {
      await api.delete(`/cart/${id}`);
      await load();
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not remove this item.');
    }
  };

  const checkout = async () => {
    if (!paymentMethod) {
      setMessage('Choose a payment method to continue.');
      return;
    }

    setPaying(true);
    setMessage('');
    try {
      if (paymentMethod === 'cash_on_delivery') {
        if (shippingAddress.trim().length < 8) {
          throw new Error('Enter a complete delivery address.');
        }
        if (!/^[+0-9()\-\s]{7,20}$/.test(contactPhone.trim())) {
          throw new Error('Enter a valid phone number for delivery.');
        }
        await api.post('/orders/cod', { checkoutKey, shippingAddress, contactPhone });
        navigate('/orders');
      } else {
        const { data } = await api.post('/payments/paypal/create-order', { paymentMethod });
        if (!data.approvalUrl) throw new Error('PayPal did not provide an approval link.');
        window.location.assign(data.approvalUrl);
      }
    } catch (error) {
      setMessage(error.response?.data?.message || error.message || 'Could not start checkout.');
      setPaying(false);
    }
  };

  const total = items.reduce((sum, item) => sum + (item.productId?.price || 0) * item.quantity, 0);

  return (
    <section className="cart">
      <p className="eyebrow">YOUR SELECTION</p>
      <h1>Your bag</h1>
      {message && (
        <p className="error">
          {message}
          {message.includes('Sign in') && <> <Link to="/login">Sign in</Link></>}
        </p>
      )}
      {items.map(item => {
        const product = item.productId;
        return (
          <article className="cart-item" key={item._id}>
            <div className="thumb">
              {product?.image
                ? <img src={product.image} alt={product.productName} />
                : <span aria-hidden="true">✦</span>}
            </div>
            <div className="cart-details">
              {product ? (
                <>
                  <p className="eyebrow">{product.categoryId?.categoryName || 'Product'}</p>
                  <h3>{product.productName}</h3>
                  <p className="cart-description">{product.description || 'No description available.'}</p>
                  <p className="cart-unit-price">{formatPrice(product.price)} each</p>
                  <label>
                    Quantity
                    <input
                      aria-label={`Quantity of ${product.productName}`}
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={event => changeQuantity(item._id, event.target.value)}
                    />
                  </label>
                  <p className="cart-line-total">
                    Line total <strong>{formatPrice(product.price * item.quantity)}</strong>
                  </p>
                </>
              ) : <p>This product is no longer available.</p>}
            </div>
            <button className="link" onClick={() => removeItem(item._id)}>Remove</button>
          </article>
        );
      })}
      {items.length > 0 && (
        <aside className="summary">
          <span>Subtotal</span>
          <strong>{formatPrice(total)}</strong>
          <button className="button" disabled={paying} onClick={() => setShowPaymentOptions(value => !value)}>
            Buy
          </button>
          {showPaymentOptions && (
            <div className="payment-options">
              <p className="eyebrow">CHOOSE PAYMENT METHOD</p>
              <label className={paymentMethod === 'credit_card' ? 'payment-option selected' : 'payment-option'}>
                <input
                  type="radio"
                  name="payment-method"
                  value="credit_card"
                  checked={paymentMethod === 'credit_card'}
                  onChange={event => setPaymentMethod(event.target.value)}
                  disabled={paying}
                />
                <span>Credit card <small>Secure checkout by PayPal</small></span>
              </label>
              <label className={paymentMethod === 'debit_card' ? 'payment-option selected' : 'payment-option'}>
                <input
                  type="radio"
                  name="payment-method"
                  value="debit_card"
                  checked={paymentMethod === 'debit_card'}
                  onChange={event => setPaymentMethod(event.target.value)}
                  disabled={paying}
                />
                <span>Debit card <small>Secure checkout by PayPal</small></span>
              </label>
              <label className={paymentMethod === 'cash_on_delivery' ? 'payment-option selected' : 'payment-option'}>
                <input
                  type="radio"
                  name="payment-method"
                  value="cash_on_delivery"
                  checked={paymentMethod === 'cash_on_delivery'}
                  onChange={event => setPaymentMethod(event.target.value)}
                  disabled={paying}
                />
                <span>Cash on delivery <small>Pay when your order arrives</small></span>
              </label>
              {paymentMethod === 'cash_on_delivery' && (
                <div className="delivery-fields">
                  <label>
                    Delivery address
                    <textarea
                      required
                      maxLength="500"
                      value={shippingAddress}
                      onChange={event => setShippingAddress(event.target.value)}
                      placeholder="Street, city, state, postal code"
                    />
                  </label>
                  <label>
                    Phone number
                    <input
                      required
                      type="tel"
                      value={contactPhone}
                      onChange={event => setContactPhone(event.target.value)}
                      placeholder="Phone number for delivery"
                    />
                  </label>
                </div>
              )}
              {paymentMethod !== 'cash_on_delivery' && (
                <p className="payment-note">Enter card details on PayPal’s secure checkout page. Card availability depends on your PayPal account.</p>
              )}
              <button className="button" disabled={paying || !paymentMethod} onClick={checkout}>
                {paying
                  ? paymentMethod === 'cash_on_delivery' ? 'Placing order…' : 'Redirecting to PayPal…'
                  : paymentMethod === 'cash_on_delivery' ? 'Place COD order' : 'Continue to card payment'}
              </button>
            </div>
          )}
        </aside>
      )}
      {!items.length && !message && (
        <p>Your bag is waiting for something special. <Link to="/">Continue shopping</Link></p>
      )}
    </section>
  );
}

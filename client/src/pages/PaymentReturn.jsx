import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api';

export default function PaymentReturn() {
  const [searchParams] = useSearchParams();
  const nav = useNavigate();
  const started = useRef(false);
  const [error, setError] = useState('');
  const paypalOrderId = searchParams.get('token');

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!paypalOrderId) {
      setError('PayPal did not return a checkout ID.');
      return;
    }

    api.post('/payments/paypal/capture-order', { paypalOrderId })
      .then(() => nav('/orders', { replace: true }))
      .catch(e => setError(e.response?.data?.message || 'Could not confirm your PayPal payment.'));
  }, [paypalOrderId, nav]);

  return (
    <section className="payment-return">
      <p className="eyebrow">PAYPAL CHECKOUT</p>
      <h1>{error ? 'Payment not confirmed' : 'Confirming your payment…'}</h1>
      {error && <p className="error">{error}</p>}
      {error && <p><Link to="/cart">Return to your bag</Link></p>}
    </section>
  );
}

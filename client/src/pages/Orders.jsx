import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import formatPrice, { formatUsd } from '../currency';

function paymentLabel(order) {
  if (order.paymentProvider === 'cash_on_delivery') {
    return `Cash on delivery · Payment ${order.paymentStatus || 'pending'}`;
  }
  if (order.paymentMethod && order.paymentAmount) {
    return `${order.paymentMethod.replace('_', ' ')} · ${formatUsd(order.paymentAmount)}`;
  }
  return `Payment ${order.paymentStatus || 'pending'}`;
}

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/orders/mine')
      .then(response => setOrders(response.data))
      .catch(() => setError('Please sign in to see your orders.'));
  }, []);

  return (
    <section className="orders">
      <p className="eyebrow">PURCHASE HISTORY</p>
      <h1>Your orders</h1>
      {error && <p className="error">{error} <Link to="/login">Sign in</Link></p>}
      {orders.map(order => (
        <article key={order._id} className="order">
          <div>
            <strong>Order #{order._id.slice(-6).toUpperCase()}</strong>
            <p>{new Date(order.createdAt).toLocaleDateString()} · {order.products.length} item(s) · {paymentLabel(order)}</p>
            {order.shippingAddress && <p>Deliver to: {order.shippingAddress} · {order.contactPhone}</p>}
          </div>
          <span>{order.orderStatus}</span>
          <strong>{formatPrice(order.totalAmount)}</strong>
        </article>
      ))}
      {!orders.length && !error && <p>No orders yet.</p>}
    </section>
  );
}

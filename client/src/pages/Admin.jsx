import { useEffect, useState } from 'react';
import api from '../api';
import formatPrice, { formatUsd } from '../currency';

const empty = {
  productName: '',
  description: '',
  price: '',
  quantity: '',
  categoryId: '',
  image: '',
};

export default function Admin() {
  const [tab, setTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [orders, setOrders] = useState([]);
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [category, setCategory] = useState({ categoryName: '', description: '' });
  const [message, setMessage] = useState('');

  const load = async () => {
    try {
      const [productResponse, categoryResponse, orderResponse, userResponse] = await Promise.all([
        api.get('/products'),
        api.get('/categories'),
        api.get('/orders'),
        api.get('/users'),
      ]);
      setProducts(productResponse.data);
      setCategories(categoryResponse.data);
      setOrders(orderResponse.data);
      setUsers(userResponse.data);
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not load admin data. Sign in as an administrator.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveProduct = async event => {
    event.preventDefault();
    try {
      const body = { ...form, price: Number(form.price), quantity: Number(form.quantity) };
      if (editing) await api.put(`/products/${editing}`, body);
      else await api.post('/products', body);
      setForm(empty);
      setEditing(null);
      setMessage('Product saved.');
      load();
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to save product.');
    }
  };

  const edit = product => {
    setEditing(product._id);
    setForm({
      productName: product.productName,
      description: product.description || '',
      price: product.price,
      quantity: product.quantity,
      categoryId: product.categoryId?._id || product.categoryId,
      image: product.image || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = async id => {
    if (!window.confirm('Delete this product?')) return;
    await api.delete(`/products/${id}`);
    load();
  };

  const saveCategory = async event => {
    event.preventDefault();
    try {
      await api.post('/categories', category);
      setCategory({ categoryName: '', description: '' });
      setMessage('Category added.');
      load();
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to add category.');
    }
  };

  const updateStatus = async (id, orderStatus) => {
    await api.patch(`/orders/${id}/status`, { orderStatus });
    load();
  };

  return (
    <section className="admin">
      <p className="eyebrow">STORE CONTROL</p>
      <h1>Admin dashboard</h1>
      {message && <p className="error">{message}</p>}
      <div className="tabs">
        {['products', 'categories', 'orders', 'users'].map(name => (
          <button key={name} className={tab === name ? 'active' : ''} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </div>

      {tab === 'products' && (
        <>
          <form className="admin-form" onSubmit={saveProduct}>
            <h2>{editing ? 'Edit product' : 'Add product'}</h2>
            <input placeholder="Product name" required value={form.productName} onChange={event => setForm({ ...form, productName: event.target.value })} />
            <select required value={form.categoryId} onChange={event => setForm({ ...form, categoryId: event.target.value })}>
              <option value="">Select category</option>
              {categories.map(item => <option value={item._id} key={item._id}>{item.categoryName}</option>)}
            </select>
            <input type="number" min="0" step=".01" placeholder="Price (INR)" required value={form.price} onChange={event => setForm({ ...form, price: event.target.value })} />
            <input type="number" min="0" placeholder="Stock quantity" required value={form.quantity} onChange={event => setForm({ ...form, quantity: event.target.value })} />
            <input placeholder="Image URL (optional)" value={form.image} onChange={event => setForm({ ...form, image: event.target.value })} />
            <textarea placeholder="Description" value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} />
            <button className="button">{editing ? 'Update product' : 'Add product'}</button>
            {editing && <button type="button" className="link" onClick={() => { setEditing(null); setForm(empty); }}>Cancel edit</button>}
          </form>
          <div className="admin-list">
            {products.map(product => (
              <article key={product._id}>
                <div><strong>{product.productName}</strong><p>{product.categoryId?.categoryName} · {formatPrice(product.price)} · {product.quantity} in stock</p></div>
                <button className="link" onClick={() => edit(product)}>Edit</button>
                <button className="danger" onClick={() => remove(product._id)}>Delete</button>
              </article>
            ))}
          </div>
        </>
      )}

      {tab === 'categories' && (
        <>
          <form className="admin-form category-form" onSubmit={saveCategory}>
            <h2>Add category</h2>
            <input placeholder="Category name" required value={category.categoryName} onChange={event => setCategory({ ...category, categoryName: event.target.value })} />
            <input placeholder="Description" value={category.description} onChange={event => setCategory({ ...category, description: event.target.value })} />
            <button className="button">Add category</button>
          </form>
          <div className="admin-list">{categories.map(item => <article key={item._id}><div><strong>{item.categoryName}</strong><p>{item.description}</p></div></article>)}</div>
        </>
      )}

      {tab === 'orders' && (
        <div className="admin-list">
          {orders.map(order => (
            <article key={order._id}>
              <div>
                <strong>#{order._id.slice(-6).toUpperCase()} · {formatPrice(order.totalAmount)}</strong>
                <p>{order.userId?.name} ({order.userId?.email}) · {new Date(order.createdAt).toLocaleDateString()} · {order.paymentProvider === 'cash_on_delivery' ? `Cash on delivery · Payment ${order.paymentStatus}` : `${order.paymentMethod?.replace('_', ' ') || `Payment ${order.paymentStatus}`} · ${order.paymentAmount ? formatUsd(order.paymentAmount) : ''}`}</p>
                {order.shippingAddress && <p>Deliver to: {order.shippingAddress} · {order.contactPhone}</p>}
              </div>
              <select value={order.orderStatus} onChange={event => updateStatus(order._id, event.target.value)}>
                {['placed', 'processing', 'shipped', 'delivered', 'cancelled'].map(status => <option key={status}>{status}</option>)}
              </select>
            </article>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <div className="admin-list">
          {users.map(user => <article key={user._id}><div><strong>{user.name}</strong><p>{user.email} · {user.role} · joined {new Date(user.createdAt).toLocaleDateString()}</p></div></article>)}
        </div>
      )}
    </section>
  );
}

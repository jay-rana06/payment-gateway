import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { connectDB } from './config/db.js';
import auth from './routes/auth.js';
import products from './routes/products.js';
import categories from './routes/categories.js';
import cart from './routes/cart.js';
import orders from './routes/orders.js';
import payments from './routes/payments.js';
import users from './routes/users.js';

const app = express();
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));
app.get('/api/health', (_, res) => res.json({ status: 'ok' }));
app.use('/api/auth', auth);
app.use('/api/products', products);
app.use('/api/categories', categories);
app.use('/api/cart', cart);
app.use('/api/orders', orders);
app.use('/api/payments', payments);
app.use('/api/users', users);
app.use((err, _, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.status || 500).json({ message: err.message || 'Server error' });
});

connectDB()
  .then(() => app.listen(process.env.PORT || 5000, () => console.log('API running')))
  .catch(error => {
    console.error(error.message);
    process.exit(1);
  });

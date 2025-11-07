const http = require('http');
require('dotenv').config();
require('express-async-errors');
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const { Server } = require('socket.io');
const connectDB = require('./config/db');
const productRoutes = require('./routes/productRoutes');
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const userOrderRoutes = require('./routes/userOrder');
const partnerOrderRoutes = require('./routes/partnerOrders');

const partnerRoutes = require('./routes/partner');
const orderRoutes = require('./routes/order');
const paymentRoutes = require('./routes/payment');

const app = express();

// ✅ Enable CORS only for localhost:3000
app.use(cors({
  origin: 'http://localhost:3000',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  credentials: true // optional, if you send cookies or auth headers
}));

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

app.use('/auth', authRoutes);
app.use('/user', userRoutes);
app.use('/user/orders', userOrderRoutes);
app.use('/partner', partnerRoutes);
app.use('/orders', orderRoutes);
app.use('/payments', paymentRoutes);
app.use('/partner/orders', partnerOrderRoutes);
app.use('/', productRoutes);

// ✅ Centralized error handling
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({
    ok: false,
    message: 'Internal server error',
    error: err.message
  });
});

const server = http.createServer(app);

// ✅ Configure Socket.IO CORS for same origin
const io = new Server(server, {
  cors: {
    origin: 'http://localhost:3000',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true
  }
});

app.set('io', io);

// ✅ Socket.IO connection handling
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('orders:subscribe', (room) => {
    if (room && typeof room === 'string') socket.join(room);
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 4000;

connectDB(process.env.MONGO_URI)
  .then(() => {
    server.listen(PORT, () => console.log(`✅ Server started on port ${PORT}`));
  })
  .catch((err) => {
    console.error('❌ DB connect error:', err);
  });

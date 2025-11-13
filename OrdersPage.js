"use client";
import React, { useEffect, useState } from "react";
import io from "socket.io-client";
import {
  Package,
  MapPin,
  CreditCard,
  Truck,
  Loader2,
  RefreshCcw,
  Wifi,
} from "lucide-react";

export default function OrdersList() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [socket, setSocket] = useState(null);

  const API_URL = "http://localhost:4000";

  // ✅ Fetch orders with socketId to join the correct room
  const fetchOrders = async (socketId = null) => {
    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem("token");
      if (!token) {
        setError("No token found in localStorage!");
        setLoading(false);
        return;
      }

      const url = socketId
        ? `${API_URL}/partner/orders?socketId=${socketId}`
        : `${API_URL}/partner/orders`;

      const res = await fetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();

      if (res.ok && data.ok) {
        setOrders(data.orders);
      } else {
        setError(data.message || "Failed to fetch orders");
      }
    } catch (err) {
      console.error("Fetch error:", err);
      setError("Network error");
    } finally {
      setLoading(false);
    }
  };

  // ✅ Setup socket.io
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setError("No token found in localStorage!");
      return;
    }

    const s = io(API_URL, {
      auth: { token },
      transports: ["websocket"],
    });

    setSocket(s);

    s.on("connect", () => {
      console.log("✅ Connected to socket.io", s.id);
      setSocketConnected(true);

      // 🟢 Fetch orders now, passing socketId to join correct room
      fetchOrders(s.id);
    });

    s.on("disconnect", () => {
      console.log("❌ Disconnected from socket.io");
      setSocketConnected(false);
    });

    // ✅ Listen for new order
    s.on("orders:new", (newOrder) => {
      console.log("📦 New Order Received:", newOrder);
      setOrders((prev) => {
        const exists = prev.some((o) => o._id === newOrder._id);
        return exists ? prev : [newOrder, ...prev];
      });
    });

    // ✅ Listen for order status update
    s.on("orders:status", (update) => {
      console.log("🔄 Order Updated:", update);
      setOrders((prev) =>
        prev.map((order) =>
          order.orderId === update.orderId
            ? { ...order, status: update.status }
            : order
        )
      );
    });

    // ✅ Listen for payment status update
    s.on("orders:payment-status", (update) => {
      console.log("💳 Payment Status Updated:", update);
      setOrders((prev) =>
        prev.map((order) =>
          order.orderId === update.orderId
            ? { ...order, payment: { ...order.payment, status: update.paymentStatus } }
            : order
        )
      );
    });

    // ✅ Optional: handle orders:init
    s.on("orders:init", (orders) => {
      console.log("📋 Initial orders received:", orders);
      setOrders(orders);
    });

    return () => {
      s.disconnect();
    };
  }, []);

  // Manual refresh button
  const handleManualRefresh = () => {
    if (socket?.id) {
      fetchOrders(socket.id);
    } else {
      fetchOrders();
    }
  };

  // Update payment status
  const updatePaymentStatus = async (orderId, paymentStatus) => {
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_URL}/partner/orders/${orderId}/payment-status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ paymentStatus }),
      });
      const data = await res.json();
      if (!data.ok) {
        alert(data.message || "Failed to update payment status");
      }
    } catch (err) {
      console.error("Update payment status error:", err);
      alert("Network error");
    }
  };

  // Render payment status update buttons
  const renderPaymentStatusButtons = (order) => {
    if (['cod', 'online'].includes(order.payment.method) && order.payment.status === 'Pending') {
      return (
        <div className="flex gap-2 mt-2">
          <button
            onClick={() => updatePaymentStatus(order.orderId, 'Done')}
            className="bg-green-600 text-white px-3 py-1 rounded-md text-xs hover:bg-green-700 transition-all"
          >
            Mark as Done
          </button>
          <button
            onClick={() => updatePaymentStatus(order.orderId, 'Pending')}
            className="bg-yellow-600 text-white px-3 py-1 rounded-md text-xs hover:bg-yellow-700 transition-all"
          >
            Keep Pending
          </button>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="min-h-screen bg-gray-100 p-6">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">🧾 My Orders</h1>
        <div className="flex items-center gap-3">
          <div
            className={`flex items-center gap-1 text-sm ${
              socketConnected ? "text-green-600" : "text-red-500"
            }`}
          >
            <Wifi className="w-4 h-4" />
            {socketConnected ? "Live" : "Offline"}
          </div>
          <button
            onClick={handleManualRefresh}
            className="flex items-center gap-2 bg-blue-600 text-white px-3 py-2 rounded-md text-sm hover:bg-blue-700 transition-all"
          >
            <RefreshCcw className="w-4 h-4" /> Refresh
          </button>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex justify-center items-center h-64">
          <Loader2 className="w-10 h-10 animate-spin text-gray-600" />
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="text-center text-red-600 font-medium">{error}</div>
      )}

      {/* Orders */}
      {!loading && !error && (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {orders.length === 0 ? (
            <p className="text-gray-600 text-center col-span-full">
              No orders found.
            </p>
          ) : (
            orders.map((order) => (
              <div
                key={order._id}
                className="bg-white rounded-xl shadow-md p-5 border border-gray-200 hover:shadow-lg transition-all"
              >
                {/* Header */}
                <div className="flex justify-between items-center mb-3">
                  <h2 className="font-semibold text-gray-800 text-sm">
                    Order ID: {order.orderId}
                  </h2>
                  <span
                    className={`text-xs px-2 py-1 rounded-full font-medium ${
                      order.status === "Pending"
                        ? "bg-yellow-100 text-yellow-700"
                        : order.status === "Delivered"
                        ? "bg-green-100 text-green-700"
                        : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {order.status}
                  </span>
                </div>

                {/* Items */}
                <div className="mb-3">
                  <div className="flex items-center gap-2 mb-1 text-gray-700">
                    <Package className="w-4 h-4" />
                    <span className="font-medium text-sm">Items</span>
                  </div>
                  <ul className="text-sm pl-6 space-y-1 text-gray-600">
                    {order.items.map((item, i) => (
                      <li key={i} className="flex justify-between">
                        <span>{item.name}</span>
                        <span>₹{item.finalPrice}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Pricing */}
                <div className="border-t pt-2 text-sm text-gray-700 mb-3">
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span>₹{order.pricing.subtotal}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Delivery Fee:</span>
                    <span>₹{order.pricing.deliveryFee}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-gray-900">
                    <span>Total:</span>
                    <span>₹{order.pricing.grandTotal}</span>
                  </div>
                </div>

                {/* Address */}
                <div className="border-t pt-2 mb-3">
                  <div className="flex items-center gap-2 text-gray-700">
                    <MapPin className="w-4 h-4" />
                    <span className="font-medium text-sm">Address</span>
                  </div>
                  <p className="text-sm text-gray-600 pl-6">
                    {order.address.label} — {order.address.houseNo},{" "}
                    {order.address.street}, {order.address.city},{" "}
                    {order.address.state} ({order.address.pincode})
                  </p>
                </div>

                {/* Payment */}
                <div className="border-t pt-2 mb-3">
                  <div className="flex items-center gap-2 text-gray-700">
                    <CreditCard className="w-4 h-4" />
                    <span className="font-medium text-sm">Payment</span>
                  </div>
                  <p className="text-sm text-gray-600 pl-6">
                    Method: {order.payment.method}
                  </p>
                  <p className="text-sm text-gray-600 pl-6">
                    Status: {order.payment.status}
                  </p>
                  {renderPaymentStatusButtons(order)}
                </div>

                {/* Delivery */}
                <div className="border-t pt-2">
                  <div className="flex items-center gap-2 text-gray-700">
                    <Truck className="w-4 h-4" />
                    <span className="font-medium text-sm">Delivery</span>
                  </div>
                  <p className="text-sm text-gray-600 pl-6">
                    Type: {order.delivery.type}
                  </p>
                  <p className="text-sm text-gray-600 pl-6">
                    ETA:{" "}
                    {new Date(order.delivery.expectedTime).toLocaleString()}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
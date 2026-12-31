import React, { useEffect, useRef, useState, useContext } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CartContext } from "../../context/Cartcontext";
import { getOrderById } from "../../api";
import Navbar from "../../component/Navbar";
import SubNavbar from "../../component/Subnavbar";
import CartPopup from "../../component/Cartpopup";
import SearchOverlay from "../../component/Searchoverlay";
import Footer from "../../component/Footer";
import { useProducts } from "../../context/ProductContext";
import "./CheckoutSuccess.css";

export default function CheckoutSuccess() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { products } = useProducts();
  const { clearCart } = useContext(CartContext);
  const orderId = searchParams.get("orderId");
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const clearCartRef = useRef(clearCart);

  useEffect(() => {
    if (!orderId) {
      navigate("/home");
      return;
    }

    // Fetch order details
    const fetchOrder = async () => {
      try {
        const token = localStorage.getItem("token");
        const data = await getOrderById(token, orderId);

        if (data.order) {
          setOrder({
            ...data.order,
            shipping_address: data.order.shippingAddress || data.order.shipping_address || null,
          });

          if (data.order.payment_status === "paid") {
            clearCartRef.current();
          }
        }
      } catch (error) {
        console.error("Error fetching order:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchOrder();
  }, [orderId, navigate]);

  if (loading) {
    return (
      <>
        <Navbar />
        <SubNavbar />
        <div className="checkout-success-container">
          <div className="checkout-success-content">
            <h1 role="status">Loading your order...</h1>
          </div>
        </div>
      </>
    );
  }

  const isPaid = order?.payment_status === "paid";
  const heading = isPaid
    ? "Thank you, your order is placed"
    : order?.payment_status === "failed"
      ? "Your payment did not go through"
      : order
        ? "We’re confirming your payment"
        : "We couldn’t load this order";

  return (
    <>
      <Navbar />
      <SubNavbar />
      <CartPopup />
      <SearchOverlay products={products} />
      <div className="checkout-success-container">
        <div className="checkout-success-photo" aria-hidden="true" />
        <div className="checkout-success-content">
          {isPaid ? <div className="success-icon" aria-hidden="true">✓</div> : null}
          <h1>{heading}</h1>
          {order ? (
            <>
              <p className="order-id">Order ID: #{order.id}</p>
              <p className="order-status">Payment: {order.payment_status}</p>
              <p className="order-status">Fulfillment: {order.fulfillment_status}</p>
              <p className="order-total">
                Total: ₹{(Number.parseFloat(order.total) || 0).toFixed(2)}
              </p>
              {order.shipping_address && (
                <div className="order-shipping">
                  <h2>Shipping to</h2>
                  <p>{order.shipping_address.fullName}</p>
                  <p>
                    {order.shipping_address.address}, {order.shipping_address.city},{" "}
                    {order.shipping_address.state} - {order.shipping_address.zipCode}
                  </p>
                  <p>{order.shipping_address.country}</p>
                  <p>Contact: {order.shipping_address.mobileNumber}</p>
                </div>
              )}
            </>
          ) : (
            <p className="order-status">Check your order history, or write to support@flawlez.com if you were charged.</p>
          )}
          <div className="success-actions">
            <button onClick={() => navigate("/home")} className="continue-shopping-btn">
              Continue Shopping
            </button>
            <button onClick={() => navigate("/account")} className="view-orders-btn">
              View my orders
            </button>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}

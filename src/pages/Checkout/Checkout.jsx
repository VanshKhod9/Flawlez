import React, { useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CartContext } from "../../context/Cartcontext";
import {
  createCheckoutSession,
  getAccount,
  recordPaymentFailure,
  validateCoupon,
  verifyPayment,
} from "../../api";
import Navbar from "../../component/Navbar";
import SubNavbar from "../../component/Subnavbar";
import CartPopup from "../../component/Cartpopup";
import SearchOverlay from "../../component/Searchoverlay";
import Footer from "../../component/Footer";
import { useProducts } from "../../context/ProductContext";
import "./Checkout.css";

const FRONTEND_RAZORPAY_KEY_ID = import.meta.env.VITE_RAZORPAY_KEY_ID || "";
const FALLBACK_CART_IMAGE = "/logo-mark.png";

// The server looks up names, prices and photos itself, so only the choices are sent.
const toOrderLines = (cart) =>
  cart.map(({ id, productId, slug, name, quantity, selectedGrind }) => ({
    id,
    productId,
    slug,
    name,
    quantity,
    selectedGrind,
  }));

// Orders keep the street address as one line, so include the flat or floor from line 2.
const toStreetAddress = ({ line1, line2 }) =>
  [line1, line2].map((line) => String(line || "").trim()).filter(Boolean).join(", ");

export default function Checkout() {
  const { cart, isLoggedIn } = useContext(CartContext);
  const navigate = useNavigate();
  const { products } = useProducts();
  const [loading, setLoading] = useState(false);
  const [isRazorpayReady, setIsRazorpayReady] = useState(false);
  const [gatewayMessage, setGatewayMessage] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutMessage, setCheckoutMessage] = useState("");
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [couponCode, setCouponCode] = useState("");
  const [couponDetails, setCouponDetails] = useState(null);
  const [couponMessage, setCouponMessage] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    mobileNumber: "",
    address: "",
    city: "",
    state: "",
    zipCode: "",
    country: "India",
  });

  const getOrderItemImage = (item) => {
    const image = typeof item?.image === "string" ? item.image.trim() : "";
    return image || FALLBACK_CART_IMAGE;
  };

  useEffect(() => {
    if (!isLoggedIn) {
      navigate("/login");
      return;
    }

    if (cart.length === 0) {
      navigate("/home");
      return;
    }

    const loadAddresses = async () => {
      try {
        const token = localStorage.getItem("token");
        if (!token) return;

        const accountData = await getAccount(token);
        const accountEmail = accountData.user?.email || "";

        setFormData((current) => ({
          ...current,
          email: current.email || accountEmail,
        }));

        if (accountData.addresses?.length) {
          const firstAddress = accountData.addresses[0];
          setSavedAddresses(accountData.addresses);
          setSelectedAddressId(firstAddress.id);
          setFormData({
            fullName: firstAddress.full_name || "",
            email: accountEmail,
            mobileNumber: firstAddress.phone || "",
            address: toStreetAddress(firstAddress),
            city: firstAddress.city || "",
            state: firstAddress.state || "",
            zipCode: firstAddress.postal_code || "",
            country: firstAddress.country || "India",
          });
        }
      } catch (error) {
        setCheckoutError(error.message || "Unable to load saved addresses.");
      }
    };

    loadAddresses();
  }, [cart.length, isLoggedIn, navigate]);

  useEffect(() => {
    if (window.Razorpay) {
      setIsRazorpayReady(true);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => {
      setIsRazorpayReady(true);
      setGatewayMessage("");
    };
    script.onerror = () => {
      setGatewayMessage("Payment gateway failed to load. Refresh and try again.");
    };
    document.body.appendChild(script);

    return () => {
      if (script.parentNode) {
        script.parentNode.removeChild(script);
      }
    };
  }, []);

  const parsePrice = (value) => {
    const numericPrice = parseFloat(String(value).replace(/[^0-9.]/g, ""));
    return Number.isNaN(numericPrice) ? 0 : numericPrice;
  };

  const subtotal = useMemo(
    () =>
      cart.reduce((total, item) => {
        const price = parsePrice(item.price);
        return total + price * Number(item.quantity || 1);
      }, 0),
    [cart]
  );

  // Changing the cart changes the discount, so the coupon has to be applied again.
  useEffect(() => {
    setCouponDetails(null);
    setCouponMessage("");
  }, [subtotal]);

  const discountAmount = couponDetails?.pricing?.discountAmount || 0;
  const total = Math.max(0, (couponDetails?.pricing?.total ?? subtotal));

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const handleAddressSelect = (address) => {
    setSelectedAddressId(address.id);
    setFormData((current) => ({
      ...current,
      fullName: address.full_name || "",
      mobileNumber: address.phone || "",
      address: toStreetAddress(address),
      city: address.city || "",
      state: address.state || "",
      zipCode: address.postal_code || "",
      country: address.country || "India",
    }));
  };

  const handleApplyCoupon = async () => {
    setCouponMessage("");
    setCheckoutError("");

    if (!couponCode.trim()) {
      setCouponDetails(null);
      return;
    }

    setCouponLoading(true);
    try {
      const token = localStorage.getItem("token");
      const response = await validateCoupon(token, {
        couponCode,
        cart: toOrderLines(cart),
      });

      setCouponDetails(response);
      setCouponCode(response.coupon.code);
      setCouponMessage(
        `Coupon ${response.coupon.code} applied. You saved ₹${response.coupon.discountAmount.toFixed(2)}.`
      );
    } catch (error) {
      setCouponDetails(null);
      setCouponMessage(error.message || "Coupon could not be applied.");
    } finally {
      setCouponLoading(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setCheckoutError("");
    setCheckoutMessage("");

    try {
      const token = localStorage.getItem("token");
      const checkoutData = {
        ...formData,
        cart: toOrderLines(cart),
        couponCode: couponCode.trim() || undefined,
      };

      const response = await createCheckoutSession(token, checkoutData);

      if (!isRazorpayReady) {
        throw new Error(gatewayMessage || "Payment gateway is still loading. Please try again.");
      }

      const razorpayKey = response.keyId || FRONTEND_RAZORPAY_KEY_ID;
      if (!razorpayKey) {
        throw new Error("Razorpay key is missing. Add VITE_RAZORPAY_KEY_ID or configure the backend key.");
      }

      const options = {
        key: razorpayKey,
        amount: response.amount || response.razorpayOrder.amount,
        currency: response.currency || response.razorpayOrder.currency,
        name: "Flawlez Coffee",
        description: `Order #${response.orderId}`,
        order_id: response.order_id || response.razorpayOrder.id,
        prefill: {
          name: formData.fullName,
          email: formData.email,
          contact: formData.mobileNumber,
        },
        notes: {
          address: `${formData.address}, ${formData.city}, ${formData.state}`,
        },
        theme: {
          color: "#6b3f29",
        },
        handler: async (paymentResponse) => {
          try {
            const verification = await verifyPayment(token, {
              orderId: response.orderId,
              ...paymentResponse,
            });

            if (verification.success) {
              navigate(`/checkout-success?orderId=${response.orderId}`);
              return;
            }

            setCheckoutError(verification.message || "Payment verification failed.");
          } catch (verificationError) {
            setCheckoutError(verificationError.message || "Payment verification failed.");
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: async () => {
            setLoading(false);
            setCheckoutMessage("Payment was not completed. Your cart is still here whenever you’re ready.");
            await recordPaymentFailure(token, {
              orderId: response.orderId,
              reason: "Customer closed Razorpay before completing payment.",
            }).catch((error) => console.error("Could not record the closed payment:", error));
          },
        },
      };

      const razorpayInstance = new window.Razorpay(options);

      razorpayInstance.on("payment.failed", async (paymentError) => {
        setCheckoutError(paymentError.error?.description || "Payment failed. Please try again.");
        setLoading(false);
        await recordPaymentFailure(token, {
          orderId: response.orderId,
          reason: paymentError.error?.description || "Payment failed",
        }).catch((error) => console.error("Could not record the failed payment:", error));
      });

      razorpayInstance.open();
      setCheckoutMessage("Opening secure payment...");
    } catch (error) {
      setCheckoutError(error.message || "Unable to start checkout.");
      setLoading(false);
    }
  };

  if (cart.length === 0) {
    return null;
  }

  return (
    <>
      <Navbar />
      <SubNavbar />
      <CartPopup />
      <SearchOverlay products={products} />
      <div className="checkout-container">
        <div className="checkout-wrapper">
          <div className="checkout-form-section">
            <h1>Where should we send it?</h1>

            {savedAddresses.length > 0 ? (
              <div className="saved-addresses-section">
                <h2>Use a saved address</h2>
                <div className="address-selector">
                  {savedAddresses.map((address) => (
                    <button
                      key={address.id}
                      type="button"
                      className={`address-option ${selectedAddressId === address.id ? "selected" : ""}`}
                      aria-pressed={selectedAddressId === address.id}
                      onClick={() => handleAddressSelect(address)}
                    >
                      <strong>{address.label || "Default"}</strong>
                      <span>
                        {toStreetAddress(address)}, {address.city}, {address.state}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="checkout-form">
              <h2>Delivery details</h2>
              <div className="form-group">
                <label htmlFor="checkout-fullName">Full Name *</label>
                <input type="text" id="checkout-fullName" name="fullName" autoComplete="name" value={formData.fullName} onChange={handleInputChange} required />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="checkout-email">Email Address *</label>
                  <input type="email" id="checkout-email" name="email" autoComplete="email" value={formData.email} onChange={handleInputChange} required />
                </div>
                <div className="form-group">
                  <label htmlFor="checkout-mobileNumber">Mobile Number *</label>
                  <input
                    type="tel"
                    id="checkout-mobileNumber" name="mobileNumber" autoComplete="tel"
                    value={formData.mobileNumber}
                    onChange={handleInputChange}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="checkout-address">Address *</label>
                <input type="text" id="checkout-address" name="address" autoComplete="street-address" value={formData.address} onChange={handleInputChange} required />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="checkout-city">City *</label>
                  <input type="text" id="checkout-city" name="city" autoComplete="address-level2" value={formData.city} onChange={handleInputChange} required />
                </div>
                <div className="form-group">
                  <label htmlFor="checkout-state">State *</label>
                  <input type="text" id="checkout-state" name="state" autoComplete="address-level1" value={formData.state} onChange={handleInputChange} required />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="checkout-zipCode">PIN Code *</label>
                  <input type="text" id="checkout-zipCode" name="zipCode" autoComplete="postal-code" value={formData.zipCode} onChange={handleInputChange} required />
                </div>
                <div className="form-group">
                  <label htmlFor="checkout-country">Country *</label>
                  <input type="text" id="checkout-country" name="country" autoComplete="country-name" value={formData.country} onChange={handleInputChange} required />
                </div>
              </div>

              {gatewayMessage ? <p className="checkout-warning">{gatewayMessage}</p> : null}
              {checkoutMessage ? <p className="inline-feedback">{checkoutMessage}</p> : null}
              {checkoutError ? <p className="checkout-warning" role="alert">{checkoutError}</p> : null}

              <button type="submit" className="checkout-submit-btn" disabled={loading || !isRazorpayReady}>
                {loading ? "Processing..." : `Pay ₹${total.toFixed(2)}`}
              </button>
            </form>
          </div>

          <aside className="checkout-summary-section">
            <h2>Your order</h2>
            <div className="order-items">
              {cart.map((item, index) => (
                <div key={`${item.id || item.slug}-${index}`} className="order-item">
                  <img src={getOrderItemImage(item)} alt={item.name} loading="lazy" />
                  <div className="order-item-details">
                    <h3>{item.name}</h3>
                    <p>
                      {[item.selectedWeight || item.weight || item.selectedSize, item.selectedGrind || "Whole Bean"]
                        .filter(Boolean)
                        .join(" • ")}
                    </p>
                    <p>Quantity: {item.quantity}</p>
                    <p className="order-item-price">
                      ₹{(parsePrice(item.price) * Number(item.quantity || 1)).toFixed(2)}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="coupon-panel">
              <label htmlFor="checkout-coupon">Have a coupon?</label>
              <div className="coupon-input-row">
                <input
                  type="text"
                  id="checkout-coupon"
                  value={couponCode}
                  onChange={(event) => setCouponCode(event.target.value.toUpperCase())}
                  placeholder="Enter coupon code"
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      handleApplyCoupon();
                    }
                  }}
                />
                <button type="button" className="secondary-inline-btn" onClick={handleApplyCoupon} disabled={couponLoading}>
                  {couponLoading ? "Checking..." : "Apply"}
                </button>
              </div>
              {couponMessage ? <p className={couponDetails ? "inline-feedback" : "checkout-warning"} role="status">{couponMessage}</p> : null}
            </div>

            <div className="price-breakdown">
              <div>
                <span>Subtotal</span>
                <strong>₹{subtotal.toFixed(2)}</strong>
              </div>
              <div>
                <span>Discount</span>
                <strong>{discountAmount > 0 ? `-₹${discountAmount.toFixed(2)}` : "₹0.00"}</strong>
              </div>
              <div className="grand-total">
                <span>Total</span>
                <strong>₹{total.toFixed(2)}</strong>
              </div>
            </div>

            <p className="checkout-assurance">
              Pay by UPI, card or netbanking. Payments are secured by Razorpay.
            </p>
          </aside>
        </div>
      </div>
      <Footer />
    </>
  );
}

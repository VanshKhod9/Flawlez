import React, { useContext, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { CartContext } from "../context/Cartcontext";
import useOverlay from "../utils/useOverlay";
import "./CartPopup.css";

const parsePrice = (value) => {
  const numericPrice = parseFloat(String(value).replace(/[^0-9.]/g, ""));
  return Number.isNaN(numericPrice) ? 0 : numericPrice;
};

const getCartImage = (item) => {
  const image = typeof item?.image === "string" ? item.image.trim() : "";
  return image || "/logo-mark.png";
};

export default function CartPopup() {
  const {
    cart,
    removeFromCart,
    isCartOpen,
    toggleCart,
    updateQuantity,
    isLoggedIn,
    getItemKey,
    setIsLoginPopupOpen,
  } = useContext(CartContext);
  const navigate = useNavigate();
  const panelRef = useOverlay(isCartOpen, toggleCart);

  const cartItems = useMemo(
    () => cart.map((item, index) => ({ ...item, key: getItemKey(item) ?? `cart-item-${index}` })),
    [cart, getItemKey]
  );
  const itemCount = cart.reduce((count, item) => count + (Number(item.quantity) || 0), 0);
  const total = cart.reduce((sum, item) => sum + parsePrice(item.price) * item.quantity, 0);

  const handleCheckout = () => {
    toggleCart();
    if (!isLoggedIn) {
      setIsLoginPopupOpen(true);
      return;
    }
    navigate("/checkout");
  };

  const handleBrowse = () => {
    toggleCart();
    navigate("/home");
  };

  return (
    <>
      <div className={`cart-backdrop ${isCartOpen ? "open" : ""}`} onClick={toggleCart} aria-hidden="true" />
      <aside
        ref={panelRef}
        className={`cart-popup ${isCartOpen ? "open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Your cart"
        aria-hidden={!isCartOpen}
      >
        <div className="cart-header">
          <h2>
            Your Cart {itemCount > 0 ? <span>({itemCount})</span> : null}
          </h2>
          <button type="button" onClick={toggleCart} aria-label="Close cart">
            ×
          </button>
        </div>

        {cart.length === 0 ? (
          <div className="empty-cart">
            <img src="/logo-mark.png" alt="" />
            <strong>Your cart is empty</strong>
            <p>Pick a roast and it will show up here.</p>
            <button type="button" className="checkout-btn" onClick={handleBrowse}>
              Browse coffee
            </button>
          </div>
        ) : (
          <>
            <div className="cart-items">
              {cartItems.map((item) => {
                const quantity = Number(item.quantity) || 1;
                return (
                  <div className="cart-item" key={item.key}>
                    <img src={getCartImage(item)} alt="" loading="lazy" />
                    <div className="cart-item-copy">
                      <h3>{item.name}</h3>
                      <p>{[item.selectedWeight || item.weight, item.selectedGrind].filter(Boolean).join(" • ")}</p>
                      <div className="cart-quantity">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.key, quantity - 1)}
                          aria-label={`Decrease ${item.name} quantity`}
                        >
                          −
                        </button>
                        <span aria-live="polite">{quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.key, quantity + 1)}
                          aria-label={`Increase ${item.name} quantity`}
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="cart-item-side">
                      <button
                        type="button"
                        className="cart-remove"
                        onClick={() => removeFromCart(item.key)}
                        aria-label={`Remove ${item.name}`}
                      >
                        <img src="/close.png" alt="" />
                      </button>
                      <strong>₹{(parsePrice(item.price) * quantity).toFixed(2)}</strong>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="cart-footer">
              <div className="cart-total">
                <span>Subtotal</span>
                <strong>₹{total.toFixed(2)}</strong>
              </div>
              <button type="button" className="checkout-btn" onClick={handleCheckout}>
                Checkout
              </button>
              <p>Coupons are applied at checkout.</p>
            </div>
          </>
        )}
      </aside>
    </>
  );
}

import React, { useContext } from "react";
import { useNavigate } from "react-router-dom";
import { CartContext } from "../context/Cartcontext";
import useOverlay from "../utils/useOverlay";
import "./LoginPopup.css";

export default function LoginPopup() {
  const { isLoginPopupOpen, setIsLoginPopupOpen } = useContext(CartContext);
  const navigate = useNavigate();
  const close = () => setIsLoginPopupOpen(false);
  const popupRef = useOverlay(isLoginPopupOpen, close);

  if (!isLoginPopupOpen) return null;

  return (
    <div className="login-popup-overlay" onClick={close}>
      <div
        ref={popupRef}
        className="login-popup"
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-popup-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button className="close-btn" onClick={close} aria-label="Close">×</button>
        <h2 id="login-popup-title">Log in to check out</h2>
        <p>Your cart is saved. Log in or create an account to place your order and track it.</p>
        <div className="login-popup-buttons">
          <button 
            className="login-btn"
            onClick={() => {
              setIsLoginPopupOpen(false);
              navigate("/login");
            }}
          >
            Log In
          </button>
          <button 
            className="signup-btn"
            onClick={() => {
              setIsLoginPopupOpen(false);
              navigate("/signup");
            }}
          >
            Sign Up
          </button>
        </div>
      </div>
    </div>
  );
}

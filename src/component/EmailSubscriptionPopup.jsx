import React, { useState, useContext, useEffect, useCallback } from "react";
import { CartContext } from "../context/Cartcontext";
import { getAccount, getSubscriptionStatus, subscribeEmail } from "../api";
import useOverlay from "../utils/useOverlay";
import "./EmailSubscriptionPopup.css";

const EMAIL_POPUP_SNOOZE_MS = 1000 * 60 * 60 * 24 * 7;

export default function EmailSubscriptionPopup() {
  const { isLoggedIn, currentUser } = useContext(CartContext);
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const getDismissKey = useCallback(() => {
    const username = String(currentUser?.username || "").trim().toLowerCase();
    return username ? `flawlez-email-popup-dismissed:${username}` : null;
  }, [currentUser?.username]);

  const isDismissedRecently = useCallback(() => {
    const dismissKey = getDismissKey();
    if (!dismissKey) {
      return false;
    }

    const rawValue = localStorage.getItem(dismissKey);
    const dismissedAt = Number(rawValue);

    if (!rawValue || Number.isNaN(dismissedAt)) {
      return false;
    }

    if (Date.now() - dismissedAt < EMAIL_POPUP_SNOOZE_MS) {
      return true;
    }

    localStorage.removeItem(dismissKey);
    return false;
  }, [getDismissKey]);

  const markDismissed = useCallback(() => {
    const dismissKey = getDismissKey();
    if (!dismissKey) {
      return;
    }

    localStorage.setItem(dismissKey, String(Date.now()));
  }, [getDismissKey]);

  const clearDismissed = useCallback(() => {
    const dismissKey = getDismissKey();
    if (dismissKey) {
      localStorage.removeItem(dismissKey);
    }
  }, [getDismissKey]);

  useEffect(() => {
    if (!isLoggedIn) {
      setIsOpen(false);
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) return;

    let isActive = true;
    let timeoutId;

    const checkAndShowPopup = async () => {
      try {
        if (isDismissedRecently()) {
          return;
        }

        const status = await getSubscriptionStatus(token);

        // Only show if NOT subscribed
        if (!status.isSubscribed) {
          // Pre-fill email from username if it's an email
          try {
            const accountData = await getAccount(token);
            const preferredEmail =
              accountData.user?.email ||
              (accountData.user?.username?.includes("@") ? accountData.user.username : "");

            if (preferredEmail && isActive) {
              setEmail(preferredEmail);
            }
          } catch {
            // Ignore error
          }

          // Show popup after 2 seconds
          timeoutId = setTimeout(() => {
            if (isActive && localStorage.getItem("token")) {
              setIsOpen(true);
            }
          }, 2000);
        }
      } catch (error) {
        console.error("Subscription check failed:", error);
      }
    };

    checkAndShowPopup();

    return () => {
      isActive = false;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [currentUser?.username, isDismissedRecently, isLoggedIn]);

  const handleClose = () => {
    markDismissed();
    setIsOpen(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email || !email.includes("@")) {
      setError("Please enter a valid email address");
      return;
    }

    setIsSubmitting(true);

    try {
      const token = localStorage.getItem("token");
      if (!token) {
        setError("Please log in to subscribe.");
        return;
      }

      const response = await subscribeEmail(token, email);

      if (response.success) {
        clearDismissed();
        setSubmitted(true);

        // Close popup after showing success
        setTimeout(() => {
          setIsOpen(false);
          setSubmitted(false); // Reset for next time
        }, 2000);
      } else {
        setError(response.message || "Failed to subscribe. Please try again.");
      }
    } catch (error) {
      console.error("Subscription error:", error);
      setError(error.message || "Failed to subscribe. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const popupRef = useOverlay(isLoggedIn && isOpen, handleClose);

  // Only render if user is logged in and popup should be open
  if (!isLoggedIn || !isOpen) return null;

  return (
    <div className="email-popup-overlay" onClick={handleClose}>
      <div
        ref={popupRef}
        className="email-popup-content"
        role="dialog"
        aria-modal="true"
        aria-label="Newsletter"
        onClick={(e) => e.stopPropagation()}>
        <button className="email-popup-close" onClick={handleClose} aria-label="Close">×</button>
        
        {!submitted ? (
          <>
            <div className="email-popup-icon">☕</div>
            <h2>Stay Updated!</h2>
            <p>Get exclusive offers, new arrivals, and coffee tips delivered to your inbox.</p>
            <form onSubmit={handleSubmit} className="email-popup-form">
              <input
                type="email"
                placeholder="Enter your email"
                aria-label="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="email-popup-input"
              />
              <button type="submit" className="email-popup-submit" disabled={isSubmitting}>
                {isSubmitting ? "Subscribing..." : "Subscribe"}
              </button>
            </form>
            {error ? <p className="email-popup-error" role="alert">{error}</p> : null}
            <p className="email-popup-note">We respect your privacy. Unsubscribe anytime.</p>
          </>
        ) : (
          <div className="email-popup-success">
            <div className="email-popup-icon">✓</div>
            <h2>Thank You!</h2>
            <p>You're all set! Check your inbox for our welcome email.</p>
          </div>
        )}
      </div>
    </div>
  );
}

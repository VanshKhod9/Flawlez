import React, { useContext, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CartContext } from "../context/Cartcontext";
import { subscribeEmail } from "../api";
import "./Footer.css";

const exploreLinks = [
  { label: "Shop", to: "/home" },
  { label: "Story", to: "/story" },
  { label: "Bulk Orders", to: "/bulk-order" },
  { label: "Coffee Quiz", to: "/quiz" },
];

const accountLinks = [
  { label: "My Account", to: "/account" },
  { label: "Log In", to: "/login" },
  { label: "Create Account", to: "/signup" },
  { label: "FAQ", to: "/faq" },
];

const socialLinks = [
  { label: "Instagram", href: "https://www.instagram.com/flawlezcoffee" },
  { label: "Facebook", href: "https://www.facebook.com/flawlezcoffee" },
  { label: "LinkedIn", href: "https://www.linkedin.com/company/flawlezcoffee" },
];

export default function Footer() {
  const { isLoggedIn } = useContext(CartContext);
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [subscribeMessage, setSubscribeMessage] = useState("");
  const [subscribeState, setSubscribeState] = useState("");

  const handleSubscribe = async (event) => {
    event.preventDefault();

    if (!email || !email.includes("@")) {
      setSubscribeState("error");
      setSubscribeMessage("Please enter a valid email address.");
      return;
    }

    if (!isLoggedIn) {
      setSubscribeState("error");
      setSubscribeMessage("Please log in to subscribe.");
      navigate("/login");
      return;
    }

    setIsSubmitting(true);
    setSubscribeMessage("");
    setSubscribeState("");

    try {
      const token = localStorage.getItem("token");
      if (!token) {
        setSubscribeState("error");
        setSubscribeMessage("Please log in to subscribe.");
        navigate("/login");
        return;
      }

      const response = await subscribeEmail(token, email);

      if (response.success) {
        setSubscribeState("success");
        setSubscribeMessage("You’re on the list for new drops and offers.");
        setEmail("");
      } else {
        setSubscribeState("error");
        setSubscribeMessage(response.message || "Subscription failed. Please try again.");
      }
    } catch (error) {
      setSubscribeState("error");
      setSubscribeMessage(error.message || "Subscription failed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <footer className="site-footer">
      <div className="footer-container">
        <div className="footer-top">
          <div className="footer-brand">
            <Link to="/home" className="footer-brand-mark" aria-label="Go to home">
              <img src="/logo-mark.png" alt="Flawlez Coffee" className="footer-logo" />
            </Link>
            <div className="footer-brand-copy">
              <h2>Good coffee, made simple.</h2>
              <p>
                Small-batch roasts, delivered fresh across India.
              </p>
            </div>
          </div>

          <div className="footer-newsletter">
            <h3>Get early access to offers and new roasts.</h3>
            <p>Join the list for first looks at launches, restocks, and limited drops.</p>

            <form className="footer-form" onSubmit={handleSubscribe}>
              <input
                type="email"
                placeholder="Enter your email"
                aria-label="Email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Joining..." : "Join the list"}
              </button>
            </form>

            {subscribeMessage ? (
              <p role="status" className={`footer-message ${subscribeState}`}>{subscribeMessage}</p>
            ) : null}
          </div>
        </div>

        <div className="footer-grid">
          <div className="footer-column">
            <h4>Explore</h4>
            <ul>
              {exploreLinks.map((link) => (
                <li key={link.to}>
                  <Link to={link.to}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="footer-column">
            <h4>Account</h4>
            <ul>
              {accountLinks.map((link) => (
                <li key={link.to}>
                  <Link to={link.to}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="footer-column">
            <h4>Contact</h4>
            <ul>
              <li>Support Monday to Friday, 9:00 AM to 5:00 PM IST</li>
              <li>
                <a href="mailto:support@flawlez.com">support@flawlez.com</a>
              </li>
              <li>
                <a href="tel:+919729755524">+91 97297 55524</a>
              </li>
            </ul>
          </div>

          <div className="footer-column">
            <h4>Follow</h4>
            <ul>
              {socialLinks.map((link) => (
                <li key={link.href}>
                  <a href={link.href} target="_blank" rel="noopener noreferrer">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <p>© {new Date().getFullYear()} Flawlez Coffee. All rights reserved.</p>
          <p>Secure payments by Razorpay.</p>
        </div>
      </div>
    </footer>
  );
}

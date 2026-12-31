import React, { useContext } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { CartContext } from "../context/Cartcontext";
import { navItems } from "../data/navItems";
import AnimatedLogo from "./AnimatedLogo";
import "./Navbar.css";

export default function Navbar() {
  const { cart, toggleCart, isLoggedIn, setIsSearchOpen, currentUser } = useContext(CartContext);
  const navigate = useNavigate();
  const itemCount = cart.reduce((count, item) => count + (Number(item.quantity) || 0), 0);

  const handleAccountClick = () => {
    if (!isLoggedIn) {
      navigate("/login");
    } else {
      // Show account dropdown or navigate to account page
      navigate("/account");
    }
  };

  const handleSearchClick = () => {
    setIsSearchOpen((prev) => !prev);
  };

  return (
    <header className="navbar-container">
      <nav className="navbar-links" aria-label="Main">
        {navItems.map((item) => (
          <NavLink key={item.path} to={item.path}>
            {item.label}
          </NavLink>
        ))}
      </nav>

      <Link to="/home" className="navbar-logo" aria-label="Go to home">
        <AnimatedLogo />
      </Link>

      <div className="navbar-icons">
        {currentUser?.isAdmin ? (
          <button className="navbar-admin-btn" onClick={() => navigate("/admin")}>
            Admin
          </button>
        ) : null}
        <button className="navbar-icon-btn" onClick={handleSearchClick} aria-label="Search products">
          <img src="/loupe.png" alt="" className="logoo" />
        </button>
        <button className="navbar-icon-btn" onClick={handleAccountClick} aria-label="Open account">
          <img src="/person.png" alt="" className="logoo" />
        </button>
        <button className="cart-icon-wrapper navbar-icon-btn" onClick={toggleCart} aria-label={`Open cart, ${itemCount} ${itemCount === 1 ? "item" : "items"}`}>
          <img src="/online-shopping.png" alt="" className="logoo" />
          {itemCount > 0 && <span className="cart-count" key={itemCount}>{itemCount}</span>}
        </button>
      </div>
    </header>
  );
}

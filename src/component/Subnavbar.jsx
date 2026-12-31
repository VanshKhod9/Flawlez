import React from "react";
import { NavLink } from "react-router-dom";
import { navItems } from "../data/navItems";
import "./Subnavbar.css";

export default function SubNavbar() {
  return (
    <nav className="subnavbar-container" aria-label="Main">
      <div className="subnav-center-group">
        {navItems.map((item) => (
          <NavLink key={item.path} className="subnav-btn" to={item.path}>
            <span className="subnav-label-full">{item.label}</span>
            <span className="subnav-label-mobile">{item.mobileLabel}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

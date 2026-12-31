import React, { useState, useContext } from "react";
import { useNavigate } from "react-router-dom";
import { CartContext } from "../context/Cartcontext";
import useOverlay from "../utils/useOverlay";
import "./SearchOverlay.css";

const FILTERS = [
  ["all", "All"],
  ["popular", "Popular"],
  ["staff-pick", "Staff Pick"],
  ["medium", "Medium Roast"],
];

const matchesFilter = (product, filter) => {
  if (filter === "popular") return product.tag === "MOST POPULAR";
  if (filter === "staff-pick") return product.tag === "STAFF PICK";
  if (filter === "medium") {
    return `${product.description || ""} ${product.roast || ""}`.toLowerCase().includes("medium");
  }
  return true;
};

function SearchPanel({ products, onClose }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const navigate = useNavigate();
  const panelRef = useOverlay(true, onClose);
  const items = Array.isArray(products) ? products : [];
  const normalizedQuery = query.trim().toLowerCase();

  const results = items.filter(
    (product) =>
      matchesFilter(product, filter) &&
      [product.name, product.description, product.roast]
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery)
  );

  const openProduct = (product) => {
    onClose();
    navigate(`/product/${product.slug || product.id}`);
  };

  return (
    <div className="search-backdrop" onClick={onClose}>
      <div
        ref={panelRef}
        className="search-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="Search products"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="search-box">
          <input
            type="search"
            placeholder="Search by name, flavour or roast"
            aria-label="Search coffee"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoFocus
          />
          <button type="button" onClick={onClose} aria-label="Close search">
            ✕
          </button>
        </div>

        <div className="search-filters">
          {FILTERS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={filter === value ? "active" : ""}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="search-results">
          {results.map((product) => (
            <button
              type="button"
              className="search-item"
              key={product.id || product.name}
              onClick={() => openProduct(product)}
            >
              <img src={product.image} alt="" />
              <span className="search-item-copy">
                <strong>{product.name}</strong>
                <small>{product.description}</small>
              </span>
              <span className="search-item-price">{product.price}</span>
            </button>
          ))}
          {results.length === 0 ? (
            <p className="no-results">
              {normalizedQuery ? `Nothing matches “${query.trim()}”. Try another name or filter.` : "No coffees in this filter yet."}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function SearchOverlay({ products }) {
  const { isSearchOpen, setIsSearchOpen } = useContext(CartContext);

  return isSearchOpen ? (
    <SearchPanel products={products} onClose={() => setIsSearchOpen(false)} />
  ) : null;
}

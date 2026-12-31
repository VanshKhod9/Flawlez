import React, { useContext, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CartContext } from "../../context/Cartcontext";
import { useProducts } from "../../context/ProductContext";
import Navbar from "../../component/Navbar";
import SubNavbar from "../../component/Subnavbar";
import CartPopup from "../../component/Cartpopup";
import SearchOverlay from "../../component/Searchoverlay";
import Footer from "../../component/Footer";
import Reveal from "../../component/Reveal";
import "./Home.css";

const promises = [
  "Roasted in small batches",
  "Delivered across India",
  "UPI, cards and netbanking",
  "Secure checkout by Razorpay",
];

const ritual = [
  {
    title: "Reach",
    copy: "The jar that lives by the kettle.",
    image: "/hero-showcase/flawlez-showcase-1.jpg",
    alt: "A Flawlez Classic Roast jar on a wooden board with scattered coffee beans",
  },
  {
    title: "Open",
    copy: "Twist the lid. Breathe in first.",
    image: "/hero-showcase/flawlez-showcase-2.jpg",
    alt: "A hand lifting the illustrated lid off the jar",
  },
  {
    title: "Pour",
    copy: "Hot water, warm milk, your way.",
    image: "/hero-showcase/flawlez-showcase-3.jpg",
    alt: "Milk being poured into a stoneware cup of coffee",
  },
  {
    title: "Pause",
    copy: "Five quiet minutes, all yours.",
    image: "/hero-showcase/flawlez-showcase-4.jpg",
    alt: "A steaming cup of coffee beside the jar",
  },
];

export default function Home() {
  const navigate = useNavigate();
  const { cart, addToCart, updateQuantity, getItemKey } = useContext(CartContext);
  const { products, loading, error, refreshProducts } = useProducts();
  const [filter, setFilter] = useState("all");

  const buildCatalogCartItem = (product) => {
    const weight = String(product.weight || "").trim();
    const grind = "Whole Bean";
    const grindKey = grind.replace(/\s+/g, "-").toLowerCase();

    return {
      id: `${product.id}-${grindKey}`,
      productId: product.id,
      slug: product.slug,
      name: product.name,
      description: [product.description, weight, grind].filter(Boolean).join(" • "),
      price: product.price,
      image: product.image,
      quantity: 1,
      weight: weight || null,
      selectedWeight: weight || null,
      selectedGrind: grind,
      unitPrice: product.priceValue,
    };
  };

  const visibleProducts = useMemo(() => {
    if (filter === "featured") {
      return products.filter((product) => product.featured);
    }

    if (filter === "popular") {
      return products.filter((product) => product.tag === "MOST POPULAR");
    }

    if (filter === "fresh") {
      return products.filter((product) => product.stock > 0);
    }

    return products;
  }, [filter, products]);

  const cartQuantities = useMemo(() => {
    return cart.reduce((lookup, item) => {
      const key = getItemKey(item);
      if (!key) {
        return lookup;
      }

      lookup[key] = Number(item.quantity) || 0;
      return lookup;
    }, {});
  }, [cart, getItemKey]);

  return (
    <>
      <Navbar />
      <SubNavbar />
      <CartPopup />
      <SearchOverlay products={products} />

      <main className="home-page">
        <section className="hero">
          <img
            className="hero-photo"
            src="/hero-showcase/flawlez-showcase-4.jpg"
            alt="A steaming cup of coffee beside a jar of Flawlez Classic Roast"
            fetchPriority="high"
          />
          <div className="hero-copy">
            <h1>Slow mornings, seriously good coffee.</h1>
            <p>Small-batch roasts with clear flavour notes, packed fresh and delivered across India.</p>
            <div className="hero-actions">
              <button
                className="primary-cta"
                onClick={() => document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" })}
              >
                Shop coffee
              </button>
              <Link className="hero-link" to="/quiz">
                Find your roast
              </Link>
            </div>
          </div>
        </section>

        <div className="promise-strip">
          <ul>
            {promises.map((promise) => (
              <li key={promise}>{promise}</li>
            ))}
          </ul>
        </div>

        <section className="home-section catalog-section" id="catalog">
          <div className="section-head">
            <div>
              <h2>Pick your jar</h2>
              <p>Every roast, ready to ship.</p>
            </div>

            <div className="catalog-filters">
              {[
                ["all", "All"],
                ["featured", "Featured"],
                ["popular", "Popular"],
                ["fresh", "In Stock"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  className={filter === value ? "active" : ""}
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="product-grid" role="status" aria-label="Loading coffees">
              {[0, 1, 2].map((item) => (
                <div className="product-card product-skeleton" key={item}>
                  <div className="product-image-wrap" />
                  <span />
                  <span />
                </div>
              ))}
            </div>
          ) : null}
          {!loading && error ? (
            <div className="catalog-state error" role="alert">
              <p>We couldn’t load the coffees. Please check your connection and try again.</p>
              <button type="button" className="secondary-cta" onClick={refreshProducts}>
                Try again
              </button>
            </div>
          ) : null}
          {!loading && !error && visibleProducts.length === 0 ? (
            <div className="catalog-state">No products are available in this view yet.</div>
          ) : null}

          {!loading && !error ? (
            <div className="product-grid">
              {visibleProducts.map((product) => (
                <article className="product-card" key={product.id || product.slug}>
                  <button className="product-image-wrap" onClick={() => navigate(`/product/${product.slug}`)} aria-label={`View ${product.name}`}>
                    {product.tag ? <span className="product-tag">{product.tag}</span> : null}
                    <img src={product.image} alt={product.name} loading="lazy" />
                  </button>

                  <div className="product-copy">
                    <button className="product-link" onClick={() => navigate(`/product/${product.slug}`)}>
                      {product.name}
                    </button>
                    <p className="product-desc">{product.description}</p>
                    <div className="product-meta-row">
                      <span className="product-price">{product.price}</span>
                      {product.weight ? <span className="product-meta">{product.weight}</span> : null}
                      {product.stock > 0 && product.stock <= 5 ? (
                        <span className="product-meta low-stock">Only {product.stock} left</span>
                      ) : null}
                    </div>
                  </div>

                  {(() => {
                    const cartItem = buildCatalogCartItem(product);
                    const productKey = getItemKey(cartItem);
                    const quantityInCart = productKey ? cartQuantities[productKey] || 0 : 0;

                    if (product.stock <= 0) {
                      return (
                        <button className="add-btn" disabled>
                          Sold Out
                        </button>
                      );
                    }

                    if (quantityInCart > 0) {
                      return (
                        <div className="product-quantity-control" aria-label={`${product.name} quantity controls`}>
                          <button
                            className="qty-action"
                            onClick={() => updateQuantity(productKey, quantityInCart - 1)}
                            aria-label={`Decrease ${product.name} quantity`}
                          >
                            -
                          </button>
                          <span className="qty-value">{quantityInCart}</span>
                          <button
                            className="qty-action"
                            onClick={() => updateQuantity(productKey, quantityInCart + 1)}
                            aria-label={`Increase ${product.name} quantity`}
                            disabled={quantityInCart >= product.stock}
                          >
                            +
                          </button>
                        </div>
                      );
                    }

                    return (
                      <button className="add-btn" onClick={() => addToCart(cartItem)}>
                        Add to Cart
                      </button>
                    );
                  })()}
                </article>
              ))}
            </div>
          ) : null}
        </section>

        <section className="ritual" aria-labelledby="ritual-title">
          <Reveal className="ritual-head">
            <h2 id="ritual-title">Four small steps to a better morning</h2>
          </Reveal>
          <div className="ritual-strip">
            {ritual.map((step) => (
              <figure className="ritual-step" key={step.title}>
                <img src={step.image} alt={step.alt} loading="lazy" />
                <figcaption>
                  <strong>{step.title}</strong>
                  <span>{step.copy}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className="home-section">
          <Reveal className="quiz-band">
            <div className="quiz-band-copy">
              <h2>Yellow jar or pink jar?</h2>
              <p>Answer four quick questions and we’ll match you with a roast.</p>
              <Link className="light-cta" to="/quiz">
                Take the quiz
              </Link>
            </div>
            <div className="quiz-band-jars" aria-hidden="true">
              <img src="/jar-rose.png" alt="" loading="lazy" />
              <img src="/jar-yellow.png" alt="" loading="lazy" />
            </div>
          </Reveal>
        </section>

        <section className="home-section story-split">
          <Reveal className="story-split-photo">
            <img
              src="/hero-showcase/flawlez-showcase-3.jpg"
              alt="Milk being poured into a cup of Flawlez coffee"
              loading="lazy"
            />
          </Reveal>
          <Reveal className="story-split-copy" delay={120}>
            <h2>From a tiny garage to your kitchen</h2>
            <p>
              We started in 2015 with one vintage roaster and a promise to source coffee ethically.
              Today we slow-roast in Bengaluru, still in small batches.
            </p>
            <Link className="text-link" to="/story">
              Read our story
            </Link>
            <hr />
            <h3>Brewing for a café, office or event?</h3>
            <p>We roast to order for businesses, with custom profiles and barista training.</p>
            <Link className="text-link" to="/bulk-order">
              Talk to us about bulk orders
            </Link>
          </Reveal>
        </section>
      </main>
      <Footer />
    </>
  );
}

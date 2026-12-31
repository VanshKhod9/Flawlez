import { useContext, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { register, completeRegister } from "../../api";
import OTPWidget from "../../component/OTPWidget";
import Navbar from "../../component/Navbar";
import CartPopup from "../../component/Cartpopup";
import SearchOverlay from "../../component/Searchoverlay";
import SubNavbar from "../../component/Subnavbar";
import Footer from "../../component/Footer";
import GoogleAuthButton from "../../component/GoogleAuthButton";
import { CartContext } from "../../context/Cartcontext";
import { useProducts } from "../../context/ProductContext";
import "../Auth/Auth.css";
import "./Signup.css";

const PASSWORD_REQUIREMENTS_MESSAGE =
  "Use 8+ characters with uppercase, lowercase, a number, and a special character.";

const passwordMeetsRequirements = (value) =>
  value.length >= 8 &&
  /[A-Z]/.test(value) &&
  /[a-z]/.test(value) &&
  /\d/.test(value) &&
  /[^A-Za-z0-9]/.test(value);

export default function Signup() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [widgetPhone, setWidgetPhone] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const { setSessionFromToken } = useContext(CartContext);
  const { products } = useProducts();

  const handlePhoneChange = (event) => {
    const digitsOnly = event.target.value.replace(/\D/g, "").slice(0, 10);
    setPhone(digitsOnly);
  };

  const handleRegister = async (event) => {
    event.preventDefault();
    setMessage("");

    if (phone.length !== 10) {
      setMessage("Enter a valid 10-digit Indian mobile number.");
      return;
    }

    if (!passwordMeetsRequirements(password)) {
      setMessage(PASSWORD_REQUIREMENTS_MESSAGE);
      return;
    }

    setLoading(true);

    try {
      const fullPhone = `+91${phone}`;
      const res = await register(username, password, fullPhone);
      if (res.success) {
        setWidgetPhone(res.phone);
        setStep(2);
      } else {
        setMessage(res.message || "Something went wrong.");
      }
    } catch (error) {
      setMessage(error.message || "Unable to start signup.");
    } finally {
      setLoading(false);
    }
  };

  const handleWidgetSuccess = async (data) => {
    try {
      const res = await completeRegister(username, password, widgetPhone, data.message);
      if (res.success) {
        setSessionFromToken(res.accessToken);
        navigate(res.user?.isAdmin ? "/admin" : "/home");
      } else {
        setMessage(res.message || "Verification failed.");
        setStep(1);
      }
    } catch (error) {
      setMessage(error.message || "Verification failed.");
      setStep(1);
    }
  };

  const handleWidgetFailure = (error) => {
    setMessage(error?.message || "OTP verification failed. Please try again.");
    setStep(1);
  };

  const handleGoogleSuccess = async (response) => {
    setSessionFromToken(response.accessToken);
    navigate(response.user?.isAdmin ? "/admin" : "/home");
  };

  return (
    <>
      <Navbar />
      <SubNavbar />
      <CartPopup />
      <SearchOverlay products={products} />

      <main className="auth-page signup-page">
        <section className="auth-shell">
          <div className="auth-intro">
            <div className="auth-intro-copy">
              <h1>Better coffee starts here.</h1>
              <p>
                Create an account to save your address, track orders and check out faster.
              </p>
            </div>
          </div>

          <div className="auth-card">
            <div className="auth-card-shell">
              <div className="auth-card-head">
                <span className="auth-step">{step === 1 ? "Step 1 of 2" : "Step 2 of 2"}</span>
                <h2>Sign Up</h2>
                <p>
                  {step === 1
                    ? "Start with Google or create your details first, then verify your phone number."
                    : "Complete OTP verification to activate your account."}
                </p>
              </div>

              {step === 1 ? (
                <>
                  <GoogleAuthButton
                    buttonText="continue_with"
                    dividerLabel="preferred sign up"
                    onAuthSuccess={handleGoogleSuccess}
                  />

                  <form onSubmit={handleRegister} className="auth-form">
                    <label className="auth-label">
                      Username
                      <input
                        type="text"
                        className="auth-input"
                        value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        placeholder="Choose a username"
                        autoComplete="username"
                        autoCapitalize="none"
                        minLength={3}
                        maxLength={60}
                        required
                        disabled={loading}
                      />
                      <span className="auth-label-hint">You’ll use this to log in.</span>
                    </label>

                    <label className="auth-label">
                      Phone Number
                      <div className="auth-phone-group">
                        <span className="auth-phone-prefix">+91</span>
                        <input
                          type="tel"
                          className="auth-input auth-phone-input"
                          value={phone}
                          onChange={handlePhoneChange}
                          placeholder="Enter 10-digit mobile number"
                          autoComplete="tel-national"
                          inputMode="numeric"
                          pattern="[0-9]{10}"
                          required
                          disabled={loading}
                        />
                      </div>
                      <span className="auth-label-hint">Used for OTP verification and order updates.</span>
                    </label>

                    <label className="auth-label">
                      Password
                      <span className="auth-password-group">
                        <input
                          type={showPassword ? "text" : "password"}
                          className="auth-input"
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          placeholder="Create a strong password"
                          autoComplete="new-password"
                          minLength={8}
                          required
                          disabled={loading}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((current) => !current)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                          {showPassword ? "Hide" : "Show"}
                        </button>
                      </span>
                      <span className="auth-label-hint">{PASSWORD_REQUIREMENTS_MESSAGE}</span>
                    </label>

                    {message ? <p className="auth-message error" role="alert">{message}</p> : null}

                    <button type="submit" className="auth-primary-btn" disabled={loading}>
                      {loading ? "Creating..." : "Continue to OTP"}
                    </button>

                    <p className="auth-link-row">
                      Already have an account? <Link to="/login">Log in</Link>
                    </p>
                  </form>
                </>
              ) : (
                <div className="auth-otp-panel">
                  <div className="auth-otp-copy">
                    <p>We’re verifying {widgetPhone} to complete your account setup.</p>
                  </div>
                  <OTPWidget
                    identifier={widgetPhone}
                    onSuccess={handleWidgetSuccess}
                    onFailure={handleWidgetFailure}
                  />
                  {message ? <p className="auth-message error" role="alert">{message}</p> : null}
                  <button className="auth-secondary-btn" onClick={() => { setStep(1); setMessage(""); }}>
                    Back to signup
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

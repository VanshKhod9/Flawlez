import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "../../component/Navbar";
import SubNavbar from "../../component/Subnavbar";
import CartPopup from "../../component/Cartpopup";
import SearchOverlay from "../../component/Searchoverlay";
import Footer from "../../component/Footer";
import { useProducts } from "../../context/ProductContext";
import "./Quiz.css";

const quizQuestions = [
  {
    id: 1,
    question: "How do you prefer your coffee?",
    options: [
      { text: "Strong and bold", value: "bold" },
      { text: "Smooth and balanced", value: "balanced" },
      { text: "Light and fruity", value: "fruity" },
      { text: "Rich and chocolatey", value: "chocolatey" },
    ],
  },
  {
    id: 2,
    question: "What's your brewing method?",
    options: [
      { text: "Espresso", value: "espresso" },
      { text: "Pour Over / Filter", value: "filter" },
      { text: "French Press", value: "frenchpress" },
      { text: "Cold Brew", value: "coldbrew" },
    ],
  },
  {
    id: 3,
    question: "When do you enjoy coffee most?",
    options: [
      { text: "Morning kickstart", value: "morning" },
      { text: "Afternoon pick-me-up", value: "afternoon" },
      { text: "Evening relaxation", value: "evening" },
      { text: "Anytime!", value: "anytime" },
    ],
  },
  {
    id: 4,
    question: "What flavor notes excite you?",
    options: [
      { text: "Citrus & Berry", value: "citrus" },
      { text: "Nutty & Caramel", value: "nutty" },
      { text: "Floral & Tea-like", value: "floral" },
      { text: "Spicy & Complex", value: "spicy" },
    ],
  },
];

const recommendations = {
  bold: {
    name: "SERMON",
    description: "FRUITY & DECADENT · MEDIUM ROAST",
    reason: "Perfect for those who love bold, intense flavors with fruity notes.",
  },
  balanced: {
    name: "STREETLEVEL",
    description: "SWEET & BALANCED · MEDIUM ROAST",
    reason: "A smooth, balanced cup that's perfect for any time of day.",
  },
  fruity: {
    name: "ASTER",
    description: "VIBRANT & COMPLEX · MEDIUM ROAST",
    reason: "Bright and complex with vibrant fruit notes that dance on your palate.",
  },
  chocolatey: {
    name: "SERMON",
    description: "FRUITY & DECADENT · MEDIUM ROAST",
    reason: "Rich and decadent with deep, chocolatey undertones.",
  },
};

export default function Quiz() {
  const { products } = useProducts();
  const navigate = useNavigate();
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState({});
  const [showResult, setShowResult] = useState(false);
  const [recommendation, setRecommendation] = useState(null);

  const match = products.find((product) => product.name === recommendation?.name);

  const handleShop = () => {
    navigate(match ? `/product/${match.slug}` : "/home");
  };

  const handleAnswer = (value) => {
    const questionId = quizQuestions[currentQuestion].id;
    const newAnswers = { ...answers, [questionId]: value };
    setAnswers(newAnswers);

    if (currentQuestion < quizQuestions.length - 1) {
      setCurrentQuestion(currentQuestion + 1);
    } else {
      // Calculate recommendation based on answers
      calculateRecommendation(newAnswers);
    }
  };

  const calculateRecommendation = (allAnswers) => {
    // Simple recommendation logic based on first question (preference)
    const preference = allAnswers[1]; // First question answer
    
    let rec;
    if (preference === "bold" || preference === "chocolatey") {
      rec = recommendations.bold;
    } else if (preference === "balanced") {
      rec = recommendations.balanced;
    } else {
      rec = recommendations.fruity;
    }

    setRecommendation(rec);
    setShowResult(true);
  };

  const resetQuiz = () => {
    setCurrentQuestion(0);
    setAnswers({});
    setShowResult(false);
    setRecommendation(null);
  };

  const currentQ = quizQuestions[currentQuestion];

  return (
    <>
      <Navbar />
      <SubNavbar />
      <CartPopup />
      <SearchOverlay products={products} />
      
      <main className="quiz-page">
        <img className="quiz-jar quiz-jar-left" src="/jar-rose.png" alt="" />
        <img className="quiz-jar quiz-jar-right" src="/jar-yellow.png" alt="" />
        <div className="quiz-container">
          {!showResult ? (
            <>
              <div className="quiz-header">
                <h1>Find your perfect coffee</h1>
                <p>Four quick questions, one roast picked for you.</p>
                <div className="quiz-progress">
                  <div 
                    className="quiz-progress-bar" 
                    style={{ width: `${((currentQuestion + 1) / quizQuestions.length) * 100}%` }}
                  ></div>
                </div>
                <p className="quiz-progress-text">
                  Question {currentQuestion + 1} of {quizQuestions.length}
                </p>
              </div>

              <div className="quiz-question-card">
                <h2>{currentQ.question}</h2>
                <div className="quiz-options">
                  {currentQ.options.map((option, index) => (
                    <button
                      key={`${currentQ.id}-${index}`}
                      className={`quiz-option-btn ${answers[currentQ.id] === option.value ? "selected" : ""}`}
                      onClick={() => handleAnswer(option.value)}
                    >
                      {option.text}
                    </button>
                  ))}
                </div>
                {currentQuestion > 0 ? (
                  <button
                    type="button"
                    className="quiz-back-btn"
                    onClick={() => setCurrentQuestion(currentQuestion - 1)}
                  >
                    ← Previous question
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <div className="quiz-result">
              <h2>Your perfect match</h2>
              <div className="recommendation-card">
                {match?.image ? <img className="result-photo" src={match.image} alt="" /> : null}
                <h3>{recommendation.name}</h3>
                <p className="recommendation-description">{recommendation.description}</p>
                <p className="recommendation-reason">{recommendation.reason}</p>
                <button className="quiz-shop-btn" onClick={handleShop}>
                  Shop {recommendation.name}
                </button>
              </div>
              <button className="quiz-retry-btn" onClick={resetQuiz}>
                Take the quiz again
              </button>
            </div>
          )}
        </div>
      </main>
      
      <Footer />
    </>
  );
}

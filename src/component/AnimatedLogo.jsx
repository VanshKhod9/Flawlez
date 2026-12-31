import React, { useEffect, useState } from "react";

const NAME = "Flawlez";

// Letters the fox lands on, and when (seconds). Keep in step with brand-hop-x in Navbar.css.
const LANDINGS = { 6: "0.92s", 3: "1.34s", 0: "1.76s" };

// Every page renders its own navbar, so remember that the intro has already been shown.
let hasPlayedIntro = false;

export default function AnimatedLogo() {
  const [playIntro, setPlayIntro] = useState(() => !hasPlayedIntro);

  useEffect(() => {
    hasPlayedIntro = true;
  }, []);

  return (
    <span className={`brand ${playIntro ? "brand-intro" : ""}`} aria-hidden="true">
      {/* Same outline as logo-mark.png, split into parts that can move. */}
      <span className="brand-hop-x">
        <span className="brand-hop-y">
          <svg className="brand-fox" viewBox="32 58 192 144" focusable="false">
            <path className="brand-body" d="M96 88A62 56 0 0 0 96 200Z" />
            <path className="brand-tail" d="M95 143H163A59 55 0 0 1 222 198H165A69 55 0 0 1 96 145Z" />
            <g className="brand-head">
              <path d="M95 60A33 34 0 0 1 128 86A33 34 0 0 1 161 60V115A33 33 0 0 0 128 138A33 33 0 0 0 95 115Z" />
              <g className="brand-eyes">
                <circle cx="115.5" cy="107" r="5" />
                <circle className="brand-wink" cx="140.5" cy="107" r="5" />
              </g>
            </g>
          </svg>
        </span>
      </span>

      <span className="brand-name">
        {[...NAME].map((letter, index) => (
          <span
            key={index}
            className={LANDINGS[index] ? "brand-step" : undefined}
            style={{ "--i": index, "--step-at": LANDINGS[index] }}
            onAnimationEnd={(event) => {
              if (index === NAME.length - 1 && event.animationName === "brand-wave") {
                setPlayIntro(false);
              }
            }}
          >
            {letter}
          </span>
        ))}
      </span>
    </span>
  );
}

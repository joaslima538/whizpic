import React, { useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Crown,
  Gift,
  Leaf,
  Rocket,
  Shell,
  Footprints,
  Zap,
  Moon,
  Trees,
  Sparkles,
} from "lucide-react";
import { personalize } from "./books";
import { defaultMessage } from "./Gift";

const chapters = ["Dedicatória", "Parte 1", "Parte 2"];
const icons = [Rocket, Leaf, Crown, Shell, Footprints, Zap, Moon, Trees];

// The front of a leaf carries the text. Its reverse becomes the next illustration.
function animateBook(root, source, phase, backward) {
  const binding = root.querySelector(".binding");
  const leaf = root.querySelector(".movingSheet");
  const turning = phase === "turn";
  const closing = phase === "close";
  const duration = turning ? 570 : closing ? 900 : 1220;
  const animations = [];
  function play(el, frames) {
    animations.push(
      el.animate(frames, {
        duration,
        fill: "both",
        direction: closing || backward ? "reverse" : "normal",
      }),
    );
  }
  const ease = "cubic-bezier(.32,.02,.18,1)";
  if (!turning) {
    const target = leaf.getBoundingClientRect(),
      start = source.getBoundingClientRect();
    const dx = start.left + start.width / 2 - target.left - target.width / 2;
    const dy = start.top + start.height / 2 - target.top - target.height / 2;
    const scaleX = start.width / target.width,
      scaleY = start.height / target.height;
    // Lift the selected jacket from its shelf coordinates, then settle the spine.
    const center = (leaf.offsetWidth - binding.offsetWidth) / 2;
    binding.style.transformOrigin =
      leaf.offsetLeft + leaf.offsetWidth / 2 + "px 50%";
    play(binding, [
      {
        transform: `translate(${dx}px,${dy}px) scale(${scaleX},${scaleY})`,
        easing: ease,
      },
      {
        transform: `translate(${center}px,-10px) scale(1.025)`,
        offset: 0.38,
        easing: ease,
      },
      { transform: "none" },
    ]);
    play(root.querySelector(".storyWorld"), [
      { opacity: 0, transform: "scale(1.14)", easing: ease },
      { opacity: 1, transform: "none", offset: 0.77 },
      { opacity: 1 },
    ]);
    for (const node of root.querySelectorAll(".readerTools")) {
      play(node, [
        { opacity: 0, transform: "translateY(10px)", offset: 0 },
        { opacity: 0, offset: 0.64 },
        { opacity: 1, transform: "none" },
      ]);
    }
  }
  const start = turning ? 0 : 0.32;
  play(leaf, [
    { transform: "rotateY(0deg)" },
    {
      transform: "rotateY(0deg)",
      offset: start,
      easing: "cubic-bezier(.42,.02,.25,1)",
    },
    { transform: "rotateY(-180deg)" },
  ]);
  play(leaf.querySelector(".sheetShade"), [
    { opacity: 0 },
    { opacity: 0, offset: start },
    { opacity: 0.38, offset: start + (1 - start) * 0.46 },
    { opacity: 0 },
  ]);
  return animations;
}

export default function Storybook({
  book,
  child,
  pictures,
  cover,
  picker,
  personalizeBook,
  create,
  source,
  close,
  checkout,
}) {
  const root = useRef(null);
  const touch = useRef(null);
  const [position, setPosition] = useState({ page: 0, phase: "open" });
  const { page, previous, phase } = position;
  const turning = phase === "turn";
  const backward = turning && previous > page;
  const moving = phase !== "read";
  const Icon = icons[book.id];
  const data = { name: child.name, age: "6" };
  function move(delta) {
    const next = page + delta;
    if (moving || next < 0 || next >= chapters.length) return;
    if (
      (next === 0 || next === 2) &&
      document.activeElement.closest(".pagination")
    )
      root.current.querySelector("h2").focus({ preventScroll: true });
    setPosition({ previous: page, page: next, phase: "turn" });
  }
  function shut() {
    if (phase !== "close") setPosition({ page, phase: "close" });
  }
  // Measure after the first layout, including the shelf and mobile page artwork.
  useLayoutEffect(() => {
    const el = root.current;
    el.querySelector("h2").focus({ preventScroll: true });
    const frame = requestAnimationFrame(() => {
      const space = el.querySelector(".readingSpace");
      space.scrollIntoView({
        block: space.offsetHeight > innerHeight ? "start" : "center",
      });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useLayoutEffect(() => {
    if (!moving) return;
    const el = root.current;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    function finish() {
      if (phase === "close") close();
      else setPosition({ page, phase: "read" });
    }
    if (reduced || !el.animate) {
      finish();
      return;
    }
    const animations = animateBook(el, source, phase, backward);
    animations[0].onfinish = finish;
    return () => {
      for (const animation of animations) {
        animation.onfinish = null;
        animation.cancel();
      }
    };
  }, [position, source]);

  function swipe(event) {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = event.changedTouches[0].clientX - start.clientX;
    const dy = event.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5)
      move(-Math.sign(dx));
  }
  function picture(i) {
    return (
      <img
        className="pageArt"
        src={pictures[i]}
        alt={child.name + " em " + book.title + " · " + chapters[i]}
      />
    );
  }
  function text(i) {
    return (
      <div className="printedPage">
        {picture(i)}
        <div className="printCopy">
          <span className="ornament" aria-hidden="true">
            <Icon size={24} />
          </span>
          {i === 0 ? (
            <>
              <img className="bookPortrait" alt="" src={child.portrait} />
              <h3>Para {child.name}</h3>
              <p>{defaultMessage}</p>
            </>
          ) : (
            book.story
              .slice(i * 2 - 2, i * 2)
              .map((line) => <p key={line}>{personalize(line, data)}</p>)
          )}
          <span className="pageNumber">
            {i === 2 ? "Fim ✦" : "✦  " + (i + 1) + "  ✦"}
          </span>
        </div>
      </div>
    );
  }
  const left = turning ? Math.min(previous, page) : page;
  const right = turning ? Math.max(previous, page) : page;
  return (
    <div
      className="adventureReader"
      ref={root}
      data-world={book.id}
      data-phase={phase}
      onKeyDown={(e) => {
        if (e.key === "Escape") shut();
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          move(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
    >
      <div
        aria-hidden="true"
        className="storyWorld"
        style={{ "--landscape": `url(/cast/world-${book.id}.webp)` }}
      >
        {Array.from({ length: 24 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 37) % 100) + "%",
              top: ((i * 61) % 100) + "%",
              animationDelay: -i * 0.61 + "s",
              "--size": (i % 4) * 2 + 4 + "px",
            }}
          />
        ))}
      </div>
      {phase === "open" && (
        <div className="openingLight" aria-hidden="true">
          {Array.from({ length: 16 }, (_, i) => (
            <i
              key={i}
              style={{
                "--ray": i * 22.5 + "deg",
                "--reach": (i % 3) * 5 + 35 + "vmin",
                animationDelay: 460 + (i % 4) * 44 + "ms",
              }}
            />
          ))}
        </div>
      )}
      <div className="readingSpace">
        <div className="readerTools bookHeading">
          <button type="button" onClick={shut} className="shelfReturn">
            <ArrowLeft size={18} /> Livros
          </button>
          <h2
            tabIndex={-1}
            id={personalizeBook ? "collectionStoryHeading" : "storyHeading"}
          >
            {book.title}
          </h2>
          {picker || (
            <div className="bookByline">
              <img src={child.portrait} alt="" /> Uma aventura de {child.name}
            </div>
          )}
        </div>
        <div
          className="binding"
          onTouchCancel={() => {
            touch.current = null;
          }}
          onTouchStart={(e) => {
            touch.current = e.touches.length === 1 ? e.touches[0] : null;
          }}
          onTouchEnd={swipe}
        >
          <div className="leftPage">{picture(left)}</div>
          <div className="rightPage">
            {chapters.map((title, i) => (
              <div key={title} className={right === i ? "current" : "resting"}>
                {text(i)}
              </div>
            ))}
          </div>
          {moving && (
            <div aria-hidden="true" className="movingSheet">
              <div className="paperFront">
                {turning ? text(left) : cover}
                <div className="sheetShade" />
              </div>
              <div className="paperBack">{picture(right)}</div>
            </div>
          )}
        </div>
        <div className="readerTools bookBottom">
          <div className="pagination">
            <button
              type="button"
              aria-label="Página anterior"
              disabled={page === 0}
              onClick={() => move(-1)}
            >
              <ChevronLeft />
            </button>
            <span aria-live="polite">
              {chapters[page]} · {page + 1}/3
            </span>
            <button
              type="button"
              aria-label="Próxima página"
              disabled={page === 2}
              onClick={() => move(1)}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="readerActions">
            {personalizeBook ? (
              <button
                type="button"
                className="primary"
                onClick={personalizeBook}
              >
                <Sparkles size={18} />
                Personalizar
              </button>
            ) : (
              <button onClick={create} className="primary">
                <Sparkles size={18} />
                Criar meu livro
              </button>
            )}
            <button
              type="button"
              className="simulate"
              onClick={() =>
                checkout({
                  ...data,
                  title: book.title,
                  cover: pictures[0],
                  photo: child.portrait,
                  message: defaultMessage,
                })
              }
            >
              <Gift size={18} />
              Simular pedido
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

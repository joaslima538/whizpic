import React, { useState, useRef, useLayoutEffect } from "react";
import { BookOpen, Check, Star } from "lucide-react";
import Storybook from "./Storybook";
import { books } from "./books";

const cast = ["Lia", "Theo", "Clara", "Davi"].map((name, id) => ({
  id,
  name,
  portrait: "/cast/face-" + id + ".webp",
}));

const stories = [books[0], books[1], books[2], books[3]];

function storyArt(child, book, page = 0) {
  return `/cast/${child.id}-${book.id}-${page}.webp`;
}

function FacePicker({ child, choose }) {
  return (
    <div
      className="facePicker"
      role="group"
      aria-label="Escolha um rosto de exemplo"
    >
      {cast.map((person) => (
        <button
          key={person.id}
          type="button"
          aria-pressed={child === person}
          onClick={() => choose(person)}
        >
          <span className="faceCircle">
            <img src={person.portrait} width="90" height="90" alt="" />
            {person === child && (
              <span className="chosenFace">
                <Check size={16} strokeWidth={4} aria-hidden="true" />
              </span>
            )}
          </span>
          <span>{person.name}</span>
        </button>
      ))}
    </div>
  );
}

function Cover({ child, book, flying = false }) {
  return (
    <span className="storyJacket">
      <img
        key={child.id}
        loading={flying ? "eager" : "lazy"}
        src={storyArt(child, book)}
        width="600"
        height="600"
        alt=""
      />
      <span className="storyTitle">
        <small>{child.name} em</small>
        <strong>{book.title}</strong>
      </span>
    </span>
  );
}

export default function Adventures({ checkout }) {
  const [child, choose] = useState(cast[0]);
  const [selected, select] = useState(null);

  const source = useRef(null);
  useLayoutEffect(() => {
    if (!selected && source.current) {
      const button = source.current.closest("button");
      button.focus({ preventScroll: true });
      button.scrollIntoView({ block: "nearest" });
    }
  }, [selected]);
  return (
    <section
      id="aventuras"
      className={"adventures" + (selected ? " isReading" : "")}
      aria-labelledby={selected ? "storyHeading" : "adventureHeading"}
    >
      <div className="galleryPane" inert={!!selected}>
        <div className="wrap">
          <h2 id="adventureHeading">
            Um rosto, <em>quatro aventuras!</em>
          </h2>
          <p>Escolha um rosto de exemplo e toque em um livro para folhear.</p>
          <div className="faceRow">
            <svg
              aria-hidden="true"
              className="starTrail"
              viewBox="0 0 180 86"
              fill="none"
            >
              <path
                d="M5 18C40 84 122 76 104 41C89 10 47 77 157 43"
                stroke="#b9a1f7"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray="4 8"
              />
              <path
                d="m8 4 4 9 10 1-8 6 2 10-9-5-8 5 2-10-8-6 10-1Z"
                fill="#ffbf27"
                transform="translate(9 0)"
              />
            </svg>
            <FacePicker child={child} choose={choose} />
            <Star
              aria-hidden="true"
              className="storyStar"
              fill="currentColor"
            />
          </div>
          <span role="status" className="visuallyHidden">
            {child.name} aparece nas quatro capas.
          </span>
          <div className="adventureShelf">
            {stories.map((book) => (
              <button
                type="button"
                key={book.id}
                data-world={book.id}
                aria-expanded={book === selected}
                className="storyChoice"
                onClick={(event) => {
                  source.current =
                    event.currentTarget.querySelector(".storyJacket");
                  select(book);
                }}
              >
                <Cover child={child} book={book} />
                <span className="leafThrough">
                  <BookOpen size={18} aria-hidden="true" /> Folhear
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      {selected && (
        <Storybook
          book={selected}
          child={child}
          source={source.current}
          pictures={[0, 1, 2].map((i) => storyArt(child, selected, i))}
          cover={<Cover book={selected} child={child} flying />}
          picker={<FacePicker child={child} choose={choose} />}
          checkout={checkout}
          close={() => select(null)}
        />
      )}
    </section>
  );
}

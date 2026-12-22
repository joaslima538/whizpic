import React from "react";
import { BookOpen, Check, Star } from "lucide-react";
import { books } from "./books";

export const cast = ["Lia", "Theo", "Clara", "Davi"].map((name, id) => ({
  id,
  name,
  portrait: "/cast/face-" + id + ".webp",
}));

const stories = [books[0], books[1], books[2], books[3]];

export function storyArt(child, book, page = 0) {
  return `/cast/${child.id}-${book.id}-${page}.webp`;
}

export function FacePicker({ child, choose }) {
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

export default function Adventures({ child, choose, open }) {
  return (
    <section
      id="aventuras"
      className="adventures"
      aria-labelledby="adventureHeading"
    >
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
          <Star aria-hidden="true" className="storyStar" fill="currentColor" />
        </div>
        <span role="status" className="visuallyHidden">
          {child.name} aparece nas quatro capas.
        </span>
        <div className="adventureShelf">
          {stories.map((book) => (
            <button
              type="button"
              key={book.id}
              aria-haspopup="dialog"
              className="storyChoice"
              onClick={() => open("adventure", book.id)}
            >
              <span className="storyJacket">
                <img
                  key={child.id}
                  loading="lazy"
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
              <span className="leafThrough">
                <BookOpen size={18} aria-hidden="true" /> Folhear
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

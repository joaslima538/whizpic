import React from "react";
import { Star } from "lucide-react";
export default function Logo({ href = "#inicio" }) {
  return (
    <a className="logo" href={href} aria-label="Whizpic, início">
      wh
      <span>
        i<Star size={16} strokeWidth={3.6} fill="currentColor" />
      </span>
      zpic
    </a>
  );
}

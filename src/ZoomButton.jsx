import React from "react";
import { ZoomIn, ZoomOut } from "lucide-react";

export default function ZoomButton({ zoomed, setZoomed }) {
  const Icon = zoomed ? ZoomOut : ZoomIn;
  return (
    <button
      type="button"
      className="portraitZoom"
      onClick={() => setZoomed(!zoomed)}
    >
      <Icon size={18} aria-hidden="true" />
      {zoomed ? "Ver tudo" : "Ver de perto"}
    </button>
  );
}

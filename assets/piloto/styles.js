export const artStyles = [
  {
    id: "realista",
    label: "Realismo",
    description: "Rosto natural, corpo e cenário ilustrados",
  },
  {
    id: "3d",
    label: "3D",
    description: "Desenho com formas redondas e cores vivas",
  },
  {
    id: "digital",
    label: "Ilustração digital",
    description: "Expressões, texturas e luz de cinema",
  },
];

export const styleKey = "whizpic-art-style";
export function preferredStyle(fallback = "realista") {
  try {
    const value = sessionStorage.getItem(styleKey);
    if (artStyles.some((style) => style.id === value)) return value;
  } catch {}
  return fallback;
}

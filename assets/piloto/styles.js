export const artStyles = [
  {
    id: "realista",
    label: "Realismo",
    description: "Rosto natural, corpo e cenário ilustrados",
  },
  {
    id: "3d",
    label: "3D",
    description: "Olhar expressivo e luz de cinema",
  },
  {
    id: "digital",
    label: "Ilustração digital",
    description: "Pinceladas de guache e textura de papel",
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

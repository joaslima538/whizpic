export const artStyles = [
  {
    id: "realista",
    label: "Realismo",
    description: "Rosto natural, corpo e cenário ilustrados",
  },
  {
    id: "3d",
    label: "3D",
    description: "Traços naturais e luz de cinema",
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

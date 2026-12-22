export const artStyles = [
  {
    id: "realista",
    label: "Realista",
    description: "Rosto natural, corpo e cenário ilustrados",
  },
  {
    id: "3d",
    label: "3D",
    description: "Ilustração digital com luz e volume de cinema",
  },
  {
    id: "cartoon",
    label: "Cartoon",
    description: "Traços de desenho e cores vibrantes",
  },
];
export const showcaseStyles = artStyles.filter(
  ({ id }) => id === "realista" || id === "3d",
);
export const styleKey = "whizpic-art-style";
export function preferredStyle(available = artStyles) {
  try {
    const value = sessionStorage.getItem(styleKey);
    if (available.some((style) => style.id === value)) return value;
  } catch {}
  return "realista";
}

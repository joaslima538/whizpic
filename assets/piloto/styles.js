export const artStyles = [
  {
    id: "realista",
    label: "Realista",
    description: "Rosto natural, corpo e cenário ilustrados",
  },
  {
    id: "3d",
    label: "3D",
    description: "Volume, luz suave e olhos expressivos",
  },
  {
    id: "cartoon",
    label: "Cartoon",
    description: "Traços de desenho e cores vibrantes",
  },
];
export const styleKey = "whizpic-art-style";
export function preferredStyle() {
  try {
    const value = sessionStorage.getItem(styleKey);
    if (artStyles.some((style) => style.id === value)) return value;
  } catch {}
  return "realista";
}

export async function platformAPI(path, options = {}) {
  const response = await fetch("/api/" + path, {
    ...options,
    cache: "no-store",
    headers: options.body ? { "Content-Type": "application/json" } : {},
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null)
    throw Object.assign(
      new Error(data?.error || "Serviço indisponível neste endereço."),
      { status: response.status },
    );
  return data;
}

export function base64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(new Error("Não foi possível ler o PDF."));
    reader.readAsDataURL(file);
  });
}

export async function saveCollection(
  title,
  file,
  active = false,
  intro = "",
  image,
) {
  if (file.size > 5 * 1024 * 1024) throw new Error("Use um PDF de até 5 MB.");
  let cover;
  if (image?.size) {
    if (
      image.size > 15000000 ||
      !["image/png", "image/jpeg", "image/webp"].includes(image.type)
    )
      throw Error("Escolha uma capa JPG, PNG ou WebP de até 15 MB.");
    const src = await createImageBitmap(image);
    const canvas = document.createElement("canvas");
    const k = Math.min(1, 480 / Math.max(src.width, src.height));
    canvas.width = Math.round(src.width * k);
    canvas.height = Math.round(src.height * k);
    canvas.getContext("2d").drawImage(src, 0, 0, canvas.width, canvas.height);
    src.close();
    cover = canvas.toDataURL("image/jpeg", 0.84);
  }
  return platformAPI("admin/collections", {
    method: "POST",
    body: JSON.stringify({
      title,
      intro,
      cover,
      pdf: await base64(file),
      active,
    }),
  });
}

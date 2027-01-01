import { randomUUID } from "node:crypto";
import { PilotError } from "./engine.mjs";

export async function portrait(engine, person, profile, style, update) {
  update("Criando o retrato de " + person.name);
  const image = await engine.portrait(person, profile, style);
  return { image, version: randomUUID() };
}

export function acceptPortraits(portraits, versions, count) {
  if (
    !Array.isArray(versions) ||
    versions.length !== count ||
    !Array.from({ length: count }, (_, i) => i).every(
      (i) => portraits?.[i]?.image && versions[i] === portraits[i].version,
    )
  )
    throw new PilotError(
      "Confira e aprove o retrato atual de cada personagem.",
    );
  return Date.now();
}

export function approvedImages(record) {
  const count = record.brief.characters.length;
  if (
    !record.approvedAt ||
    record.portraits?.length !== count ||
    !record.portraits.every((p) => p?.image)
  )
    throw new PilotError("Aprove os retratos antes de gerar a capa.");
  return record.portraits.map((p) => p.image);
}

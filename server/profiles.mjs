export async function describeCast(brief, engine, update) {
  const profiles = [];
  for (const [i, person] of brief.characters.entries()) {
    const traits = await engine.profile(person, update);
    profiles.push({
      ...traits,
      id: "P" + (i + 1),
      name: person.name,
      ...(person.gender ? { gender: person.gender } : {}),
      role: i ? "Companheiro de aventura" : "Protagonista",
    });
  }
  return profiles;
}

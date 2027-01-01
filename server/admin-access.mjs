import { timingSafeEqual } from "node:crypto";
import { TOTP } from "otpauth";
import { PilotError } from "./engine.mjs";

// Provision only in the service's secret store. Never return seeds or user lists.
export function createAccounts(config, accessCode, adminCode) {
  if (config === undefined) return null;
  let users;
  try {
    const entries = JSON.parse(config);
    if (!Array.isArray(entries) || !entries.length) throw Error();
    users = new Map();
    const used = new Set([accessCode, adminCode]);
    for (const { user, code, secret, role = "admin" } of entries) {
      if (
        !["support", "production", "admin"].includes(role) ||
        typeof user !== "string" ||
        !/^[a-z0-9._-]{2,48}$/.test(user) ||
        users.has(user) ||
        typeof code !== "string" ||
        code.length < 16 ||
        code.length > 128 ||
        used.has(code) ||
        typeof secret !== "string" ||
        !/^[A-Z2-7]{32}$/.test(secret) ||
        used.has(secret)
      )
        throw Error();
      used.add(code);
      used.add(secret);
      users.set(user, {
        role,
        code: Buffer.from(code),
        totp: new TOTP({ secret }),
        last: 0,
      });
    }
  } catch {
    // Fail closed without making the family landing page unavailable.
    users = null;
    console.error(
      "Configuração de contas individuais inválida. Acesso administrativo suspenso.",
    );
  }
  return ({ user, code, token }) => {
    if (!users)
      throw new PilotError(
        "Confira a configuração das contas administrativas.",
        503,
      );
    const account = users.get(user);
    const candidate = Buffer.from(typeof code === "string" ? code : "");
    const timestamp = Date.now();
    if (
      account &&
      account.code.length === candidate.length &&
      timingSafeEqual(account.code, candidate) &&
      typeof token === "string" &&
      /^\d{6}$/.test(token)
    ) {
      const offset = account.totp.validate({ token, window: 1, timestamp });
      const step = Math.floor(timestamp / 30000) + offset;
      if (offset !== null && step > account.last) {
        account.last = step;
        return { user, role: account.role };
      }
    }
    throw new PilotError(
      "Confira usuário, código e o número atual do autenticador.",
      401,
    );
  };
}

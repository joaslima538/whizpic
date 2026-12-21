import { createPilotServer } from "../server/index.mjs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDirectory = await mkdtemp(join(tmpdir(), "whizpic-test-"));
const server = createPilotServer({
  studioSessions: true,
  adminCode: "local-e2e-admin",
  dataDirectory,
});
server.listen(4173, "127.0.0.1");

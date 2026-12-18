import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, delimiter } from "node:path";
import { parseEnv } from "node:util";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { createServer } from "node:net";

const root = fileURLToPath(new URL("../../", import.meta.url));
const path = (...parts) => resolve(root, ...parts);
const tools = path(".cohivra-tools");
const env = { ...process.env };
const win = process.platform === "win32";
const localCargo = path(tools, "cargo/bin", win ? "cargo.exe" : "cargo");
if (existsSync(localCargo)) {
  env.CARGO_HOME = path(tools, "cargo");
  env.RUSTUP_HOME = path(tools, "rustup");
  env.PATH = path(tools, "cargo/bin") + delimiter + process.env.PATH;
  if (win) delete env.Path;
}

function run(command, args, dir) {
  const result = spawnSync(command, args, { cwd: path(dir), env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const mode = process.argv[2];
const composer = path(tools, "composer.phar");
if (mode === "setup" || !existsSync(path("backend/api/vendor/autoload.php"))) {
  const options = ["install", "--no-interaction", "--prefer-dist"];
  if (existsSync(composer)) run("php", [composer, ...options], "backend/api");
  else if (win) run("cmd.exe", ["/d", "/c", "composer", ...options], "backend/api");
  else run("composer", options, "backend/api");
}
if (mode === "test") run("cargo", ["test", "--locked"], "backend/engine");
run("cargo", ["build", "--locked", "--release"], "backend/engine");
if (mode === "setup") process.exit(0);
if (mode === "test") {
  run("php", ["tests/run.php"], "backend/api");
  process.exit(0);
}

const web = {};
const profile = mode === "preview" ? "production" : "development";
for (const file of [".env", ".env.local", ".env." + profile, ".env." + profile + ".local"]) {
  const source = path("frontend/web", file);
  if (existsSync(source)) Object.assign(web, parseEnv(readFileSync(source, "utf8")));
}
Object.assign(web, process.env);
env.SUPABASE_URL ??= web.VITE_SUPABASE_URL ?? web.NEXT_PUBLIC_SUPABASE_URL;
env.SUPABASE_PUBLISHABLE_KEY ??= web.VITE_SUPABASE_PUBLISHABLE_KEY ?? web.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
env.APP_KEY ??= "base64:" + randomBytes(32).toString("base64");
env.LOG_CHANNEL = "stderr";
env.CACHE_STORE = env.SESSION_DRIVER = "array";
const ca = env.SSL_CERT_FILE || (win && "C:/Program Files/Git/mingw64/etc/ssl/certs/ca-bundle.crt");
const php = ["-d", "post_max_size=64M", "-d", "memory_limit=512M", "-d", "display_errors=0"];
if (ca && existsSync(ca)) php.push("-d", "curl.cainfo=" + ca);
const children = new Set();
function launch(command, args, cwd, childEnv) {
  const child = spawn(command, args, { cwd: path(cwd), env: childEnv, stdio: "inherit", windowsHide: true });
  children.add(child);
  child.once("exit", code => { children.delete(child); stop(code ?? 0); });
  child.once("error", error => { console.error(error); stop(1); });
}
function stop(code) {
  process.exitCode ??= code;
  for (const child of children) if (!child.killed) child.kill();
}
process.once("SIGINT", () => stop(0));
process.once("SIGTERM", () => stop(0));
// Each development instance owns its API. Never send a session to an existing listener.
function availablePort(port) {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const selected = server.address().port;
      server.close(() => resolve(selected));
    });
  });
}
const withWebsite = mode === "dev" || mode === "preview";
const port = withWebsite ? await availablePort(8010).catch(error => {
  if (error.code === "EADDRINUSE") return availablePort(0);
  throw error;
}) : 8010;
launch("php", [...php, "-S", "127.0.0.1:" + port, "-t", "public", "public/index.php"], "backend/api", env);
if (withWebsite) {
  const vite = createRequire(path("frontend/web/package.json")).resolve("vite/package.json");
  const args = mode === "preview" ? ["preview"] : [];
  launch(process.execPath, [resolve(vite, "../bin/vite.js"), ...args, ...process.argv.slice(3)], "frontend/web", {
    ...process.env, COHIVRA_API_ORIGIN: "http://127.0.0.1:" + port,
  });
}

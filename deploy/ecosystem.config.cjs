const fs = require("node:fs");
const path = require("node:path");
const { parseEnv } = require("node:util");

const root = path.resolve(__dirname, "..");
const base = path.resolve(root, "../..");
const shared = path.join(base, "shared");
const envFile = process.env.URBANKIND_ENV_FILE || path.join(shared, ".env");
const settings = parseEnv(fs.readFileSync(envFile, "utf8"));
const common = {
  ...settings,
  NODE_ENV: "production",
  DEV_AUTH: "false",
  API_URL: "http://127.0.0.1:4000",
  UPLOAD_ROOT: settings.UPLOAD_ROOT || path.join(shared, "uploads"),
  NEXT_TELEMETRY_DISABLED: "1",
};
const defaults = {
  interpreter: process.execPath,
  exec_mode: "fork",
  instances: 1,
  autorestart: true,
  watch: false,
  time: true,
  kill_timeout: 10000,
  restart_delay: 2000,
  min_uptime: "10s",
  max_restarts: 10,
};

module.exports = {
  apps: [
    {
      ...defaults,
      name: "urbankind-api",
      cwd: path.join(root, "apps/api"),
      script: path.join(root, "apps/api/src/index.ts"),
      env: { ...common, PORT: "4000", API_HOST: "127.0.0.1" },
    },
    {
      ...defaults,
      name: "urbankind-web",
      cwd: path.join(root, "apps/web"),
      script: path.join(root, "apps/web/node_modules/next/dist/bin/next"),
      args: ["start", "--hostname", "127.0.0.1", "--port", "3000"],
      env: { ...common, PORT: "3000", NEXT_BUILD_DIR: ".next-build" },
    },
    {
      ...defaults,
      name: "urbankind-worker",
      cwd: path.join(root, "apps/api"),
      script: path.join(root, "apps/api/src/worker.ts"),
      env: common,
    },
  ],
};

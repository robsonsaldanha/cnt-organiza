// pm2 na VPS: pm2 start apps/api/ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: "cnt-organiza-api",
      cwd: __dirname,
      script: "dist/servidor.js",
      node_args: "--env-file=.env",
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      max_memory_restart: "300M",
      env: { NODE_ENV: "production" },
    },
  ],
};

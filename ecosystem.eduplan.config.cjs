module.exports = {
  apps: [
    {
      name: "eduplan-test",
      cwd: __dirname,
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3002",
      interpreter: "node",
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "1G",
      kill_timeout: 10000,
      restart_delay: 3000,
      max_restarts: 10,
      min_uptime: "10s",
      time: true,
      merge_logs: true,
      out_file: "C:/ARKA/logs/eduplan/eduplan-out.log",
      error_file: "C:/ARKA/logs/eduplan/eduplan-error.log",
      env: {
        NODE_ENV: "production",
        PORT: "3002"
      }
    }
  ]
};

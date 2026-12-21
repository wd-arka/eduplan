module.exports = {
  apps: [
    {
      name: "eduplan-test",
      script: "C:/ARKA/apps/eduplan/node_modules/next/dist/bin/next",
      args: "start -p 3002 -H 0.0.0.0",
      cwd: "C:/ARKA/apps/eduplan",
      interpreter: "node",
      env: {
        NODE_ENV: "production",
        PORT: "3002",
        HOSTNAME: "0.0.0.0"
      },
      autorestart: true,
      restart_delay: 3000,
      max_restarts: 10,
      out_file: "C:/ARKA/logs/eduplan/eduplan-out.log",
      error_file: "C:/ARKA/logs/eduplan/eduplan-error.log",
      time: true
    }
  ]
};

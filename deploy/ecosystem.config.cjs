// PM2 process file for the Hostinger KVM 2 VPS.
//   pm2 start deploy/ecosystem.config.cjs && pm2 save && pm2 startup
// Keep ONE instance in fork mode: the CMS serialises file writes and the login throttle in-process.
module.exports = {
  apps: [
    {
      name: 'vikalp',
      cwd: '/var/www/vikalp/current',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3000 -H 127.0.0.1',
      exec_mode: 'fork',
      instances: 1,
      max_memory_restart: '900M',
      env: { NODE_ENV: 'production' }, // everything else comes from .env.production.local
      out_file: '/var/log/vikalp/out.log',
      error_file: '/var/log/vikalp/error.log',
      time: true,
    },
  ],
};

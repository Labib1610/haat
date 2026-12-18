// One-command setup: installs both apps, creates server/.env, loads demo data.
// Usage: npm run setup
import { execSync } from 'node:child_process';
import { existsSync, copyFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const run = (cmd) => { console.log(`\n> ${cmd}`); execSync(cmd, { stdio: 'inherit' }); };
const [major] = process.versions.node.split('.').map(Number);
if (major < 20) {
  console.error(`Node.js 20 or newer is required (you have ${process.versions.node}). Install the LTS from https://nodejs.org`);
  process.exit(1);
}

run('npm install');
run('npm install --prefix server');
run('npm install --prefix client');

if (!existsSync('server/.env')) {
  copyFileSync('server/.env.example', 'server/.env');
  // Give every install its own JWT secret
  const env = readFileSync('server/.env', 'utf8').replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${randomBytes(32).toString('hex')}`);
  writeFileSync('server/.env', env);
  console.log('\nCreated server/.env with a fresh JWT secret.');
}

run('npm run seed --prefix server');
console.log('\nSetup complete. Start the app with:  npm run dev  then open http://localhost:5173\n');

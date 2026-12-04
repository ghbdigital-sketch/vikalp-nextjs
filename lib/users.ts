import 'server-only';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { dataDir } from './cms/store';
import { safeEqual, type Role } from './auth';

/**
 * Named admin users, stored in DATA_DIR/users.json with scrypt password hashes.
 *
 * Roles (each includes the ones below it):
 *   editor     edit content and save drafts, preview, view analytics
 *   publisher  + publish, revert, create/delete articles, game benchmark
 *   admin      + manage users
 *
 * Server owner account: ADMIN_USERNAME (default "admin") + ADMIN_PASSWORD from the environment,
 * always role admin. It is the way in on day one and the recovery account if every other admin
 * is locked out. Set ADMIN_ENV_LOGIN=off to disable it once named admins exist.
 */

export type User = {
  username: string;
  name: string;
  role: Role;
  salt: string;
  hash: string;
  pv: string; // password version: changes on every password change, ends existing sessions
  disabled?: boolean;
  createdAt: string;
  createdBy?: string;
  lastLogin?: string;
};
export type PublicUser = Omit<User, 'salt' | 'hash' | 'pv'> & { owner?: boolean };

export const ROLES: Role[] = ['editor', 'publisher', 'admin'];
export const RANK: Record<Role, number> = { editor: 1, publisher: 2, admin: 3 };

const file = () => path.join(dataDir(), 'users.json');
const ownerName = () => (process.env.ADMIN_USERNAME || 'admin').toLowerCase();
const ownerEnabled = () => (process.env.ADMIN_ENV_LOGIN || 'on') !== 'off' && (process.env.ADMIN_PASSWORD || '').length >= 8;
const OWNER_PV = 'env';

export function readUsers(): User[] {
  try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { return []; }
}
async function writeUsers(list: User[]) {
  await fsp.mkdir(dataDir(), { recursive: true });
  const tmp = file() + '.tmp';
  await fsp.writeFile(tmp, JSON.stringify(list, null, 1), { mode: 0o600 });
  await fsp.rename(tmp, file());
}

const scrypt = (pw: string, salt: string) => crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');

export function validUsername(u: string) { return /^[a-z0-9._-]{3,40}$/.test(u); }
export function passwordProblem(pw: string) {
  if (pw.length < 10) return 'Password must be at least 10 characters.';
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return 'Use letters and numbers.';
  return null;
}

export function isOwner(username: string) { return ownerEnabled() && username === ownerName(); }

export function publicUsers(): PublicUser[] {
  const list: PublicUser[] = readUsers().map(({ salt, hash, pv, ...u }) => u);
  if (ownerEnabled() && !list.some((u) => u.username === ownerName()))
    list.unshift({ username: ownerName(), name: 'Server owner (environment)', role: 'admin', createdAt: '', owner: true });
  return list;
}

/** check credentials; returns the session identity or null */
export function verifyLogin(username: string, password: string): { u: string; r: Role; pv: string; name: string } | null {
  username = username.trim().toLowerCase();
  const u = readUsers().find((x) => x.username === username);
  if (u) {
    if (u.disabled) return null;
    return safeEqual(scrypt(password, u.salt), u.hash) ? { u: u.username, r: u.role, pv: u.pv, name: u.name } : null;
  }
  if (isOwner(username) && safeEqual(password, process.env.ADMIN_PASSWORD || ''))
    return { u: username, r: 'admin', pv: OWNER_PV, name: 'Server owner' };
  return null;
}

/** the user behind a session, or null if disabled / deleted / password changed */
export function resolveSession(p: { u: string; pv: string }): { username: string; name: string; role: Role; owner: boolean } | null {
  const u = readUsers().find((x) => x.username === p.u);
  if (u) return !u.disabled && u.pv === p.pv ? { username: u.username, name: u.name, role: u.role, owner: false } : null;
  if (isOwner(p.u) && p.pv === OWNER_PV) return { username: p.u, name: 'Server owner', role: 'admin', owner: true };
  return null;
}

export async function touchLogin(username: string) {
  const list = readUsers();
  const u = list.find((x) => x.username === username);
  if (u) { u.lastLogin = new Date().toISOString(); await writeUsers(list); }
}

export async function createUser(input: { username: string; name: string; role: Role; password: string }, by: string) {
  const username = input.username.trim().toLowerCase();
  if (!validUsername(username)) throw new Error('Username: 3–40 characters, lowercase letters, numbers, dot, dash or underscore.');
  if (isOwner(username)) throw new Error('That username is reserved for the server owner account.');
  if (!ROLES.includes(input.role)) throw new Error('Unknown role.');
  const p = passwordProblem(input.password); if (p) throw new Error(p);
  const list = readUsers();
  if (list.some((x) => x.username === username)) throw new Error('That username already exists.');
  const salt = crypto.randomBytes(16).toString('hex');
  list.push({ username, name: input.name.trim().slice(0, 80) || username, role: input.role, salt, hash: scrypt(input.password, salt),
    pv: crypto.randomBytes(8).toString('hex'), createdAt: new Date().toISOString(), createdBy: by });
  await writeUsers(list);
}

export async function updateUser(username: string, patch: { name?: string; role?: Role; disabled?: boolean; password?: string }) {
  const list = readUsers();
  const u = list.find((x) => x.username === username);
  if (!u) throw new Error('User not found.');
  if (patch.name !== undefined) u.name = patch.name.trim().slice(0, 80) || u.username;
  if (patch.role !== undefined) { if (!ROLES.includes(patch.role)) throw new Error('Unknown role.'); u.role = patch.role; }
  if (patch.disabled !== undefined) { u.disabled = patch.disabled; if (patch.disabled) u.pv = crypto.randomBytes(8).toString('hex'); }
  if (patch.password !== undefined) {
    const p = passwordProblem(patch.password); if (p) throw new Error(p);
    u.salt = crypto.randomBytes(16).toString('hex');
    u.hash = scrypt(patch.password, u.salt);
    u.pv = crypto.randomBytes(8).toString('hex');
  }
  // never leave the site without an active admin when the owner login is off
  if (!ownerEnabled() && !list.some((x) => x.role === 'admin' && !x.disabled)) throw new Error('At least one active admin is required.');
  await writeUsers(list);
  return u;
}

export async function deleteUser(username: string) {
  const list = readUsers().filter((x) => x.username !== username);
  if (!ownerEnabled() && !list.some((x) => x.role === 'admin' && !x.disabled)) throw new Error('At least one active admin is required.');
  await writeUsers(list);
}

export function checkOwnPassword(username: string, pw: string) {
  const u = readUsers().find((x) => x.username === username);
  return !!u && safeEqual(scrypt(pw, u.salt), u.hash);
}

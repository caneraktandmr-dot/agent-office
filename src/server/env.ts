import { existsSync, readFileSync } from 'node:fs';

/**
 * A `.env` file's lines, as key and value: `KEY=value` a line, `#` a comment, a blank line skipped, and
 * an optional `export ` before the key as a shell writes it. A value wrapped in ' or " keeps what is
 * inside the quotes (and in "..." a `\n` becomes a newline); anything else is taken as it is written,
 * `#` and all, so a password can hold one.
 */
export function parseEnv(text: string): { key: string; value: string }[] {
  const out: { key: string; value: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const body = line.startsWith('export ') ? line.slice('export '.length).trim() : line;
    const at = body.indexOf('=');
    if (at <= 0) continue;
    const key = body.slice(0, at).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = body.slice(at + 1).trim();
    const q = value[0];
    if ((q === '"' || q === "'") && value.length > 1 && value.endsWith(q)) {
      value = value.slice(1, -1);
      if (q === '"') value = value.replace(/\\n/g, '\n').replace(/\\"/g, '"');
    }
    out.push({ key, value });
  }
  return out;
}

/**
 * Reads `file` into `env`, keeping every variable that is already set: a real environment variable wins
 * over the file, as `dotenv` has it. Returns the keys it set, or null when there is no such file.
 */
export function readEnvFile(file: string, env: NodeJS.ProcessEnv = process.env): string[] | null {
  if (!existsSync(file)) return null;
  const set: string[] = [];
  for (const { key, value } of parseEnv(readFileSync(file, 'utf8'))) {
    if (env[key] !== undefined) continue;
    env[key] = value;
    set.push(key);
  }
  return set;
}

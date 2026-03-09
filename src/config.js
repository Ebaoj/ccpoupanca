import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const CONFIG_PATH = join(homedir(), '.ccpoupanca.json');

const DEFAULTS = {
  claudeDir: join(homedir(), '.claude'),
  format: 'terminal',
  days: 30,
};

/**
 * Load config from ~/.ccpoupanca.json, merged with defaults.
 * @returns {object}
 */
export function loadConfig() {
  if (!existsSync(CONFIG_PATH)) {
    return { ...DEFAULTS };
  }
  try {
    const raw = readFileSync(CONFIG_PATH, 'utf-8');
    const saved = JSON.parse(raw);
    return { ...DEFAULTS, ...saved };
  } catch {
    return { ...DEFAULTS };
  }
}

/**
 * Save partial updates to ~/.ccpoupanca.json.
 * @param {object} updates - Key/value pairs to merge into config.
 */
export function saveConfig(updates) {
  const current = loadConfig();
  const merged = { ...current, ...updates };
  writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2) + '\n', 'utf-8');
  return merged;
}

/**
 * Get the Claude data directory, auto-detecting ~/.claude if it exists.
 * @returns {string}
 */
export function getClaudeDir() {
  const config = loadConfig();
  const dir = config.claudeDir;
  if (existsSync(dir)) {
    return dir;
  }
  // Fallback to default if configured dir doesn't exist
  const defaultDir = DEFAULTS.claudeDir;
  if (existsSync(defaultDir)) {
    return defaultDir;
  }
  return defaultDir;
}

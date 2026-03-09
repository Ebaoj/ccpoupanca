import chalk from 'chalk';
import Table from 'cli-table3';
import { loadConfig, saveConfig } from '../config.js';
import { writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const CONFIG_PATH = join(homedir(), '.ccpoupanca.json');

const DEFAULTS = {
  claudeDir: join(homedir(), '.claude'),
  format: 'terminal',
  days: 30,
};

/**
 * Get/set/show configuration.
 * @param {string} action - show, get, set, reset
 * @param {string} [key]
 * @param {string} [value]
 */
export function configCommand(action, key, value) {
  if (!action || action === 'show') {
    return showConfig();
  }

  if (action === 'get') {
    if (!key) {
      console.log(chalk.red('Usage: ccpoupanca config get <key>'));
      return;
    }
    const config = loadConfig();
    if (key in config) {
      console.log(`${chalk.cyan(key)}: ${config[key]}`);
    } else {
      console.log(chalk.yellow(`Key "${key}" not found in config.`));
    }
    return;
  }

  if (action === 'set') {
    if (!key || value === undefined) {
      console.log(chalk.red('Usage: ccpoupanca config set <key> <value>'));
      return;
    }
    // Coerce numeric values
    let parsedValue = value;
    if (/^\d+$/.test(value)) {
      parsedValue = parseInt(value, 10);
    }
    const merged = saveConfig({ [key]: parsedValue });
    console.log(chalk.green(`Set ${key} = ${parsedValue}`));
    return;
  }

  if (action === 'reset') {
    writeFileSync(CONFIG_PATH, JSON.stringify(DEFAULTS, null, 2) + '\n', 'utf-8');
    console.log(chalk.green('Config reset to defaults.'));
    showConfig();
    return;
  }

  console.log(chalk.red(`Unknown action "${action}". Use: show, get, set, reset`));
}

function showConfig() {
  const config = loadConfig();

  console.log('');
  console.log(chalk.bold('Configuration'));
  console.log('');

  const table = new Table({
    head: ['Key', 'Value', 'Default'].map(h => chalk.cyan(h)),
    style: { head: [], border: [] },
  });

  for (const [k, defaultVal] of Object.entries(DEFAULTS)) {
    const currentVal = config[k] ?? defaultVal;
    const isDefault = String(currentVal) === String(defaultVal);
    table.push([
      k,
      isDefault ? String(currentVal) : chalk.yellow(String(currentVal)),
      String(defaultVal),
    ]);
  }

  // Show any extra keys not in defaults
  for (const [k, v] of Object.entries(config)) {
    if (!(k in DEFAULTS)) {
      table.push([k, chalk.yellow(String(v)), chalk.dim('-')]);
    }
  }

  console.log(table.toString());
  console.log('');
  console.log(chalk.dim(`Config file: ${CONFIG_PATH}`));
  console.log(chalk.dim(`Exists: ${existsSync(CONFIG_PATH) ? 'yes' : 'no (using defaults)'}`));
  console.log('');
}

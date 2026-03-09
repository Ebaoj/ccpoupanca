import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { parseJsonlFile } from './jsonl-reader.js';
import { extractSession } from './session-extractor.js';

/**
 * Discover and load all projects from the Claude projects directory.
 *
 * @param {string} claudeDir - Path to ~/.claude/projects/
 * @param {object} [options]
 * @param {number} [options.days] - Only include sessions from last N days
 * @param {Date|string} [options.since] - Only include sessions after this date
 * @param {Date|string} [options.until] - Only include sessions before this date
 * @returns {{ projects: Map<string, { sessions: Array, totals: object }> }}
 */
export async function loadProjects(claudeDir, options = {}) {
  const projects = new Map();

  // Date filtering bounds
  const now = Date.now();
  let sinceMs = 0;
  let untilMs = Infinity;

  if (options.days) {
    sinceMs = now - options.days * 24 * 60 * 60 * 1000;
  }
  if (options.since) {
    sinceMs = new Date(options.since).getTime();
  }
  if (options.until) {
    untilMs = new Date(options.until).getTime();
  }

  // Scan project directories
  let entries;
  try {
    entries = await readdir(claudeDir, { withFileTypes: true });
  } catch {
    return { projects };
  }

  const projectDirs = entries.filter(e => e.isDirectory());

  // Process each project directory
  for (const dir of projectDirs) {
    const slug = dir.name;
    const projectPath = join(claudeDir, slug);

    let files;
    try {
      files = await readdir(projectPath);
    } catch {
      continue;
    }

    const jsonlFiles = files.filter(f => f.endsWith('.jsonl'));
    if (jsonlFiles.length === 0) continue;

    // Filter by date using file mtime, collect eligible files
    const eligible = [];
    for (const f of jsonlFiles) {
      const filePath = join(projectPath, f);
      try {
        const st = await stat(filePath);
        const mtime = st.mtimeMs;
        if (mtime >= sinceMs && mtime <= untilMs) {
          eligible.push(filePath);
        }
      } catch {
        continue;
      }
    }

    if (eligible.length === 0) continue;

    // Load sessions in parallel per project
    const sessionPromises = eligible.map(async (filePath) => {
      try {
        const events = await parseJsonlFile(filePath);
        if (events.length === 0) return null;
        return extractSession(events, filePath);
      } catch {
        return null;
      }
    });

    const sessions = (await Promise.all(sessionPromises)).filter(Boolean);
    if (sessions.length === 0) continue;

    // Calculate project totals
    const totals = {
      sessions: sessions.length,
      tokens: { input: 0, output: 0, cacheCreation: 0, cacheRead: 0, total: 0, cacheHitRate: 0 },
      turnCount: 0,
      toolCallCount: 0,
      compactCount: 0,
      durationMs: 0,
    };

    for (const s of sessions) {
      totals.tokens.input += s.tokens.input;
      totals.tokens.output += s.tokens.output;
      totals.tokens.cacheCreation += s.tokens.cacheCreation;
      totals.tokens.cacheRead += s.tokens.cacheRead;
      totals.tokens.total += s.tokens.total;
      totals.turnCount += s.turnCount;
      totals.toolCallCount += s.toolCallCount;
      totals.compactCount += s.compactCount;
      totals.durationMs += s.durationMs;
    }

    const denom = totals.tokens.input + totals.tokens.cacheCreation + totals.tokens.cacheRead;
    totals.tokens.cacheHitRate = denom > 0 ? totals.tokens.cacheRead / denom : 0;

    // Try to derive project path from first session's cwd
    const projectCwd = sessions[0]?.projectDir || '';

    projects.set(slug, { sessions, totals, projectPath: projectCwd });
  }

  return { projects };
}

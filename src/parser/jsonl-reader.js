import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

// Types we skip entirely — these are ~95% of lines in large sessions
const SKIP_TYPES = ['"type":"progress"', '"type":"file-history-snapshot"', '"type":"queue-operation"'];

/**
 * Parse a JSONL file, skipping progress/snapshot/queue lines for performance.
 * Returns array of parsed event objects.
 */
export async function parseJsonlFile(filePath) {
  const events = [];
  const rl = createInterface({
    input: createReadStream(filePath, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line) continue;

    // Fast string check before JSON.parse — skips ~95% of lines
    let skip = false;
    for (const marker of SKIP_TYPES) {
      if (line.includes(marker)) {
        skip = true;
        break;
      }
    }
    if (skip) continue;

    try {
      events.push(JSON.parse(line));
    } catch {
      // Malformed line — skip silently
    }
  }

  return events;
}

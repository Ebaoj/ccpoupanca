import { watch, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';

/**
 * Watch the most recently modified JSONL file for real-time updates.
 * Emits 'update' events with incremental session data.
 */
export class LiveMonitor extends EventEmitter {
  /**
   * @param {string} claudeDir - Path to ~/.claude
   */
  constructor(claudeDir) {
    super();
    this.claudeDir = claudeDir;
    this.watcher = null;
    this.filePath = null;
    this.filePosition = 0;
    this.data = {
      tokens: { input: 0, output: 0, cacheCreation: 0, cacheRead: 0, total: 0 },
      turnCount: 0,
      toolCallCount: 0,
      toolsUsed: new Set(),
      startedAt: null,
      model: null,
    };
    this.seenMessageIds = new Set();
  }

  /**
   * Find the most recently modified .jsonl file across all project dirs.
   */
  _findActiveFile() {
    const projectsDir = join(this.claudeDir, 'projects');
    let newest = null;
    let newestMtime = 0;

    let projectDirs;
    try {
      projectDirs = readdirSync(projectsDir, { withFileTypes: true })
        .filter(e => e.isDirectory());
    } catch {
      return null;
    }

    for (const dir of projectDirs) {
      const dirPath = join(projectsDir, dir.name);
      let files;
      try {
        files = readdirSync(dirPath).filter(f => f.endsWith('.jsonl'));
      } catch {
        continue;
      }

      for (const f of files) {
        const fp = join(dirPath, f);
        try {
          const st = statSync(fp);
          if (st.mtimeMs > newestMtime) {
            newestMtime = st.mtimeMs;
            newest = fp;
          }
        } catch {
          continue;
        }
      }
    }

    return newest;
  }

  /**
   * Parse new lines from the file starting at the tracked position.
   */
  _processNewLines() {
    if (!this.filePath) return;

    let content;
    try {
      content = readFileSync(this.filePath, 'utf-8');
    } catch {
      return;
    }

    const newContent = content.slice(this.filePosition);
    this.filePosition = content.length;

    if (!newContent.trim()) return;

    const lines = newContent.split('\n').filter(Boolean);
    let updated = false;

    for (const line of lines) {
      // Skip progress/snapshot lines
      if (line.includes('"type":"progress"') ||
          line.includes('"type":"file-history-snapshot"') ||
          line.includes('"type":"queue-operation"')) {
        continue;
      }

      let event;
      try {
        event = JSON.parse(line);
      } catch {
        continue;
      }

      // Track start time
      if (event.timestamp && !this.data.startedAt) {
        this.data.startedAt = event.timestamp;
      }

      // Assistant messages with token data
      if (event.type === 'assistant' && event.message?.role === 'assistant') {
        const msgId = event.message.id;
        if (msgId && this.seenMessageIds.has(msgId)) continue;
        if (msgId) this.seenMessageIds.add(msgId);

        this.data.turnCount++;
        updated = true;

        // Model
        if (event.message.model) {
          this.data.model = event.message.model;
        }

        // Tokens
        const usage = event.message.usage;
        if (usage) {
          this.data.tokens.input += usage.input_tokens || 0;
          this.data.tokens.output += usage.output_tokens || 0;
          this.data.tokens.cacheCreation += usage.cache_creation_input_tokens || 0;
          this.data.tokens.cacheRead += usage.cache_read_input_tokens || 0;
          this.data.tokens.total = this.data.tokens.input + this.data.tokens.output +
            this.data.tokens.cacheCreation + this.data.tokens.cacheRead;
        }

        // Tool calls
        const content = event.message.content;
        if (Array.isArray(content)) {
          for (const block of content) {
            if (block.type === 'tool_use') {
              this.data.toolCallCount++;
              this.data.toolsUsed.add(block.name || 'unknown');
            }
          }
        }
      }
    }

    if (updated) {
      this.emit('update', { ...this.data, toolsUsed: [...this.data.toolsUsed] });
    }
  }

  /**
   * Start watching the active JSONL file.
   */
  start() {
    this.filePath = this._findActiveFile();
    if (!this.filePath) {
      this.emit('error', new Error('No active JSONL file found.'));
      return;
    }

    // Read initial content to set position
    try {
      const content = readFileSync(this.filePath, 'utf-8');
      this.filePosition = content.length;
    } catch {
      this.filePosition = 0;
    }

    this.emit('watching', this.filePath);

    this.watcher = watch(this.filePath, { persistent: true }, (eventType) => {
      if (eventType === 'change') {
        this._processNewLines();
      }
    });

    this.watcher.on('error', (err) => {
      this.emit('error', err);
    });
  }

  /**
   * Stop watching.
   */
  stop() {
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
  }
}

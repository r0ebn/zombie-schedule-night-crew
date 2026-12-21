import { createHash } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';

export class Checkpoint {
  constructor(filePath) {
    this.filePath = filePath;
    this.state = {
      step: 0,
      done: [],
      pending: [],
      lastHash: 'genesis',
    };
  }

  async load() {
    try {
      const raw = await readFile(this.filePath, 'utf8');
      const data = JSON.parse(raw);
      this.state = {
        step: typeof data.step === 'number' ? data.step : 0,
        done: Array.isArray(data.done) ? data.done : [],
        pending: Array.isArray(data.pending) ? data.pending : [],
        lastHash: typeof data.lastHash === 'string' ? data.lastHash : 'genesis',
      };
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        this.state = {
          step: 0,
          done: [],
          pending: [],
          lastHash: 'genesis',
        };
      } else {
        throw err;
      }
    }
    return this.state;
  }

  async save() {
    const tmpPath = `${this.filePath}.tmp`;
    await writeFile(tmpPath, JSON.stringify(this.state, null, 2), 'utf8');
    await rename(tmpPath, this.filePath);
  }

  markDone(key) {
    if (!this.state.done.includes(key)) {
      this.state.done.push(key);
    }
  }

  isDone(key) {
    return this.state.done.includes(key);
  }

  markPending(key) {
    if (!this.state.pending.includes(key)) {
      this.state.pending.push(key);
    }
  }

  isPending(key) {
    return this.state.pending.includes(key);
  }

  clearPending(key) {
    this.state.pending = this.state.pending.filter((k) => k !== key);
  }

  nextStep() {
    this.state.step += 1;
    return this.state.step;
  }

  appendLog(entry) {
    const prevHash = this.state.lastHash;
    const hash = createHash('sha256')
      .update(prevHash + JSON.stringify(entry))
      .digest('hex');
    this.state.lastHash = hash;

    return {
      ts: new Date().toISOString(),
      step: this.state.step,
      ...entry,
      prevHash,
      hash,
    };
  }
}

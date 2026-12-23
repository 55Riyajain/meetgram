import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import {
  mlRegistry,
  type ClassificationResult,
  type DatasetSample,
  type DomainTrainingReport,
  type ExpertDomain,
} from './trainer.ts';

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
}

class PythonMLBridge {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private ready = false;
  private nextId = 1;
  private pending = new Map<number, PendingRequest>();
  private bootPromise: Promise<boolean> | null = null;

  private startWorker(): Promise<boolean> {
    if (this.bootPromise) return this.bootPromise;

    this.bootPromise = new Promise<boolean>((resolve) => {
      try {
        const scriptPath = path.resolve(process.cwd(), 'server', 'ml', 'ml_engine.py');
        const proc = spawn('python3', ['-u', scriptPath, '--serve'], {
          stdio: ['pipe', 'pipe', 'pipe'],
        });
        this.proc = proc;

        const rl = readline.createInterface({ input: proc.stdout });
        let resolvedBoot = false;

        rl.on('line', (line) => {
          if (!line.trim()) return;
          try {
            const msg = JSON.parse(line);
            if (msg.ready && !resolvedBoot) {
              this.ready = true;
              resolvedBoot = true;
              resolve(true);
              return;
            }
            if (typeof msg.id === 'number' && this.pending.has(msg.id)) {
              const req = this.pending.get(msg.id)!;
              this.pending.delete(msg.id);
              if (msg.ok) {
                req.resolve(msg.result);
              } else {
                req.reject(new Error(msg.error || 'Python ML worker error'));
              }
            }
          } catch {
            // Ignore malformed stdout lines
          }
        });

        proc.stderr.on('data', (chunk) => {
          console.error('[python-ml stderr]:', chunk.toString());
        });

        proc.on('exit', () => {
          this.ready = false;
          this.proc = null;
          this.bootPromise = null;
          for (const [, req] of this.pending.entries()) {
            req.reject(new Error('Python ML worker exited'));
          }
          this.pending.clear();
          if (!resolvedBoot) {
            resolvedBoot = true;
            resolve(false);
          }
        });

        proc.on('error', () => {
          this.ready = false;
          this.proc = null;
          this.bootPromise = null;
          if (!resolvedBoot) {
            resolvedBoot = true;
            resolve(false);
          }
        });
      } catch {
        this.bootPromise = null;
        resolve(false);
      }
    });

    return this.bootPromise;
  }

  private async invoke<T>(action: string, payload: Record<string, unknown>): Promise<T> {
    const isUp = this.ready || (await this.startWorker());
    if (!isUp || !this.proc) {
      throw new Error('Python worker unavailable');
    }

    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
      });
      this.proc!.stdin.write(JSON.stringify({ id, action, ...payload }) + '\n');
    });
  }

  public async getStatus(domain?: string): Promise<{
    engine?: string;
    datasets?: Array<{ domain: string; filename: string; label: string; rowCount: number; intentCount: number }>;
    reports: DomainTrainingReport[];
    samples: DatasetSample[];
  }> {
    try {
      return await this.invoke('status', { domain });
    } catch {
      const fallbackDomain = domain === 'interview' || domain === 'custom' ? domain : 'healthcare';
      return {
        reports: mlRegistry.getReports(),
        samples: mlRegistry.getDatasetSamples(fallbackDomain).slice(0, 120),
      };
    }
  }

  public async retrainAll(customExamples: DatasetSample[] = []): Promise<{
    engine?: string;
    reports: DomainTrainingReport[];
    retrainedWithCustomCount: number;
  }> {
    try {
      return await this.invoke('retrain', { customExamples });
    } catch {
      mlRegistry.retrainAll(customExamples);
      return {
        reports: mlRegistry.getReports(),
        retrainedWithCustomCount: customExamples.length,
      };
    }
  }

  public async classify(
    text: string,
    domain: string,
    customExamples: DatasetSample[] = []
  ): Promise<ClassificationResult> {
    try {
      return await this.invoke<ClassificationResult>('classify', {
        text,
        domain,
        customExamples,
      });
    } catch {
      const fallbackDomain: ExpertDomain = domain === 'interview' || domain === 'custom' ? domain : 'healthcare';
      return mlRegistry.classify(text, fallbackDomain, customExamples);
    }
  }
}

export const pythonMlBridge = new PythonMLBridge();

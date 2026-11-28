import { parseBlocks, type PreviewBlock } from './parse';

export interface ParseRequest {
  id: number;
  text: string;
}

/** `json` is null when the previous result already carried that block, so the main thread copies only new blocks. */
export type WireBlock = Omit<PreviewBlock, 'json'> & { json: string | null };

export interface ParseResult {
  id: number;
  blocks: WireBlock[];
}

/** The worker side: parses only the newest of the requests that queued up, and sends each block's JSON once. */
export function createParseService(
  post: (result: ParseResult) => void,
  schedule: (run: () => void) => void = (run) => setTimeout(run, 0),
  parse: (text: string) => PreviewBlock[] = parseBlocks,
): (request: ParseRequest) => void {
  let sent = new Set<string>();
  let pending: ParseRequest | null = null;

  const run = () => {
    const request = pending!;
    pending = null;
    const next = new Set<string>();
    const blocks = parse(request.text).map((block) => {
      next.add(block.key);
      return sent.has(block.key) ? { ...block, json: null } : block;
    });
    sent = next;
    post({ id: request.id, blocks });
  };

  return (request) => {
    const idle = !pending;
    pending = request;
    if (idle) schedule(run);
  };
}

export interface ParserWorker {
  postMessage(request: ParseRequest): void;
  terminate(): void;
  onmessage: ((event: MessageEvent<ParseResult>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
}

// Small documents parse faster than a worker round trip, and stay in sync with the editor on tab switches.
export const SYNC_LIMIT = 20_000;

/** The main-thread side: delivers blocks for the newest text only, from the worker or, for small text, at once. */
export class PreviewParser {
  private worker: ParserWorker | null = null;
  private broken = false;
  private latestId = 0;
  private latestText = '';
  // Holds exactly the blocks of the worker's last result, mirroring the worker's `sent` set.
  private cache = new Map<string, string>();

  constructor(
    private readonly onBlocks: (blocks: PreviewBlock[]) => void,
    private readonly createWorker: () => ParserWorker | null,
  ) {}

  update(text: string) {
    const id = ++this.latestId;
    this.latestText = text;
    const worker = text.length > SYNC_LIMIT ? this.connect() : null;
    if (worker) worker.postMessage({ id, text });
    else this.onBlocks(parseBlocks(text));
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.cache.clear();
  }

  private connect(): ParserWorker | null {
    if (this.worker || this.broken) return this.worker;
    const worker = this.createWorker();
    if (!worker) {
      this.broken = true;
      return null;
    }
    worker.onmessage = (event) => this.receive(event.data);
    worker.onerror = (event) => {
      event.preventDefault();
      this.broken = true;
      this.dispose();
      this.onBlocks(parseBlocks(this.latestText));
    };
    this.worker = worker;
    return worker;
  }

  private receive(result: ParseResult) {
    const next = new Map<string, string>();
    const blocks = result.blocks.map((block) => {
      // The cached string keeps its identity, so the block's memoized render holds.
      const json = this.cache.get(block.key) ?? block.json!;
      next.set(block.key, json);
      return { ...block, json };
    });
    this.cache = next;
    if (result.id === this.latestId) this.onBlocks(blocks);
  }
}

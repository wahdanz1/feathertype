import { describe, expect, it, vi } from 'vitest';
import { parseBlocks, type PreviewBlock } from './parse';
import { createParseService, PreviewParser, SYNC_LIMIT, type ParseRequest, type ParseResult, type ParserWorker } from './protocol';
import { generateMarkdown } from './sampleMarkdown';

const big = generateMarkdown(SYNC_LIMIT * 2);
const keys = (blocks: { key: string }[]) => blocks.map((b) => b.key);

describe('createParseService', () => {
  it('parses only the newest of the requests that queued up', () => {
    const queue: (() => void)[] = [];
    const post = vi.fn();
    const parse = vi.fn(parseBlocks);
    const receive = createParseService(post, (run) => queue.push(run), parse);

    receive({ id: 1, text: '# one' });
    receive({ id: 2, text: '# two' });
    receive({ id: 3, text: '# three' });
    queue.splice(0).forEach((run) => run());

    expect(parse.mock.calls).toEqual([['# three']]);
    expect(post.mock.calls.map(([r]) => r.id)).toEqual([3]);
  });

  it('sends the JSON of each block only until the main thread has it', () => {
    const results: ParseResult[] = [];
    const receive = createParseService((r) => results.push(r), (run) => run());

    receive({ id: 1, text: 'a\n\nb\n\nc' });
    receive({ id: 2, text: 'a\n\nB\n\nc' });

    expect(results[0].blocks.every((b) => b.json !== null)).toBe(true);
    expect(results[1].blocks.map((b) => b.json !== null)).toEqual([false, true, false]);
  });
});

class FakeWorker implements ParserWorker {
  onmessage: ParserWorker['onmessage'] = null;
  onerror: ParserWorker['onerror'] = null;
  requests: ParseRequest[] = [];
  terminated = false;
  private service = createParseService((result) => this.outbox.push(result), (run) => run());
  private outbox: ParseResult[] = [];

  postMessage(request: ParseRequest) {
    this.requests.push(request);
    this.service(request);
  }
  terminate() {
    this.terminated = true;
  }
  /** Delivers the oldest unanswered result. */
  deliver() {
    this.onmessage!({ data: this.outbox.shift()! } as MessageEvent<ParseResult>);
  }
}

function setup() {
  const worker = new FakeWorker();
  const onBlocks = vi.fn<(blocks: PreviewBlock[]) => void>();
  const parser = new PreviewParser(onBlocks, () => worker);
  return { worker, onBlocks, parser };
}

describe('PreviewParser', () => {
  it('parses small text at once, without a worker', () => {
    const { worker, onBlocks, parser } = setup();
    parser.update('# small');
    expect(worker.requests).toEqual([]);
    expect(keys(onBlocks.mock.calls[0][0])).toEqual(keys(parseBlocks('# small')));
  });

  it('drops a result when newer text was sent after it', () => {
    const { worker, onBlocks, parser } = setup();
    parser.update(big);
    parser.update(`${big} more`);
    worker.deliver();
    expect(onBlocks).not.toHaveBeenCalled();

    worker.deliver();
    expect(keys(onBlocks.mock.calls[0][0])).toEqual(keys(parseBlocks(`${big} more`)));
  });

  it('drops a pending worker result once small text was parsed on the main thread', () => {
    const { worker, onBlocks, parser } = setup();
    parser.update(big);
    parser.update('# cut');
    worker.deliver();
    expect(onBlocks.mock.calls.map(([blocks]) => keys(blocks))).toEqual([keys(parseBlocks('# cut'))]);
  });

  it('fills in blocks the worker sent before, keeping the same strings', () => {
    const { worker, onBlocks, parser } = setup();
    parser.update(big);
    worker.deliver();
    parser.update(`${big}!`);
    worker.deliver();

    const [first, second] = onBlocks.mock.calls.map(([blocks]) => blocks);
    const expected = parseBlocks(`${big}!`);
    expect(second.map((b) => b.json)).toEqual(expected.map((b) => b.json));
    expect(second[0].json).toBe(first[0].json);
  });

  it('falls back to parsing on the main thread when the worker fails', () => {
    const { worker, onBlocks, parser } = setup();
    parser.update(big);
    worker.onerror!({ preventDefault: () => {} } as ErrorEvent);

    expect(worker.terminated).toBe(true);
    expect(keys(onBlocks.mock.calls[0][0])).toEqual(keys(parseBlocks(big)));
    parser.update(`${big}!`);
    expect(worker.requests).toHaveLength(1);
    expect(onBlocks).toHaveBeenCalledTimes(2);
  });

  it('parses on the main thread when no worker can be created', () => {
    const onBlocks = vi.fn();
    new PreviewParser(onBlocks, () => null).update(big);
    expect(onBlocks).toHaveBeenCalledTimes(1);
  });
});

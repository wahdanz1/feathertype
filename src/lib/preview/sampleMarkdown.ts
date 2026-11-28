// Test input only: Markdown covering what the preview renders, and a generator for large documents.

export const FEATURES = [
  '# Heading 1\n\n## Heading 2\n\n### Heading 3\n\n#### Heading 4\n\n##### Heading 5\n\n###### Heading 6',
  'Setext heading\n===\n\nAnother\n---',
  'Plain *em* _em_ **strong** __strong__ ***both*** ~~strike~~ `code` and a hard  \nbreak\\\nand another.',
  '- one\n- two\n  - nested\n    1. deep\n- three\n\n* loose\n\n* list\n\n3. starts at three\n4. four',
  '- [ ] open task\n- [x] done task\n  - [ ] nested task',
  '| Left | Center | Right | None |\n| :--- | :---: | ---: | --- |\n| a | **b** | `c` | [d](https://d.example) |\n| e \\| pipe | | f |',
  '```ts\nconst x: number = 1;\n```\n\n```\nno language\n```\n\n    indented code\n\n~~~js title="meta"\nlet y;\n~~~',
  '> quote\n> > nested quote\n>\n> - list in quote',
  'A note[^1] and another[^note], reused[^1].\n\n[^1]: The first note.\n[^note]: A *named* note\n\n    with a second paragraph.',
  '[inline](https://example.com "Title") [rel](./notes.md) [anchor](#heading-1) [mail](mailto:hi@example.com) [tel](tel:123) [js](javascript:alert(1)) [file](file:///C:/x.md) [data](data:text/html,x) <https://auto.example> www.gfm.example and hi@example.com',
  '[ref link][ref] and [collapsed][] and [shortcut]\n\n[ref]: https://ref.example "Ref"\n[collapsed]: https://collapsed.example\n[shortcut]: /shortcut',
  '![alt text](https://img.example/a.png "Image") ![bad](javascript:alert(1)) ![ref image][img]\n\n[img]: ./local.png',
  '<div class="raw">raw <b>html</b></div>\n\nInline <span style="color:red">span</span> and <!-- comment --> and <script>alert(1)</script>',
  'Entities &amp; &copy; &#169; &#x1F600; &nbsp; and escapes \\* \\_ \\`',
  '***\n\n---\n\n___',
  'Line one\nline two (soft break)\n\n\n\nAfter blank lines.',
  '1. item\n\n   para in item\n\n   ```\n   code in item\n   ```\n2. second',
  'Trailing text with no newline',
].join('\n\n');

export function generateMarkdown(target: number): string {
  const words = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua feather type markdown editor render'.split(' ');
  let seed = 1;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const w = (n: number) => Array.from({ length: n }, () => words[Math.floor(rnd() * words.length)]).join(' ');
  const parts: string[] = [];
  let length = 0;
  for (let i = 1; length < target; i++) {
    const blocks = [
      `## Section ${i}: ${w(4)}\n\n`,
      `${w(40)} with **bold ${w(2)}**, *italic*, \`inline code\` and a [link ${i}](https://example.com/page/${i}). ${w(30)}\n\n`,
      `- ${w(6)}\n- ${w(8)}\n  - nested ${w(5)}\n- [ ] task ${w(4)}\n- [x] done ${w(3)}\n\n`,
      `1. ${w(7)}\n2. ${w(5)}\n3. ${w(6)}\n\n`,
      `| Name | Value | Notes |\n| --- | ---: | --- |\n${Array.from({ length: 5 }, (_, r) => `| ${w(1)} ${r} | ${Math.floor(rnd() * 1000)} | ${w(4)} |`).join('\n')}\n\n`,
      '```ts\n' + `function f${i}(x: number): number {\n  // ${w(5)}\n  return x * ${i} + ${Math.floor(rnd() * 100)};\n}\n` + '```\n\n',
      `> ${w(20)}\n\n`,
      `### Sub ${i}\n\n${w(50)}\n\n`,
    ];
    for (const block of blocks) {
      parts.push(block);
      length += block.length;
    }
  }
  return parts.join('').slice(0, target);
}

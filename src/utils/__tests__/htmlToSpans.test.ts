import { htmlToSpans } from '../htmlToSpans';

describe('htmlToSpans', () => {
  it('applies escaped markup like Java double fromHtml', () => {
    const spans = htmlToSpans('&lt;p&gt;Please read &lt;b&gt;carefully&lt;/b&gt; and &lt;u&gt;agree&lt;/u&gt;.&lt;/p&gt;');
    expect(spans).toEqual([
      { text: 'Please read ' },
      { text: 'carefully', bold: true },
      { text: ' and ' },
      { text: 'agree', underline: true },
      { text: '.' },
    ]);
  });

  it('applies plain markup', () => {
    expect(htmlToSpans('Hello <strong>there</strong><br/>Next &amp; last')).toEqual([
      { text: 'Hello ' },
      { text: 'there', bold: true },
      { text: '\nNext & last' },
    ]);
  });

  it('handles lists, nesting and entities', () => {
    const spans = htmlToSpans('<ul><li><b><u>One</u></b>&nbsp;x</li><li>Two</li></ul>');
    expect(spans.map(s => s.text).join('')).toBe('• One\u00a0x\n• Two');
    expect(spans[1]).toEqual({ text: 'One', bold: true, underline: true });
  });

  it('unwraps CDATA and applies the markup inside, with paragraph gaps', () => {
    const spans = htmlToSpans('<![CDATA[<h2>End User</h2><p><u>By using</u> this app.</p><p>Second</p>]]>');
    expect(spans).toEqual([
      { text: 'End User', bold: true },
      { text: '\n\n' },
      { text: 'By using', underline: true },
      { text: ' this app.\n\nSecond' },
    ]);
  });

  it('returns nothing for empty input', () => {
    expect(htmlToSpans(null)).toEqual([]);
    expect(htmlToSpans('')).toEqual([]);
  });
});

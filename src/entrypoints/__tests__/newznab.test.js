import { describe, it, expect, vi, afterEach } from 'vitest';
import newznab from '../newznab.content.js';

// Minimal stand-in for WXT's ContentScriptContext
const ctx = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  setInterval: (fn, ms) => setInterval(fn, ms),
  onInvalidated: () => () => {},
};

const guid = (n) => String(n).repeat(32);

// The shape of an nzbplanet.net search page after its redesign: a results table,
// plus the same results again as mobile cards whose download link is not in a <td>.
const nzbplanetPage = `
  <input type="hidden" name="UID" value="123" />
  <input type="hidden" name="RSSTOKEN" value="abcdef" />
  <div class="nzb_multi_operations">
    <input type="button" class="nzb_multi_operations_download" value="Download NZBs" />
  </div>
  <table id="browsetable">
    <tr><th class="br-col-links" style="width:4.1%">Links</th></tr>
    <tr id="gui${guid(1)}">
      <td><a href="/browse?t=3040" title="Browse Audio > Lossless">Audio > Lossless</a></td>
      <td class="icons">
        <div class="icon icon_nzb">
          <a id="download_nzb_icon_${guid(1)}" href="/getnzb/${guid(1)}/Some.Release">&nbsp;</a>
        </div>
      </td>
      <td class="check"><input type="checkbox" class="nzb_check" value="${guid(1)}" /></td>
    </tr>
  </table>
  <div class="br-mobile-cards">
    <div class="br-card" id="gui${guid(1)}">
      <div class="br-card-meta">
        <a class="br-card-chip" href="/browse?t=5040" title="Browse TV > HD">HD</a>
      </div>
      <div class="br-card-actions">
        <a class="br-mob-dl" href="/getnzb/${guid(1)}/Some.Release">dl</a>
      </div>
    </div>
  </div>
`;

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('Newznab adapter on nzbplanet.net', () => {
  it('adds 1-click links to table rows and mobile cards, and the multi-download button', async () => {
    window.happyDOM.setURL('https://nzbplanet.net/search/test');
    document.body.innerHTML = nzbplanetPage;
    const sent = [];
    vi.spyOn(browser.runtime, 'sendMessage').mockImplementation(async (message) => {
      sent.push(message);
      return { success: true };
    });
    const error = vi.spyOn(console, 'error');

    newznab.main(ctx);
    await vi.waitFor(() => {
      expect(
        document.querySelectorAll('.nzb_multi_operations .NZBUnityButton'),
      ).not.toHaveLength(0);
    });

    expect(error).not.toHaveBeenCalled();
    const links = [...document.querySelectorAll('a.NZBUnityLink')];
    expect(links).toHaveLength(2);

    // The theme turns links inside div.icon_nzb into invisible overlays, so ours sits
    // beside that box, and the fixed-layout Links column is widened to fit it.
    expect(links[0].closest('.icon_nzb')).toBeNull();
    expect(links[0].nextElementSibling?.classList.contains('icon_nzb')).toBe(true);
    expect(document.querySelector('th.br-col-links').style.width).toBe('72px');

    // The mobile card link takes its category from the card, not a table row
    links[1].dispatchEvent(new Event('click'));
    await vi.waitFor(() => expect(sent.some((m) => m.addUrl)).toBe(true));
    const { addUrl } = sent.find((m) => m.addUrl);
    expect(addUrl.options.category).toBe('TV');
    expect(addUrl.url).toBe(
      `https://nzbplanet.net/api?t=get&i=123&apikey=abcdef&guid=${guid(1)}&id=${guid(1)}`,
    );
  });
});

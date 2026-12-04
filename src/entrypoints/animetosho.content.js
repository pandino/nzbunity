import { defineContentScript } from '#imports';
import { browser } from 'wxt/browser';
import { Content } from '~/Content';
import '~/assets/content.css';
export default defineContentScript({
  matches: ['*://*.animetosho.net/*'],
  main(ctx) {
    new AnimeToshoContent(ctx);
  },
});
class AnimeToshoContent extends Content {
  get id() {
    return 'animetosho';
  }

  /**
   * Derive a readable NZB name from the URL. Without one, downloaders name the job
   * from the URL path, which leaves it percent-encoded.
   * @param {string} href
   * @returns {string}
   */
  getNzbName(href) {
    const parsed = new URL(href);
    const raw =
      parsed.searchParams.get('filename') ?? parsed.pathname.split('/').pop() ?? '';
    try {
      return decodeURIComponent(raw).replace(/\.nzb(\.gz)?$/i, '');
    } catch {
      return raw.replace(/\.nzb(\.gz)?$/i, '');
    }
  }

  initializeLinks = () => {
    for (const el of document.querySelectorAll('a[href*="/nzb/"]')) {
      const a = el;
      // storage.animetosho.net serves gzip data as application/octet-stream, and the
      // URL without .gz 404s, so a URL add hands the downloader an unreadable file.
      // The background script fetches and unpacks it, then uploads the NZB.
      const url = a.href;
      const filename = `${this.getNzbName(url)}.nzb`;
      const link = this.createLink({
        styles: {
          margin: '0 0 0 3px',
          'vertical-align': 'middle',
        },
      });
      link.setAttribute('href', url);
      link.addEventListener(
        'click',
        async (event) => {
          event.preventDefault();
          console.info(`[NZB Unity] Adding file: ${url}`);
          link.dispatchEvent(new Event('nzb.pending'));
          const res = await browser.runtime
            .sendMessage({ fetchAndAddFile: { url, filename } })
            .catch((err) => ({ success: false, error: String(err) }));
          this.ctx.setTimeout(() => {
            link.dispatchEvent(new Event(res?.success ? 'nzb.success' : 'nzb.failure'));
          }, 500);
        },
        false,
      );
      if (this.replaceLinks) {
        a.replaceWith(link);
      } else {
        a.insertAdjacentElement('afterend', link);
      }
    }
  };
}

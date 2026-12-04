import { defineContentScript } from '#imports';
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
   * Derive a readable NZB name from the URL. Without one, NZBGet names the job from
   * the URL path, which leaves it percent-encoded.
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
      const url = a.href.replace(/\.gz$/, '');
      const name = this.getNzbName(url);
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
          link.dispatchEvent(new Event('nzb.pending'));
          const res = await this.addUrl(url, { name });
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

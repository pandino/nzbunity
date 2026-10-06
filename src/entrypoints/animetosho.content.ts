import { defineContentScript } from 'wxt/sandbox';
import { Content } from '~/Content';

export default defineContentScript({
  matches: ['*://*.animetosho.org/*'],
  main(ctx) {
    new AnimeToshoContent(ctx);
  },
});

class AnimeToshoContent extends Content {
  get id() {
    return 'animetosho';
  }

  /**
   * Derive a readable NZB name from the URL. Without this, downloaders that
   * name the job from the URL path (e.g. NZBGet) end up with a percent-encoded name.
   */
  getNzbName(href: string): string {
    const raw = new URL(href).pathname.split('/').pop() ?? '';
    return decodeURIComponent(raw).replace(/\.nzb(\.gz)?$/, '');
  }

  initializeLinks = () => {
    for (const el of document.querySelectorAll('a[href*="/nzbs/"]')) {
      const a = el as HTMLAnchorElement;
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

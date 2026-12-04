import { defineContentScript } from '#imports';
import { Content } from '~/Content';
import '~/assets/content.css';
const autoLoadHosts = [
  'newz-complex.org',
  'ninjacentral.co.za',
  'miatrix.com',
  'nzbplanet.net',
  'oznzb.com',
];
export default defineContentScript({
  // Automatically load on these sites (still allows hotkey loading)
  matches: autoLoadHosts.map((host) => `*://*.${host}/*`),
  main(ctx) {
    new NewznabContent(ctx);
  },
});
class NewznabContent extends Content {
  get id() {
    return 'newznab';
  }

  /**
   * @override
   * @returns {Array<'uid' | 'apikey'>}
   */
  get requiredCredentials() {
    // The newznab API's t=get only needs the key; i= is for RSS
    return ['apikey'];
  }

  get uid() {
    return document.querySelector('[name="UID" i]')?.getAttribute('value') ?? '';
  }

  get apikey() {
    return document.querySelector('[name="RSSTOKEN" i]')?.getAttribute('value') ?? '';
  }

  getNzbUrl(id) {
    return `${this.apiurl}?t=get&i=${this.uid}&apikey=${this.apikey}&guid=${id}&id=${id}`;
  }

  getCategory(el) {
    // nzbplanet.net also renders each result as a mobile card (div.br-card)
    const [, category] = el
      .closest('tr, .br-card')
      ?.querySelector('[href^="/browse?t"]')
      ?.getAttribute('title')
      ?.replace(/^Browse /, '')
      ?.match(/^(\w+)/) ?? [, ''];
    return category;
  }

  async ready() {
    this._apiurl = `${window.location.origin}/api`;

    // Site specific api urls
    if (/newz-complex\.org/i.test(window.location.host)) {
      this._apiurl = `${window.location.origin}/www/api`;
    }
    if (/oznzb\.com/i.test(window.location.host)) {
      this._apiurl = `${window.location.protocol}//api.oznzb.com/api`;
    }

    // warn on missing parms
    this.debug(`[NZB Unity] ready()`, { uid: this.uid, apikey: this.apikey });
    if (!this.uid) console.warn(`[NZB Unity] Unable to find username`);
    if (!this.apikey) console.warn(`[NZB Unity] Unable to find apikey`);
    if (!this.uid || !this.apikey) {
      this.toast(
        'NZB Unity: Unable to find UID or API key (this may not be a Newznab site)!',
      );
      return false;
    }
    if (!autoLoadHosts.some((host) => window.location.host.includes(host))) {
      // If not auto loading, script was injected by the user, so give some feedback
      this.toast('NZB Unity: 1-click activated for this page!');
    }
  }

  initializeLinks = () => {
    // nzbplanet's results table has a fixed layout, so column widths come from the
    // header; widen the Links column to fit our link beside the site's icons.
    if (/nzbplanet\.net/i.test(window.location.host)) {
      for (const th of document.querySelectorAll('#browsetable th.br-col-links')) {
        th.style.width = '72px';
      }
    }

    // Create direct download links on individual items
    for (const el of document.querySelectorAll('a[href^="/getnzb/"]')) {
      const a = el;
      const [, id] = a.href.match(/\/getnzb\/(\w+)/i) ?? [, ''];
      const url = this.getNzbUrl(id);
      const category = this.getCategory(a);
      const link = this.createAddUrlLink({
        url,
        category,
      });
      const isNzbplanet = /nzbplanet\.net/i.test(window.location.host);
      // nzbplanet's theme makes any link directly inside div.icon_nzb an invisible
      // 16px overlay (position: absolute; inset: 0; font-size: 0), so place ours
      // next to that box rather than inside it.
      const target = (isNzbplanet && a.closest('div.icon_nzb')) || a;
      if (this.replaceLinks) {
        target.replaceWith(link);
      } else {
        if (isNzbplanet && a.closest('td')) {
          link.style.margin = '0 4px 0 0';
          link.style.verticalAlign = 'middle';
        } else {
          link.style.margin = '0 .2em 0 .5em';
        }
        target.insertAdjacentElement('beforebegin', link);
      }
    }

    // Create download all buttons
    for (const el of document.querySelectorAll('.nzb_multi_operations_download')) {
      const button = this.createButton();
      button.addEventListener('click', async (e) => {
        e.preventDefault();
        this.addUrlsFromElementsAndNotify(
          button,

          // Get all the checked checkboxes
          document.querySelectorAll('#browsetable .nzb_check:checked'),

          // Get the ID from each checkbox
          (el) => el.value,

          // Get the category from each checkbox
          (el) => this.getCategory(el),
        );
      });

      // el.insertAdjacentElement('beforebegin', button);
      if (el.parentElement?.classList.contains('btn-group')) {
        button.style.margin = '0.2em';
        el.parentElement?.insertAdjacentElement('beforebegin', button);
      } else {
        el.insertAdjacentElement('beforebegin', button);
      }
    }
  };
}

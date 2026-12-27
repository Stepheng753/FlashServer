import { useInsertionEffect } from 'react';
import mobileCss from '../styles/mobile.css?inline';

/** Only the current page's stylesheets apply: they share selectors such as `body` and `.data-table`. */
export function usePageStyles(...sheets: string[]): void {
  const css = [...sheets, mobileCss].join('\n');
  useInsertionEffect(() => {
    let tag = document.getElementById('page-styles');
    if (!tag) {
      tag = document.createElement('style');
      tag.id = 'page-styles';
      document.head.appendChild(tag);
    }
    tag.textContent = css;
  }, [css]);
}

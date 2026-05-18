import { useEffect } from 'react';

/**
 * Set the document title for the current page.
 *
 * @param {string} title — Page-specific title. Pass empty string or falsy
 *   for the base "PackCatalog" title (used on the home page).
 */
export default function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | PackCatalog` : 'PackCatalog';
  }, [title]);
}

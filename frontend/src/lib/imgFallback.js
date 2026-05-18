/**
 * Shared image error handler — replaces broken src with a placeholder SVG.
 * Usage: <img onError={handleImgError} ... />
 */
const PLACEHOLDER = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" fill="none">' +
  '<rect width="400" height="400" fill="#F3F4F6"/>' +
  '<text x="200" y="210" text-anchor="middle" font-family="system-ui" font-size="14" fill="#9CA3AF">Image unavailable</text>' +
  '</svg>'
);

export function handleImgError(e) {
  e.currentTarget.src = PLACEHOLDER;
  e.currentTarget.onerror = null; // prevent infinite loop
}

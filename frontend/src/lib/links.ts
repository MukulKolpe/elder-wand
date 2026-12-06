/**
 * Props for a link that leaves the site: it opens in a new tab, so the visitor keeps their place
 * here, and the other page gets no handle on this one.
 */
export const NEW_TAB = { target: "_blank", rel: "noopener noreferrer" } as const;

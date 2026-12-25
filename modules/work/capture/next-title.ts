/** What stays in a capture field once `sent` is saved: a title typed on behind it, or instead of it, while it was on its way. */
export const nextTitle = (typed: string, sent: string): string => (typed.startsWith(sent) ? typed.slice(sent.length).trimStart() : typed);

import type { HelpService } from './helpContent';

/** Opens the Help Centre from anywhere. `page` is an answer id, `topic-…`, `contact`, or empty for the start page. */
export const OPEN_HELP_EVENT = 'sportech_open_help';
export interface OpenHelpDetail { page?: string; service?: HelpService }

export function openHelp(page = 'home', service?: HelpService): void {
  window.dispatchEvent(new CustomEvent<OpenHelpDetail>(OPEN_HELP_EVENT, { detail: { page, service } }));
}

/** Old places in the Shop still name the help pages this way. */
export const SHOP_HELP_PAGES: Record<string, string> = {
  order: 'place-order', track: 'order-status', returns: 'returns', warranty: 'warranty',
  faqs: 'topic-shop', live_help: 'contact', whatsapp: 'contact', message: 'contact',
};

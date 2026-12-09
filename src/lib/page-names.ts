import type { Page } from './types';
import type { CatalogueKey } from './localized-text';

/** Every page's name, for a button that opens one or text that names it; a page's id is a setting and stays English. */
export const pageNameKeys: Readonly<Record<Page, CatalogueKey>> = {
  Navigation: 'navigation:pages.navigation',
  Powerplay: 'navigation:pages.powerplay',
  'Combat Operations': 'navigation:pages.combatOperations',
  Commodities: 'navigation:pages.commodities',
  'Market Alerts': 'navigation:pages.marketAlerts',
  'Galaxy Map': 'navigation:pages.galaxyMap',
  Data: 'commander:shipTerms.records.page.data',
  'Fleet Carrier': 'navigation:pages.fleetCarrier',
  Dashboard: 'navigation:pages.dashboard',
  Materials: 'navigation:pages.materials',
  'Ships & Builds': 'navigation:pages.shipsBuilds',
  Components: 'commander:shipTerms.records.page.components',
  Traders: 'common:stationServices.label.traders',
  Engineers: 'navigation:aria.engineers',
  'Live Galaxy': 'navigation:aria.liveGalaxy',
  'HGE Finder': 'navigation:pages.hgeFinder',
  Mining: 'navigation:pages.mining',
  Explorer: 'navigation:pages.explorer',
  Missions: 'navigation:pages.missions',
  'AI Search': 'navigation:pages.aiSearch',
  Settings: 'navigation:settings',
};

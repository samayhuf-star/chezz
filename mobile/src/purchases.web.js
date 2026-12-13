// Browser build: there are no in-app purchases on the web, so Chesz Pro can only be bought in the mobile apps.
import { PRODUCTS } from './config';
export const storeReady = () => false;
export async function initPurchases() {}
export const manageSubscriptions = async () => {};
const none = async () => ({ ok: false, error: 'Chesz Pro is sold in the iOS and Android apps.' });
export function usePro() { return { pro: false, plans: [], loading: false, unavailable: true, buy: none, restore: none }; }

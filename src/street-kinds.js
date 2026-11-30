// Street kinds as plain data, with no imports, so Node can read them
// (scripts/learn.test.mjs; pois.js and streetscape.js pull in three and city.js).
// SIGN_ICON: POI kind -> icon index of the shop-sign atlas (pois.js).
// FURNITURE_TYPES: the street furniture types of streetscape.js, in the order
// of its FURNITURE map; that order sets the layer order, and a FURNITURE key
// missing here makes put() throw inside build().
export const SIGN_ICON = { cafe: 0, restaurant: 1, fast_food: 2, bar: 3, pub: 3, wine: 3, ice_cream: 4, bakery: 5, pastry: 5, pharmacy: 6, toilets: 7, atm: 8, bank: 8, clothes: 9, gift: 9, supermarket: 9, books: 10, museum: 11, gallery: 11, information: 12, hotel: 13 };
export const FURNITURE_TYPES = ['tall', 'lantern', 'bench', 'bollard', 'table', 'umbrella', 'tree'];

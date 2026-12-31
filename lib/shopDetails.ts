/** Shop details printed on the invoice */
export interface ShopDetails {
  businessName: string;
  logo: string;
  tagline: string;
  address: string;
  phone: string;
  website: string;
  proprietor: string;
}

export const DEFAULT_LOGO = "/invoicelogo.png";

/**
 * Printed until Settings > General is saved for the first time, and when the
 * settings cannot be loaded. An empty business name means: the store's name.
 */
export const DEFAULT_SHOP: ShopDetails = {
  businessName: "",
  logo: "",
  tagline: "",
  address: "Senter More, Birganj, Dinajpur",
  phone: "01780516773",
  website: "www.bayajid.com",
  proprietor: "DMF MD BAYAJID BOSTAMI PRAN",
};

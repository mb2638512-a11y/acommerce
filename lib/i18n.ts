// UI language sirf interface ke liye hai — product naam/description
// hamesha English rehta hai (supplier asal data). Roman Urdu un users
// ke liye jo English kam parhte hain; default English.
export type Lang = "en" | "ur";
const dict = {
  en: {
    home: "Home", categories: "Categories", cart: "Cart", track: "Track",
    wishlist: "Wishlist", deals: "Deals", freeDelivery: "Free Delivery",
    vouchers: "Vouchers", recent: "Recently viewed", compare: "Compare",
    notifications: "Notifications", noNotifications: "No notifications yet",
    priceDrop: "Price dropped", orderUpdate: "Order update",
    updateAvailable: "New version available", markAllRead: "Mark all read",
    checkout: "Checkout", giftOrder: "This is a gift",
    giftRecipient: "Recipient name (optional)",
    giftMessage: "Gift card message (optional)",
    giftHidePrices: "Hide prices on the parcel note",
    giftNote: "We add your card message to the order note for packing. No extra charge.",
  },
  ur: {
    home: "Ghar", categories: "Categories", cart: "Tokri", track: "Order dekho",
    wishlist: "Pasand", deals: "Offers", freeDelivery: "Muft delivery",
    vouchers: "Vouchers", recent: "Abhi dekhe", compare: "Muqabla",
    notifications: "Khabrein", noNotifications: "Abhi koi khabar nahi",
    priceDrop: "Qeemat kam ho gayi", orderUpdate: "Order ki khabar",
    updateAvailable: "Naya version aa gaya", markAllRead: "Sab parh liya",
    checkout: "Order karo", giftOrder: "Ye tohfa hai",
    giftRecipient: "Jis ko bhejna hai us ka naam (optional)",
    giftMessage: "Tohfay ke card ka paigham (optional)",
    giftHidePrices: "Parcel note par qeemat na likho",
    giftNote: "Card ka paigham packing note mein jod denge. Koi extra paisa nahi.",
  },
} as const;
export type UiKey = keyof typeof dict.en;
export const translate = (lang: Lang, key: UiKey) => dict[lang][key] || dict.en[key];

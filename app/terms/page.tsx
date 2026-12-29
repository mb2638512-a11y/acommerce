import { PolicyPage } from "@/components/policy";
export const metadata={title:"Terms of Service — Museshop",description:"The terms that apply when you buy from Museshop."};
export default function Terms(){
 return <PolicyPage title="Terms of Service"
  intro="By placing an order on Museshop you agree to these terms. Please read them before ordering."
  sections={[
   {h:"Orders and payment",p:[
    "All orders are prepaid. Your order is confirmed once payment is received, and it is prepared and shipped after confirmation. Cash on Delivery is not available, as parcels ship directly to you. Prices are shown in US dollars unless stated otherwise, and delivery is free."]},
   {h:"Product information",p:[
    "We describe products as accurately as we can using the product information provided to us, including photos, sizes and specifications. Small differences in colour or packaging can occur. If a product is unavailable after you order, we will cancel that item and refund you in full."]},
   {h:"Delivery",p:[
    "Delivery estimates depend on the product, processing time and your country, and are not guaranteed dates. Import duty or local taxes charged by your country are your responsibility. Full details are in our Shipping Policy."]},
   {h:"Refunds and reships",p:[
    "If your parcel does not arrive, or you receive a wrong or damaged item, we will reship or refund as described in our Refund Policy. Refunds go back to your original payment method within 5–10 business days after approval."]},
   {h:"Your responsibilities",p:[
    "You are responsible for giving a complete and correct delivery address and phone number, for paying any customs charges in your country, and for using products lawfully and safely. Orders placed with false information may be cancelled."]},
   {h:"Liability",p:[
    "Museshop's liability for any order is limited to the amount you paid for that order. We are not responsible for delays or losses caused by customs authorities, delivery carriers, incorrect addresses provided by the customer, or events beyond our reasonable control."]},
   {h:"Changes to these terms",p:[
    "We may update these terms from time to time. The terms shown on this page at the time you place your order apply to that order."]},
  ]}/>;
}

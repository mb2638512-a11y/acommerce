import { PolicyPage } from "@/components/policy";
export const metadata={title:"Shipping Policy — Museshop",description:"Museshop delivery times, tracking and customs information."};
export default function ShippingPolicy(){
 return <PolicyPage title="Shipping Policy"
  intro="Museshop delivers to the countries listed at checkout. Orders are prepaid and ship directly to the address you give at checkout. Prices are shown in your country's currency; payment is taken in USD."
  sections={[
   {h:"Delivery time",p:[
    "Delivery time depends on the product, processing time, and your country. Each product page shows the delivery estimate for your country when it is available; otherwise the delivery time is confirmed after you order. Estimates are not guaranteed delivery dates — customs checks and local delivery services can add delays beyond our control."]},
   {h:"Delivery charge",p:[
    "Delivery fee is charged with your order and shown separately at checkout before you pay — it depends on the product and your country, and is free only where the supplier offers free shipping. The checkout total (products + delivery fee) is the total you pay us. Customs duty or local tax charged by your own country is extra (see below)."]},
   {h:"Order processing",p:[
    "Your order is prepared after your payment is confirmed. Once it ships, a tracking number is added to your order."]},
   {h:"Tracking",p:[
    "You can follow your order at any time on our Track order page using your order ID. Tracking updates come from the delivery carrier and may take a few days to appear after shipping."]},
   {h:"Customs duty and taxes",p:[
    "Depending on your country, your parcel may be subject to import duty, VAT or other local taxes when it arrives. These charges are set by your country's customs authority, are not included in our prices, and are the customer's responsibility. If customs charges are not paid and the parcel is returned or destroyed, we cannot refund the order."]},
   {h:"Address accuracy",p:[
    "Please make sure your delivery address and phone number are complete and correct at checkout. We ship exactly to the address provided. Parcels that cannot be delivered because of a wrong or incomplete address cannot be refunded; see our Refund Policy."]},
   {h:"Parcel does not arrive",p:[
    "If your parcel has not arrived within the estimated time and tracking shows no movement, contact us with your order ID. We will investigate and reship or refund your order as described in our Refund Policy."]},
  ]}/>;
}

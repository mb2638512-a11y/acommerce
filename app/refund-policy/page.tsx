import { PolicyPage } from "@/components/policy";
export const metadata={title:"Refund Policy — Museshop",description:"Museshop refund and reship policy for prepaid orders."};
export default function RefundPolicy(){
 return <PolicyPage title="Refund Policy"
  intro="All Museshop orders are prepaid. This policy explains when we refund or reship an order, and how refunds are paid."
  sections={[
   {h:"Parcel does not arrive",p:[
    "If your parcel has not arrived within the delivery estimate shown for your order and tracking shows it is lost or stuck with no movement, contact us with your order ID. We will check with our delivery partner and either reship your order or refund you in full — your choice."]},
   {h:"Wrong or damaged item",p:[
    "If you receive the wrong item, or an item that arrives damaged or not working, contact us within 7 days of delivery with your order ID and a clear photo of the item and packaging. We will reship the correct item or refund you in full. You do not need to return a wrong or damaged item unless we ask you to, and if we do, we cover the return cost."]},
   {h:"Change of mind",p:[
    "Because orders are prepared and shipped individually after payment, we cannot accept change-of-mind returns once an order has shipped. If your order has not shipped yet, contact us quickly and we will cancel and refund it in full."]},
   {h:"Wrong address given by the customer",p:[
    "Please check your name, address, city, country and phone number carefully at checkout. If a parcel cannot be delivered because the address or phone number given was wrong or incomplete, we cannot refund the order. If the parcel is returned to us, we can reship it once you confirm a correct address; an additional delivery charge may apply."]},
   {h:"How refunds are paid",p:[
    "Approved refunds are sent back to the original payment method you used at checkout. Refunds are processed within 5–10 business days after approval; your bank or payment provider may take additional time to show the money in your account."]},
   {h:"Customs charges",p:[
    "Import duties or taxes charged by your country are not refundable by Museshop, as they are collected by your local customs authority, not by us. See our Shipping Policy for details."]},
  ]}/>;
}

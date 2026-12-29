import { PolicyPage } from "@/components/policy";
export const metadata={title:"Privacy Policy — Museshop",description:"How Museshop collects, uses and protects your information."};
export default function PrivacyPolicy(){
 return <PolicyPage title="Privacy Policy"
  intro="This policy explains what information Museshop collects, why we collect it, and how we protect it."
  sections={[
   {h:"Information we collect",p:[
    "When you place an order we collect your name, phone number, delivery address, city and country, and the items you ordered. This information is needed to process, ship and support your order.",
    "Payment details such as card numbers are entered on our payment provider's secure checkout page. Museshop never sees or stores your full card number."]},
   {h:"How we use your information",p:[
    "We use your information only to process and deliver your order, provide tracking and customer support, handle refunds, and prevent fraud. We do not sell your personal information, and we do not use it for unrelated marketing."]},
   {h:"Who we share it with",p:[
    "Your name, address and phone number are shared with our fulfilment and delivery partners only so your parcel can be prepared and delivered to you. Payment information is handled by our payment providers under their own privacy policies. We may disclose information if required by law."]},
   {h:"How long we keep it",p:[
    "Order records are kept as long as needed for delivery, refunds, accounting and legal obligations, after which they are deleted or anonymised."]},
   {h:"Your rights",p:[
    "You may ask us to show, correct or delete the personal information we hold about you, subject to legal record-keeping requirements. Contact us with your order ID so we can identify your records."]},
   {h:"Cookies",p:[
    "Museshop uses only the browser storage needed for basic store functions such as your cart and wishlist. We do not use advertising trackers."]},
  ]}/>;
}

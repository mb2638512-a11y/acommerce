import Link from "next/link";
export const metadata = { title: "Offline", robots: { index: false } };
export default function Offline() {
  return <div className="mt-16 text-center">
    <p className="text-5xl font-black grad-text">Museshop</p>
    <h1 className="mt-4 text-xl font-black">You are offline</h1>
    <p className="mt-2 text-sm text-zinc-500">Check your connection and try again.
      Your cart and wishlist are saved on this device.</p>
    <Link href="/" className="mt-5 inline-block grad text-white font-black rounded-full px-6 h-11 leading-[44px]">Try again</Link>
  </div>;
}

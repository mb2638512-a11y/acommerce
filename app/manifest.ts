import type { MetadataRoute } from "next";
// Android install icon PNG hona chahiye (SVG par purana sada M aata tha).
// PNG runtime routes se bante hain: /icon192.png, /icon512.png.
export default function manifest(): MetadataRoute.Manifest { return { name:"Museshop", short_name:"Museshop", description:"Museshop online store.", start_url:"/", display:"standalone", background_color:"#faf9fc", theme_color:"#6d28d9", icons:[{src:"/icon192.png",sizes:"192x192",type:"image/png",purpose:"any"},{src:"/icon512.png",sizes:"512x512",type:"image/png",purpose:"any"},{src:"/icon-maskable.png",sizes:"512x512",type:"image/png",purpose:"maskable"},{src:"/icon.svg",sizes:"any",type:"image/svg+xml",purpose:"any"}] }; }

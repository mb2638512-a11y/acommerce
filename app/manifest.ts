import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest { return { name:"Museshop", short_name:"Museshop", description:"Museshop online store.", start_url:"/", display:"standalone", background_color:"#faf9fc", theme_color:"#6d28d9", icons:[{src:"/icon.svg",sizes:"any",type:"image/svg+xml",purpose:"any"}] }; }

import { clsx, type ClassValue } from "clsx"; import { twMerge } from "tailwind-merge";
export const cn=(...i:ClassValue[])=>twMerge(clsx(i));
export const money=(c:number)=>"$"+(c/100).toFixed(2);

// Supplier CDN resize: 213KB asal image 480px par ~39KB (live test 2026-12-30).
// Sirf ae-pic/aliexpress-media JPG/PNG par suffix lagta hai, baaki URL waisa hi.
export const thumb=(url:string,w=480,q=75)=>{
 if(!url) return url;
 if(!/aliexpress-media\.com/.test(url)) return url;
 if(/_\d+x\d+/.test(url)) return url;
 if(!/\.(jpe?g|png)(\?|$)/i.test(url)) return url;
 const size=w<=160?160:w<=200?200:w<=350?350:w<=480?480:800;
 return `${url.split("?")[0]}_${size}x${size}q${q}.jpg`;
};

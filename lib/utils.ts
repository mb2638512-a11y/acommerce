import { clsx, type ClassValue } from "clsx"; import { twMerge } from "tailwind-merge";
export const cn=(...i:ClassValue[])=>twMerge(clsx(i));
export const money=(c:number)=>"$"+(c/100).toFixed(2);

import { NextResponse } from "next/server"; import { readDB, writeDB, cleanText } from "@/lib/db";
export async function POST(req:Request){
  let b:any; try{ b=await req.json(); }catch{ return NextResponse.json({error:"Invalid request"},{status:400}); }
  const email=cleanText(b?.email,200).toLowerCase();
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({error:"Invalid email"},{status:400});
  const db=readDB(); if(!db.subscribers.includes(email))db.subscribers.push(email); writeDB(db);
  return NextResponse.json({ok:true});
}

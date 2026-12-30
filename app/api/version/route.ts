import { NextResponse } from "next/server";
import { APP_VERSION, ANDROID_VERSION_CODE, ANDROID_APK_URL } from "@/lib/version";
// OTA version check: asal current version, kabhi cache nahi.
export async function GET(){
 return NextResponse.json(
  {ok:true,app:"museshop",version:APP_VERSION,
   androidVersionCode:ANDROID_VERSION_CODE,
   apkUrl:ANDROID_APK_URL||null},
  {headers:{"Cache-Control":"no-store"}}); }

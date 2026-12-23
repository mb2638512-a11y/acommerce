// Server start hote hi live catalog RAM mein warm ho jata hai —
// products disk storage mein kabhi nahi jate, sirf API se aate hain.
export async function register(){
  if(process.env.NEXT_RUNTIME==="nodejs"){
    const { getLiveCatalog } = await import("./lib/catalog");
    void getLiveCatalog().catch(()=>{});
  }
}

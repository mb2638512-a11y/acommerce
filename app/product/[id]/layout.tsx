import { getLiveProduct } from "@/lib/catalog";
// Product SEO: title/description/OG live product se (cost kabhi nahi).
export async function generateMetadata({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 try{
  const {product}=await getLiveProduct(id);
  if(product){
   const title=product.name.slice(0,90);
   const description=(product.description||product.name).slice(0,160);
   return {title,description,
    openGraph:{type:"website",siteName:"Museshop",title,description,
     ...(product.imageUrl?{images:[{url:product.imageUrl,alt:title}]}:{})},
    twitter:{card:"summary_large_image",title,description,
     ...(product.imageUrl?{images:[product.imageUrl]}:{})}};
  }
 }catch{/* generic metadata neeche */}
 return {title:"Product",description:"Shop quality products at Museshop with free worldwide delivery."};
}
export default function ProductLayout({children}:{children:React.ReactNode}){return children;}

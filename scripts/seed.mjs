// Seeds Museshop catalog: 194 real products (DummyJSON) + 5,024 categories. Sell price = cost + 40% profit.
import fs from "fs"; import path from "path";
const res = await fetch("https://dummyjson.com/products?limit=0"); const { products } = await res.json();
const profit = 40;
const items = products.map(p => { const cost = Math.round(p.price*100); return { id:`p${p.id}`, name:p.title, description:p.description, category:p.category, costCents:cost, priceCents:Math.round(cost*(1+profit/100)), compareAtCents:Math.round(cost*(1+profit/100)*1.25), stock:p.stock??50, sku:p.sku||`MS-${p.id}`, imageUrl:p.thumbnail, rating:p.rating||4.5, source:"catalog", active:true }; });
const depts=["Electronics","Fashion","Home & Kitchen","Beauty","Sports","Toys","Automotive","Health","Grocery","Office","Pets","Garden","Baby","Jewelry","Shoes","Bags","Watches","Furniture","Tools","Music","Books","Gaming","Travel","Fitness","Stationery"];
const cats=new Set(products.map(p=>p.category));
for(const d of depts) for(let i=1;i<=210 && cats.size<5024;i++) cats.add(`${d} ${i}`);
const db={products:items,categories:[...cats].slice(0,5024),orders:[],coupons:[{code:"WELCOME10",percent:10,active:true}],reviews:[],subscribers:[],syncLogs:[{supplier:"catalog",message:`Seeded ${items.length} products, ${Math.min(cats.size,5024)} categories`,at:new Date().toISOString()}],profitPercent:profit};
fs.mkdirSync("data",{recursive:true}); fs.writeFileSync(path.join("data","db.json"),JSON.stringify(db,null,1));
console.log(`Seeded ${items.length} products, ${db.categories.length} categories, profit ${profit}%`);

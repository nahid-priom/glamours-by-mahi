import fs from 'node:fs';
import zlib from 'node:zlib';
import readline from 'node:readline';
import crypto from 'node:crypto';
import { Client } from 'pg';

const root = new URL('../', import.meta.url).pathname;
const env = Object.fromEntries(fs.readFileSync(`${root}.env.local`, 'utf8').split('\n').filter(x => x && !x.startsWith('#') && x.includes('=')).map(x => { const i=x.indexOf('='); return [x.slice(0,i), x.slice(i+1).replace(/^"|"$/g,'')]; }));
const org = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const source = `${root}migration/amar-solution/`;
const branchNames = { '942':'Head Office Glamorous Gallery By Mahi', '969':'Branch 01', '1150':'Branch 02', '1530':'Branch 03', '1893':'Branch 04' };
const slug = s => String(s ?? '').trim().toLowerCase();
const val = (v, d=null) => (v === '' || v === undefined ? d : v);
const money = v => Number.parseFloat(v || 0) || 0;
const uuid = () => crypto.randomUUID();
const sourceSkus = new Map();
const sourceSku = p => { const key=String(p.id); if(sourceSkus.has(key)) return sourceSkus.get(key); const base=String(p.sku||`AMAR-${p.id}`); const used=[...sourceSkus.values()]; let out=base; if(used.includes(out)) out=`${base}-${p.id}`; sourceSkus.set(key,out); return out; };
async function rows(file) { const out=[]; const text=zlib.gunzipSync(fs.readFileSync(`${source}${file}`)).toString('utf8'); for(const [i,line] of text.split('\n').entries()) if(line.trim()) { try { out.push(JSON.parse(line)); } catch(e) { throw new Error(`${file}:${i+1}: ${e.message}`); } } return out; }
async function insertMany(c, table, cols, values, chunk=500) { for(let i=0;i<values.length;i+=chunk){ const part=values.slice(i,i+chunk); const params=[]; const tuples=part.map(row=>`(${row.map(v=>{params.push(v);return `$${params.length}`}).join(',')})`).join(','); await c.query(`INSERT INTO ${table} (${cols.join(',')}) VALUES ${tuples}`, params); } }
async function main(){
  const c=new Client({connectionString:env.DATABASE_URL, ssl:{rejectUnauthorized:false}}); await c.connect();
  try {
    const branches = (await c.query('select id,name from public.branches where organization_id=$1 and deleted_at is null',[org])).rows;
    const branchByName = new Map(branches.map(x=>[slug(x.name),x.id]));
    const hq = branchByName.get(slug(branchNames['942'])) || branches[0]?.id;
    const products = await rows('products.jsonl.gz');
    const categories = new Map(), brands = new Map();
    for (const p of products) { if(p.category) categories.set(slug(p.category),p.category); if(p.brand) brands.set(slug(p.brand),p.brand); }
    const catIds=new Map(), brandIds=new Map();
    for(const name of categories.values()){ await c.query('insert into public.categories(organization_id,name) values($1,$2) on conflict do nothing',[org,name]); const q=await c.query('select id from public.categories where organization_id=$1 and lower(name)=lower($2) and deleted_at is null limit 1',[org,name]); catIds.set(slug(name),q.rows[0].id); }
    for(const name of brands.values()){ await c.query('insert into public.brands(organization_id,name) values($1,$2) on conflict do nothing',[org,name]); const q=await c.query('select id from public.brands where organization_id=$1 and lower(name)=lower($2) and deleted_at is null limit 1',[org,name]); brandIds.set(slug(name),q.rows[0].id); }
    const productRows=[];
    for(const p of products){ const sku=sourceSku(p); const active=Number(p.status)===1; productRows.push([org,catIds.get(slug(p.category))||null,null,brandIds.get(slug(p.brand))||null,p.name||`Product ${p.id}`,null,p.variants?.length?'variable':'simple','pcs',sku,val(p.barcode,null),0,money(p.discount_selling_price||p.selling_price),null,money(p.alert_quantity),0,active,true,!!p.variants?.length]); }
    await insertMany(c,'public.products',['organization_id','category_id','subcategory_id','brand_id','name','description','product_type','unit','base_sku','base_barcode','purchase_price','selling_price','wholesale_price','reorder_level','tax_rate','is_active','track_inventory','has_variants'],productRows);
    const prodDb=(await c.query('select id,base_sku from public.products where organization_id=$1 and deleted_at is null',[org])).rows; const prodBySku=new Map(prodDb.map(x=>[x.base_sku,x.id]));
    const variants=[]; const variantBySource=new Map();
    for(const p of products){ const base=sourceSku(p); const pid=prodBySku.get(base); const vs=p.variants?.length?p.variants:[{barcode:p.barcode,selling_price:p.discount_selling_price||p.selling_price}]; let n=0; for(const v of vs){ const sku=`${base}${vs.length>1?`-${++n}`:''}`; variants.push([org,pid,sku,val(v.barcode||p.barcode,null),[v.color,v.size].filter(Boolean).join(' / ')||p.name,money(v.purchase_price),money(v.discount_selling_price||v.selling_price||p.selling_price),null,val(p.image,null),Number(p.status)===1]); if(v.id) variantBySource.set(String(v.id),sku); } }
    await insertMany(c,'public.product_variants',['organization_id','product_id','sku','barcode','name','purchase_price','selling_price','wholesale_price','image_path','is_active'],variants);
    const varDb=(await c.query('select id,sku from public.product_variants where organization_id=$1 and deleted_at is null',[org])).rows; const varBySku=new Map(varDb.map(x=>[x.sku,x.id]));
    const customers=await rows('customers.jsonl.gz'); const customerRows=[], usedPhones=new Set(), customerSource={};
    for(const x of customers){ let phone=String(x.mobile||'').trim(); if(!phone) phone=`AMAR-C-${x.id}`; if(usedPhones.has(phone)){ phone=`${phone}-${x.id}`; } usedPhones.add(phone); const bid=branchByName.get(slug(x.bussiness_name))||hq; customerRows.push([org,bid,x.name||`Customer ${x.id}`,phone,val(x.email,null),val(x.address,null),val(x.area,null),`AMAR-C-${x.id}`,null,Math.max(0,money(x.total_due_amount)),Math.max(0,money(x.sale_amount)),Math.max(0,money(x.sale_paid_amount)),Number(x.status)===1?'active':'blocked',`AmarSolution source_id=${x.id}; uid=${x.uid||''}; sale_due=${x.sale_due_amount||0}`]); }
    await insertMany(c,'public.customers',['organization_id','branch_id','name','phone','email','address','district','barcode','preferred_channel','current_due','total_spent','total_paid','status','notes'],customerRows);
    const custDb=(await c.query('select id,barcode from public.customers where organization_id=$1 and deleted_at is null',[org])).rows; for(const x of custDb) if(x.barcode?.startsWith('AMAR-C-')) customerSource[x.barcode.slice(7)]=x.id;
    const suppliers=await rows('suppliers.jsonl.gz'); const supplierRows=[]; const seenSup=new Set();
    for(const x of suppliers){ const key=slug(x.name)||`amar-${x.id}`; if(seenSup.has(key)) continue; seenSup.add(key); supplierRows.push([org,branchByName.get(slug(x.bussiness_name))||hq,x.name||`Supplier ${x.id}`,val(x.mobile,null),null,val(x.area_name,null),`AMAR-S-${x.id}`,money(x.total_due_amount),Number(x.status)===1?'active':'inactive',`AmarSolution source_id=${x.id}; purchase_due=${x.purchase_due_amount||0}`]); }
    await insertMany(c,'public.suppliers',['organization_id','branch_id','name','phone','email','address','barcode','current_due','status','notes']);
    const result={products:products.length,variants:variants.length,customers:customers.length,suppliers:supplierRows.length,branches:branches.length,productTargetIds:Object.fromEntries(prodBySku),variantTargetIds:Object.fromEntries(varBySku),customerTargetIds:customerSource}; fs.mkdirSync(`${root}migration/amar-solution`,{recursive:true}); fs.writeFileSync(`${root}migration/amar-solution/target-maps.json`,JSON.stringify(result)); console.log(JSON.stringify({products:products.length,variants:variants.length,customers:customers.length,suppliers:supplierRows.length,branches:branches.length},null,2));
  } finally { await c.end(); }
}
main().catch(e=>{ console.error(e.message); process.exit(1); });

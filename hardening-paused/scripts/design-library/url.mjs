const root='/home/user/hq-wt/design-library/modules/design/references/';
const p=await import(root+'src/provenance.ts');
const alphabet=['a','B',' ','%','%20','%zz','#','?','&','=','/','\\','.','..','é','設','😀','\u200b','\u00ad','@',':','|','"',"'",'<','>','`','{','}','^','[',']','~',';','\t','\n','%2e','%2E','+','$',',','!','*','(',')'];
let s=1;const r=()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648};
let bad=new Map(),n=0,ok=0;
for(let i=0;i<400000;i++){let u='http'+(r()<.5?'s':'')+'://'+(r()<.7?'example.com':['EXAMPLE.com.','xn--e1aybc.xn--p1ai','ex\u00adample.com','bücher.de','127.1','[::1]','a.b:443','a.b:80','a.b:0080'][Math.floor(r()*9)])+(r()<.8?'/':'');const k=Math.floor(r()*8);for(let j=0;j<k;j++)u+=alphabet[Math.floor(r()*alphabet.length)];
 for(const f of ['normalizeUrl','normalizeLinkUrl']){const a=p[f](u);n++;if(a===null)continue;ok++;const b=p[f](a);if(a!==b&&bad.size<8)bad.set(f+' '+JSON.stringify(u),[a,b]);}}
console.log({n,ok,bad:[...bad]});
const long='https://example.com/'+'設'.repeat(300);const a=p.normalizeUrl(long);console.log(long.length,a.length,p.normalizeUrl(a));

// Private in-memory S3 contract subset, with SigV4 verification using dummy credentials.
const http = require("http"), crypto = require("crypto");
const objects = new Map();
const hash = value => crypto.createHash("sha256").update(value).digest("hex");
const hmac = (key,value) => crypto.createHmac("sha256",key).update(value).digest();
const encode = value => encodeURIComponent(value).replace(/[!'()*]/g, c => "%"+c.charCodeAt(0).toString(16).toUpperCase());
http.createServer(async (req,res) => {
  const send = (status,body) => { res.writeHead(status,{"Content-Type":"application/json"}); res.end(JSON.stringify(body)); };
  if (["http://localhost:3100", "http://127.0.0.1:3100"].includes(req.headers.origin)) {
    res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
    res.setHeader("Access-Control-Allow-Methods", "GET,PUT,HEAD");
    res.setHeader("Access-Control-Allow-Headers", "content-type");
    res.setHeader("Access-Control-Expose-Headers", "ETag");
  }
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  try {
    const url = new URL(req.url,"http://localhost");
    const chunks=[]; for await (const chunk of req) chunks.push(chunk); const bytes=Buffer.concat(chunks);
    const authorization=req.headers.authorization || "";
    const credential=url.searchParams.get("X-Amz-Credential") || /Credential=([^, ]+)/.exec(authorization)?.[1];
    const signed=url.searchParams.get("X-Amz-SignedHeaders") || /SignedHeaders=([^, ]+)/.exec(authorization)?.[1];
    const signature=url.searchParams.get("X-Amz-Signature") || /Signature=([^, ]+)/.exec(authorization)?.[1];
    const date=url.searchParams.get("X-Amz-Date") || req.headers["x-amz-date"];
    if (!credential || !signed || !signature || !date) return send(403,{error:"Signature required"});
    const [access,day,region,service,terminal]=credential.split("/");
    if (access!=="simulation-access" || region!=="auto" || service!=="s3" || terminal!=="aws4_request") return send(403,{error:"Invalid credential scope"});
    const query=[...url.searchParams].filter(([k])=>k!=="X-Amz-Signature").map(([k,v])=>[encode(k),encode(v)]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:a[1]<b[1]?-1:1).map(([k,v])=>`${k}=${v}`).join("&");
    const headers=signed.split(";").map(k=>`${k}:${String(req.headers[k] ?? "").trim().replace(/\s+/g," ")}\n`).join("");
    const payload=req.headers["x-amz-content-sha256"] || url.searchParams.get("X-Amz-Content-Sha256") || "UNSIGNED-PAYLOAD";
    const pathname=url.pathname.startsWith("/r2/")?url.pathname:`/r2${url.pathname}`;
    const canonical=[req.method,pathname,query,headers,signed,payload].join("\n");
    const scope=`${day}/${region}/s3/aws4_request`;
    const key=hmac(hmac(hmac(hmac("AWS4simulation-secret",day),region),service),terminal);
    const expected=crypto.createHmac("sha256",key).update(`AWS4-HMAC-SHA256\n${date}\n${scope}\n${hash(canonical)}`).digest("hex");
    if (expected!==signature) return send(403,{error:"Signature mismatch",path:pathname,host:req.headers.host,signed});
    const stamp=new Date(`${date.slice(0,4)}-${date.slice(4,6)}-${date.slice(6,8)}T${date.slice(9,11)}:${date.slice(11,13)}:${date.slice(13,15)}Z`).getTime();
    const seconds=Number(url.searchParams.get("X-Amz-Expires") || 900);
    if (Date.now()-stamp>seconds*1000) return send(403,{error:"Expired signature"});
    const objectKey=url.pathname.replace(/^\/r2/ , "");
    if (!/^\/simulation-bucket\/(incoming|community|reports|avatars)\/[a-f0-9]+(?:\.(?:jpg|png|webp)|-(?:thumb|card|detail)\.webp)$/.test(objectKey)) return send(501,{error:"Outside contract subset"});
    if (req.method==="PUT") {
      if(bytes.length>5_000_000) return send(413,{error:"Too large"});
      objects.set(objectKey,{bytes,type:req.headers["content-type"],etag:`"${hash(bytes)}"`}); res.writeHead(200); return res.end();
    }
    if (req.method==="DELETE") { objects.delete(objectKey); res.writeHead(204); return res.end(); }
    const stored=objects.get(objectKey); if(!stored) return send(404,{error:"NoSuchKey"});
    if(req.headers["if-match"] && req.headers["if-match"]!==stored.etag) return send(412,{error:"Object changed"});
    res.writeHead(200,{"Content-Type":stored.type,"Content-Length":stored.bytes.length,ETag:stored.etag});
    return res.end(req.method==="HEAD"?undefined:stored.bytes);
  } catch { return send(500,{error:"Mock failure"}); }
}).listen(process.env.PORT || 9085);

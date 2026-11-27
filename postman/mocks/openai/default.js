// Local subset of the documented OpenAI Responses contract. No live keys.
const http = require("http");
http.createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const send = (status, body) => { res.writeHead(status, {"Content-Type":"application/json"}); res.end(JSON.stringify(body)); };
  if (req.method !== "POST" || !path.endsWith("/responses")) return send(501, {error:"Outside contract subset"});
  const body = req.body;
  if (req.headers.authorization !== "Bearer simulation-key" || body?.store !== false || !body?.input?.[0]?.content?.some(c => c.type === "input_image" && c.image_url.startsWith("data:image/")) || body?.text?.format?.type !== "json_schema" || body?.text?.format?.strict !== true || body?.text?.format?.schema?.additionalProperties !== false || !body.max_output_tokens) return send(400, {error:"Invalid Responses request"});
  if (path.includes("unavailable")) return send(503, {error:{message:"Unavailable"}});
  if (path.includes("rate-limit")) return send(429, {error:{message:"Rate limited"}});
  if (path.includes("refusal")) return send(200, {status:"completed", output:[{type:"message",content:[{type:"refusal",refusal:"Unable to analyse"}]}]});
  if (path.includes("incomplete")) return send(200, {status:"incomplete",output:[]});
  const value = path.includes("invalid-output") ? {category:"invented"} : {relevant:true,category:"waste",severity:"medium",title:"Waste beside a public path",description:"Bags of waste are visible beside a public path.",safetyNote:"Avoid hazardous materials.",containsPersonalData:false};
  if (path.includes("require-context") && !body.input[0].content.some(c => c.type === "input_text" && c.text.includes('"title":"Litter beside the community park"') && c.text.includes('"summary":') && c.text.includes('"address":'))) return send(400, {error:"Report context missing"});
  if (path.includes("irrelevant")) { value.relevant = false; value.description = "A scenic photo does not show the reported civic problem."; }
  if (path.includes("personal-data")) value.containsPersonalData = true;
  send(200, {status:"completed",output:[{type:"message",content:[{type:"output_text",text:JSON.stringify(value)}]}]});
}).listen(process.env.PORT || 9084);

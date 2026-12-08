const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-crm-'));
process.env.DB_PATH = path.join(tmp, 'test.sqlite');
process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-hmac';
const { db, migrate } = require('../src/db');
const { hashPassword } = require('../src/security');
const { createServer } = require('../src/app');
let server, base, adminToken, salesToken, leadId;

before(async () => {
  migrate();
  const admin = db.prepare('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)').run('Admin','admin@test.local',hashPassword('AdminPass123'),'ADMIN');
  const sales = db.prepare('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)').run('Sales','sales@test.local',hashPassword('SalesPass123'),'SALES');
  db.prepare('INSERT INTO brands(name) VALUES(?)').run('Hyundai');
  db.prepare('INSERT INTO lead_sources(name) VALUES(?)').run('Website');
  db.prepare('INSERT INTO pipeline_stages(name,sort_order) VALUES(?,?)').run('New',1);
  db.prepare('INSERT INTO pipeline_stages(name,sort_order) VALUES(?,?)').run('Contacted',2);
  server = createServer(); await new Promise(resolve => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  const login = async (email,password) => (await fetch(`${base}/api/auth/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password})})).json();
  adminToken = (await login('admin@test.local','AdminPass123')).token;
  salesToken = (await login('sales@test.local','SalesPass123')).token;
});
after(() => { server.close(); db.close(); fs.rmSync(tmp,{recursive:true,force:true}); });
const auth = token => ({authorization:`Bearer ${token}`,'content-type':'application/json'});

test('public pages are server-rendered HTML', async () => {
  const r = await fetch(`${base}/services`); const html = await r.text();
  assert.equal(r.status,200); assert.match(r.headers.get('content-type'),/text\/html/); assert.match(html,/<h1>Our services<\/h1>/); assert.match(html,/<meta name="description"/);
});
test('login returns a signed token and invalid credentials are rejected', async () => {
  assert.ok(adminToken); const r = await fetch(`${base}/api/auth/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@test.local',password:'wrongpass'})});
  assert.equal(r.status,401);
});
test('protected endpoints reject unauthenticated requests', async () => {
  const r = await fetch(`${base}/api/leads`); assert.equal(r.status,401);
});
test('lead validation rejects incomplete input', async () => {
  const r = await fetch(`${base}/api/leads`,{method:'POST',headers:auth(salesToken),body:JSON.stringify({})});
  assert.equal(r.status,422); const b=await r.json(); assert.ok(b.details.length>=4);
});
test('sales user can create a lead and initial pipeline history is recorded', async () => {
  const r = await fetch(`${base}/api/leads`,{method:'POST',headers:auth(salesToken),body:JSON.stringify({customerName:'Aarav Sharma',phone:'+91 98765 43210',email:'aarav@example.com',brandId:1,sourceId:1,title:'Hyundai periodic service',priority:'HIGH'})});
  assert.equal(r.status,201); leadId=(await r.json()).leadId;
  const h=await fetch(`${base}/api/leads/${leadId}/history`,{headers:auth(salesToken)}); const b=await h.json();
  assert.equal(h.status,200); assert.equal(b.history.length,1); assert.equal(b.history[0].to_stage,'New');
});
test('duplicate phone detection blocks a second lead and logs the event', async () => {
  const r=await fetch(`${base}/api/leads`,{method:'POST',headers:auth(salesToken),body:JSON.stringify({customerName:'Aarav S',phone:'919876543210',email:'different@example.com',brandId:1,sourceId:1,title:'Second enquiry'})});
  const b=await r.json(); assert.equal(r.status,409); assert.equal(b.matchReason,'PHONE'); assert.equal(b.duplicateLeadId,leadId);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM duplicate_lead_events').get().n,1);
});
test('pipeline transition updates current stage and appends history', async () => {
  const r=await fetch(`${base}/api/leads/${leadId}/stage`,{method:'PATCH',headers:auth(salesToken),body:JSON.stringify({stage:'Contacted',note:'Called customer'})});
  assert.equal(r.status,200);
  const h=await fetch(`${base}/api/leads/${leadId}/history`,{headers:auth(salesToken)}); const b=await h.json();
  assert.equal(b.history.length,2); assert.equal(b.history[1].from_stage,'New'); assert.equal(b.history[1].to_stage,'Contacted');
});
test('sales role cannot delete a lead; admin can', async () => {
  const denied=await fetch(`${base}/api/leads/${leadId}`,{method:'DELETE',headers:auth(salesToken)}); assert.equal(denied.status,403);
  const allowed=await fetch(`${base}/api/leads/${leadId}`,{method:'DELETE',headers:auth(adminToken)}); assert.equal(allowed.status,200);
});
test('sales role cannot create users', async () => {
  const r=await fetch(`${base}/api/users`,{method:'POST',headers:auth(salesToken),body:JSON.stringify({name:'Another',email:'another@test.local',password:'Another123',role:'SALES'})});
  assert.equal(r.status,403);
});

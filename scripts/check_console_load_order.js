/**
 * Load-order check for the simulator console's per-screen script files.
 *
 * The files are plain scripts sharing one global scope. Function declarations hoist
 * only within a file, so any code that RUNS while the files load must not call a
 * function declared in a later file -- directly or through the functions it calls.
 *
 *   cat src/wellcontrol/sim/static/console/*.js > /tmp/joined.js
 *   node scripts/check_console_load_order.js /tmp/joined.js check <first line of each file>
 *   node scripts/check_console_load_order.js /tmp/joined.js list
 *
 * Needs acorn and acorn-walk (npm install acorn acorn-walk). Not run in CI.
 */
const fs=require('fs');const acorn=require('acorn');const walk=require('acorn-walk');
const src=fs.readFileSync(process.argv[2],'utf8');
const ast=acorn.parse(src,{ecmaVersion:'latest',sourceType:'script',locations:true});
const top=new Map(); // name -> {line, kind}
const stmts=ast.body.map(st=>{
  const decl=[];
  if(st.type==='FunctionDeclaration') decl.push(st.id.name);
  if(st.type==='VariableDeclaration') st.declarations.forEach(d=>{ if(d.id.type==='Identifier') decl.push(d.id.name); else walk.simple(d.id,{Identifier(n){decl.push(n.name)}},null)});
  if(st.type==='ClassDeclaration') decl.push(st.id.name);
  decl.forEach(n=>top.set(n,{line:st.loc.start.line,kind:st.type}));
  return {st,decl,line:st.loc.start.line,end:st.loc.end.line};
});
// identifiers referenced, optionally skipping nested function bodies
const CALLED=new Set();
function refs(node, skipFns){
  const out=new Set();
  const visit=(n,root)=>{ if(!n||typeof n.type!=='string')return;
    if(!root && skipFns && /Function/.test(n.type)) return;
    if(n.type==='Identifier'){out.add(n.name);return;}
    if(n.type==='CallExpression'||n.type==='NewExpression'){ if(n.callee.type==='Identifier') CALLED.add(n.callee.name); }
    if(n.type==='MemberExpression'){visit(n.object);if(n.computed)visit(n.property);return;}
    if(n.type==='Property'){if(n.computed)visit(n.key);visit(n.value);return;}
    for(const k in n){if(k==='loc'||k==='start'||k==='end')continue;const v=n[k];
      if(Array.isArray(v))v.forEach(c=>c&&typeof c.type==='string'&&visit(c));else if(v&&typeof v.type==='string')visit(v);}
  };
  visit(node,true);return out;
}
const fnBody=new Map();
stmts.forEach(({st})=>{ if(st.type==='FunctionDeclaration') fnBody.set(st.id.name, st);
  if(st.type==='VariableDeclaration') st.declarations.forEach(d=>{ if(d.init&&/Function/.test(d.init.type)) fnBody.set(d.id.name,d.init);});});
// load-time refs: for function declarations nothing; for others, refs excluding nested fn bodies, then transitively through called top-level functions (their full bodies, excluding THEIR nested fns)
function loadRefs(st){
  if(st.type==='FunctionDeclaration') return new Set();
  let node=st; if(st.type==='VariableDeclaration'){ node={type:'X',list:st.declarations.map(d=>d.init).filter(Boolean)}; }
  // Only functions actually called at load have their bodies run at load.
  const seen=new Set(), out=new Set(); CALLED.clear(); const q=[...refs(node,true)];
  while(q.length){const n=q.pop(); if(out.has(n))continue; out.add(n);
    if(CALLED.has(n)&&fnBody.has(n)&&!seen.has(n)){seen.add(n); const f=fnBody.get(n); for(const r of refs(f.body,true)) q.push(r);} }
  return out;
}
const effects=[];
stmts.forEach(s=>{ const lr=[...loadRefs(s.st)].filter(n=>top.has(n));
  const isEffect = s.st.type!=='FunctionDeclaration' && !(s.st.type==='VariableDeclaration' && s.st.declarations.every(d=>!d.init||/Literal|Function|ArrowFunction|ObjectExpression|ArrayExpression|TemplateLiteral|UnaryExpression|BinaryExpression|Identifier|NewExpression/.test(d.init.type)));
  s.loadRefs=lr; s.effect=isEffect; });
if(process.argv[3]==='list'){ stmts.filter(s=>s.st.type!=='FunctionDeclaration' && (s.effect||s.loadRefs.length)).forEach(s=>console.log(s.line+'-'+s.end, s.st.type, s.effect?'EFFECT':'', s.decl.join(','), '| uses:', s.loadRefs.filter(n=>!s.decl.includes(n)).slice(0,12).join(','))); }
module.exports={stmts,top};
if(process.argv[3]==='check'){ // argv[4]: comma-separated chunk start lines
  const starts=process.argv[4].split(',').map(Number); const chunkOf=l=>{let c=0;starts.forEach((s,i)=>{if(l>=s)c=i});return c;};
  let bad=0; stmts.forEach(s=>{const c=chunkOf(s.line); for(const n of s.loadRefs){ const d=top.get(n); if(chunkOf(d.line)>c){bad++;console.log('LOAD-ORDER: line',s.line,'(chunk',c,') uses',n,'declared line',d.line,'(chunk',chunkOf(d.line),')');}}});
  // statements must not straddle a boundary
  starts.forEach(b=>{ const s=stmts.find(x=>x.line<b && x.end>=b); if(s){bad++;console.log('STRADDLE at',b,'statement',s.line,'-',s.end);} if(!stmts.find(x=>x.line===b)) console.log('note: boundary',b,'is not a statement start'); });
  console.log(bad?bad+' problems':'load order OK');}

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../corridor.js',import.meta.url),'utf8');
const a=source.indexOf('/* ------------------------------------------------------- navigation state */');
const b=source.indexOf('/** Record the page beneath',a);
assert.ok(a>=0 && b>a);

function sandbox() {
  const S={stack:[],view:'drift',passageId:4,dialogInvoker:null};
  const active=[],queue=[];
  const control=(id,host=null)=>({ id, matches:()=>false, isConnected:true, hidden:false,
    closest(){return this.hidden?this:null;},
    getRootNode(){return {host};},getClientRects(){return this.attached===false?[]:[{}];},
  });
  const outer=control('sky'),inner=control('',outer),key=control('cell',inner),sibling=control('elsewhere');
  const document={activeElement:outer,body:{},documentElement:{},getElementById:id=>id===outer.id?outer:null};
  outer.shadowRoot={activeElement:inner};inner.shadowRoot={activeElement:key};
  const api=Function('S','document','requestAnimationFrame','focusProseWord',
    source.slice(a,b)+'\nreturn {invokerKey,restoreDialogInvoker};')(
    S,document,f=>queue.push(f),(el,opts)=>{if(el)active.push({el,opts});});
  function suspend(node=outer) {
    S.dialogInvoker=api.invokerKey(node);
    document.activeElement=document.body;
    outer.shadowRoot.activeElement=null;inner.shadowRoot.activeElement=null;
    return S.dialogInvoker;
  }
  function back(){
    api.restoreDialogInvoker();
    assert.equal(S.dialogInvoker,null);
    return ()=>{queue.splice(0).forEach(f=>f());return active;};
  }
  return {S,outer,inner,key,sibling,document,suspend,back,api};
}

test('return to the live inner control without serializing the DOM',()=>{
  const u=sandbox(),id=u.suspend();
  assert.deepEqual(JSON.parse(JSON.stringify(id)),{kind:'inner-control'});
  const frame=u.back();
  assert.deepEqual(frame(),[{el:u.key,opts:{preventScroll:true}}]);
  assert.equal(frame().length,1);
});
test('do not guess a new target or take focus away from the next action',()=>{
  for(const change of [
    u=>u.key.isConnected=false, u=>u.inner.hidden=true, u=>u.outer.isConnected=false,
    u=>u.key.attached=false, u=>u.outer.hidden=true,
    u=>u.document.activeElement=u.sibling,
    u=>{u.document.activeElement=u.outer;u.outer.shadowRoot.activeElement=u.sibling;},
    u=>u.S.view='reader',u=>u.S.passageId=5,u=>u.S.stack.push({}),
    u=>u.key.getRootNode=()=>({host:{closest:()=>null,getRootNode:()=>({})}}),
  ]){
    const u=sandbox();u.suspend();const frame=u.back();change(u);
    assert.deepEqual(frame(),[],String(change));
  }
});
test('a serialized visit, passive host and unrelated controls never inherit an inner node',()=>{
  const u=sandbox(),key=u.suspend();
  u.S.dialogInvoker=JSON.parse(JSON.stringify(key));
  assert.deepEqual(u.back()(),[]);
  u.outer.shadowRoot.activeElement=u.inner;u.inner.shadowRoot.activeElement=u.key;
  assert.deepEqual(u.api.invokerKey(u.outer),{kind:'id',id:'sky'});
  assert.deepEqual(u.api.invokerKey(u.sibling),{kind:'id',id:'elsewhere'});
  assert.equal(u.api.invokerKey(null),null);
  const v=sandbox();v.outer.shadowRoot.activeElement=null;
  assert.deepEqual(v.suspend(),{kind:'id',id:'sky'});
  assert.equal(v.back()()[0]?.el,v.outer);
});
test('the existing occurrence-based reader key still carries index and target type',()=>{
  const u=sandbox(),node={matches:sel=>sel.includes('.tok['),dataset:{index:'117',targetKind:'word'}};
  assert.deepEqual(u.api.invokerKey(node),{kind:'reader-token',index:'117',targetKind:'word'});
});

test('Back keeps the exact focused example or grammar button without stealing the next action',()=>{
  for(const kind of ['.ww-n-grammar','.ww-n-passage','.ww-pass']) {
    for(const action of ['return','detached','hidden','other-focus','serialized']){
      const u=sandbox();
      const button=()=>({...u.sibling,id:'',matches:selector=>selector.split(', ').includes(kind)});
      const first=button(),second=button();
      u.document.activeElement=second;
      const key=u.suspend(second);
      if(action==='serialized')u.S.dialogInvoker=JSON.parse(JSON.stringify(key));
      const frame=u.back();
      if(action==='other-focus')u.document.activeElement=first;
      if(action==='detached')second.isConnected=false;
      if(action==='hidden')second.hidden=true;
      const calls=frame();
      assert.equal(calls.length,action==='return'?1:0,kind+' '+action);
      if(action==='return'){
        assert.equal(calls[0].el,second);
        assert.equal(calls[0].opts.preventScroll,true);
      }
    }
  }
});

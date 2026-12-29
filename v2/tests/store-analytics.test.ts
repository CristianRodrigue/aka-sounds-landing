import assert from "node:assert/strict";
import {test} from "node:test";
import {protocolTrackDemos} from "../components/campaigns/protocol-track-demos";
import {protocolEditions} from "../lib/campaigns/protocol-editions";
import {demoEvent,freeAction,observeCheckout,publicStorePage,saleItem,trackStore,withdrawAnalytics} from "../lib/store-analytics";

test("Store GA only: consent, clean URLs, five demos, free vs paid and revocation",async()=>{
  const env=process.env.NODE_ENV;
  Object.assign(process.env,{NODE_ENV:"production"});
  const events:{name:string;fields:Record<string,unknown>}[]=[];
  const posts:unknown[]=[];
  const location=new URL("https://akasounds.com/sounds/hard-dance-protocol?email=private@invalid.test&utm_source=resend&utm_content=private%40example.org#secret");
  const document={cookie:"",referrer:"https://other.invalid/secret?grant=private",documentElement:{dataset:{}},querySelector:(s:string)=>s.startsWith("script")};
  const internal={getItem:()=>""};
  let pixel=0;
  const window={__akaPaddleEnvironment:"production",dispatchEvent:()=>true,fbq:Object.assign(()=>{pixel++;},{queue:[]}),
    gtag:(cmd:string,name:string,fields:Record<string,unknown>|string,cb:(id:string)=>void)=>{
      if(cmd==="event" && typeof fields==="object") events.push({name,fields});
      if(cmd==="get") cb(fields==="client_id"?"1234.5678":"1789561234");
    }};
  const restore=globalThis.fetch;
  Object.assign(globalThis,{window,document,location,localStorage:internal,fetch:async (url:string,r:RequestInit)=>{
    assert.equal(url,"/api/purchase-access/session");posts.push(JSON.parse(String(r.body)).analytics);
    return new Response(null,{status:204});
  }});
  try{
    const {setAnalyticsConsent,syncStorePage}=await import("../lib/analytics");
    const sku=protocolEditions.preset.slug;
    const session={sessionId:"s".repeat(43),browserSecret:"b".repeat(43)};
    const count=(name:string)=>events.filter(e=>e.name===name).length;
    assert.equal(trackStore("checkout_click",sku),false);
    observeCheckout(sku,session,false)();assert.equal(events.length,0);
    assert.deepEqual(posts,[]);
    document.cookie="akasounds_privacy_v2=accepted";
    setAnalyticsConsent(true);syncStorePage();
    assert.equal(count("view_item"),1);assert.equal(count("page_view"),1);
    const before=pixel;
    for(const d of protocolTrackDemos){
      const audio={duration:10,played:{length:1,start:()=>0,end:()=>10}};
      demoEvent(audio,d.name,"home");demoEvent(audio,d.name,"home");
      demoEvent(audio,d.name,"home",true);demoEvent(audio,d.name,"home",true);
    }
    assert.equal(count("demo_play"),5);assert.equal(count("demo_complete"),5);
    const seek={duration:100,played:{length:1,start:()=>98,end:()=>100}};
    demoEvent(seek,"Industrial","product"); demoEvent(seek,"Industrial","product",true);
    assert.equal(count("demo_complete"),5);
    const starter=protocolEditions.free.slug;
    for(const item of [starter,sku]) {
      freeAction(item,"request");freeAction(item,"ready");freeAction(item,"download");
    }
    for (const n of ["free_pack_click","free_pack_ready","free_download_click"]) assert.equal(count(n),1);
    assert.ok(saleItem("pri_01kk855x7wk29gv2d4hgz60k63"));
    trackStore("checkout_click",starter);
    observeCheckout(starter,session,false)();
    trackStore("checkout_click",sku);
    const load=observeCheckout(sku,session,false);
    assert.equal(count("begin_checkout"),0);
    load();load();observeCheckout(sku,session,true)();
    await new Promise(r=>setImmediate(r));
    assert.equal(count("checkout_click"),1);assert.equal(count("begin_checkout"),1);
    assert.deepEqual(posts,[{consent:true,clientId:"1234.5678",sessionId:"1789561234"}]);
    assert.equal(count("purchase"),0);assert.equal(pixel,before);
    assert.doesNotMatch(JSON.stringify(events),/secret|private|grant|ssssssss|bbbbbbbb|utm_content/);
    assert.match(JSON.stringify(events),/utm_source=resend/);
    for(const path of ["/club/vault","/recover-purchase","/api/test","/club/dev/sandbox-checkout"]){
      location.pathname=path;assert.equal(publicStorePage(),false);
    }
    location.pathname="/";
    window.__akaPaddleEnvironment="sandbox";assert.equal(publicStorePage(),false);
    window.__akaPaddleEnvironment="production";internal.getItem=()=>"1";assert.equal(publicStorePage(),false);
    internal.getItem=()=>"";
    location.search="?grant=secret";assert.equal(publicStorePage(),false);
    location.search="";
    document.cookie="akasounds_privacy_v2=rejected";
    setAnalyticsConsent(false);withdrawAnalytics();
    assert.equal(trackStore("checkout_click",sku),false);assert.deepEqual(posts[1],{consent:false});
  }finally{
    globalThis.fetch=restore;
    Object.assign(process.env,{NODE_ENV:env});
    for(const key of ["window","document","location","localStorage"]) Reflect.deleteProperty(globalThis,key);
  }
});

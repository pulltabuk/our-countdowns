/*film-engine*/
/* The moving-picture engine, shared word for word by the server and the page (stamp.sh copies it into index.html).
   A moving picture is stored as a small script of plain shapes, groups that move in a few set ways, and ready-drawn
   parts such as people. It is never trusted: read() takes it apart and keeps only known elements with strictly checked
   values, so nothing that could run code, load anything or style the page can survive. */
const FILM=(()=>{
const N="-?(?:\\d{1,4}(?:\\.\\d{1,3})?|\\.\\d{1,3})",T="(?:[1-5]?\\d(?:\\.\\d{1,2})?|60|\\.\\d{1,2})",H="#[0-9a-fA-F]{6}",O="(?:0|1|1\\.0|0?\\.\\d{1,3})",Z="(?:\\d(?:\\.\\d{1,2})?|\\.\\d{1,2})";
const re=s=>new RegExp("^(?:"+s+")$"),two=s=>re(s+"(?: "+s+")?"),num=re(N),pair=re(N+"[ ,]+"+N),sec=re(T),hex=re(H),yes=re("yes|no");
const paint={fill:re(H+"(?: "+H+"(?: across)?)?|glow "+H+"|none"),stroke:hex,"stroke-width":re("\\d{1,2}(?:\\.\\d{1,2})?|\\.\\d{1,2}"),opacity:re(O),
  transform:/^(?:\s*(?:translate|rotate|scale)\(\s*-?(?:\d{1,4}(?:\.\d{1,3})?|\.\d{1,3})(?:[\s,]+-?(?:\d{1,4}(?:\.\d{1,3})?|\.\d{1,3})){0,2}\s*\)){1,3}\s*$/};
const move={from:pair,to:pair,about:pair,turn:two("-?\\d{1,4}(?:\\.\\d{1,2})?"),size:two(Z),fade:two(O),time:sec,wait:sec,show:sec,hide:sec,until:sec,way:re("loop|back|once"),ease:re("even|in|out|soft|spring")};
const place={at:pair,size:re(Z),facing:re("left|right")},looks=n=>({["skin"+n]:hex,["hair"+n]:hex,["style"+n]:re("short|long|bun|curly|bald"),["top"+n]:hex,["legs"+n]:hex,["dress"+n]:hex,["beard"+n]:yes});
const poses=re("stand|wave|cheer|walk|run|sit|dance");
const KIND={
  g:{a:{transform:paint.transform,opacity:paint.opacity,...move}},
  path:{a:{d:/^[MmLlHhVvCcSsQqTtAaZz0-9eE\s,.+-]{1,2400}$/,...paint},need:["d"]},
  rect:{a:{x:num,y:num,width:num,height:num,rx:num,ry:num,...paint},need:["width","height"]},
  circle:{a:{cx:num,cy:num,r:num,...paint},need:["r"]},
  ellipse:{a:{cx:num,cy:num,rx:num,ry:num,...paint},need:["rx","ry"]},
  polygon:{a:{points:/^[0-9\s,.-]{1,800}$/,...paint},need:["points"]},
  text:{a:{x:num,y:num,"font-size":num,width:num,...paint},need:["x","y"]},
  person:{part:1,a:{...place,...looks(""),shoes:hex,child:yes,pose:poses,then:poses,stop:sec,holding:re("suitcase|flowers|present|balloon|glass")}},
  pair:{part:1,a:{...place,...looks(""),...looks("2"),pose:re("hug|kiss|dance|hands")}},
  dog:{part:1,a:{...place,coat:hex,pose:re("stand|sit|run"),then:re("stand|sit"),stop:sec}},
  car:{part:1,a:{...place,colour:hex,luggage:yes,driver:yes,hair:hex,top:hex,skin:hex,lights:yes,stop:sec}},
  plane:{part:1,a:{...place,colour:hex}},
  house:{part:1,a:{...place,wall:hex,roof:hex,door:hex,lit:yes,snow:yes,open:sec}},
  tree:{part:1,a:{...place,kind:re("round|pine|palm"),colour:hex,snow:yes}}};
const MOST={chars:24000,shapes:300,parts:16,moves:90,deep:8};
/* the script as a tree of [kind, attributes, children or words]; notes, if given, collects what was thrown away and why */
function read(raw,notes,ours){
  const src=String(raw==null?"":raw).slice(0,60000),tag=/<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)((?:\s+[a-zA-Z_:][-a-zA-Z0-9_:.]*\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)\s*>/g;
  const root=[],open=[{k:root,keep:true}];let shapes=0,parts=0,moves=0,size=0,m;
  const say=s=>{if(notes&&notes.length<24&&!notes.includes(s))notes.push(s)};
  while((m=tag.exec(src))){
    const kind=m[2].toLowerCase(),spec=Object.prototype.hasOwnProperty.call(KIND,kind)?KIND[kind]:null,top=open[open.length-1];
    if(!spec){if(kind!=="svg")say("<"+kind+"> is not allowed and was removed");continue}
    if(m[1]){if(kind==="g"&&open.length>1)open.pop();continue}
    const at={},pass={...top.pass},attr=/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;let a;
    while((a=attr.exec(m[3]))){
      const name=a[1].toLowerCase();let v=(a[2]!=null?a[2]:a[3]||"").replace(/\s+/g," ").trim();if(Object.prototype.hasOwnProperty.call(at,name))continue;
      if(kind==="g"&&/^(fill|stroke|stroke-width)$/.test(name)){if(paint[name].test(v))pass[name]=v;continue}/* a group's colours are handed to the shapes in it */
      if(!Object.prototype.hasOwnProperty.call(spec.a,name)){if(!/^(stroke-line|text-|font-)/.test(name))say(name+" is not allowed on <"+kind+"> and was removed");continue}
      if(name==="at"&&num.test(v)){/* only half a position: stand it level with its neighbours */
        const near=[...src.matchAll(/\sat\s*=\s*["']\s*[-\d.]+[ ,]+([-\d.]+)\s*["']/g)],y=(near.find(n=>n.index>m.index)||near[near.length-1]||[0,"178"])[1];
        say('at="'+v+'" on <'+kind+"> needs two numbers, x and y; y was taken to be "+y);v+=" "+y}
      if(spec.a[name].test(v))at[name]=v;else say(name+'="'+v.slice(0,30)+'" on <'+kind+"> is not a valid value and was removed");
    }
    const len=m[0].length;
    if(kind==="g"){
      if(m[4])continue;const moving=Object.keys(at).some(k=>move[k]),keep=top.keep&&(ours||open.length<=MOST.deep&&(!moving||moves<MOST.moves));
      if(!keep)say("too many moving groups or groups too deeply nested: some were removed");
      const node=["g",at,[]];open.push({k:node[2],keep,pass});if(keep){top.k.push(node);if(moving)moves++;size+=len+4}continue}
    if(!spec.part)for(const n in pass)if(!(n in at))at[n]=pass[n];
    if((spec.need||[]).some(n=>!(n in at))){say("a <"+kind+"> without a valid "+spec.need.join(", ")+" was removed");continue}
    let words=null;
    if(kind==="text"){if(m[4])continue;const e=src.indexOf("<",tag.lastIndex);words=src.slice(tag.lastIndex,e<0?src.length:e).replace(/&amp;|&/g,"and").replace(/[^\p{L}\p{M}\p{N}\p{Extended_Pictographic} .,!?'’:()+£€%\/♥-]/gu,"").replace(/\s+/g," ").trim().slice(0,40);if(!words)continue}
    if(size+len+(words||"").length>MOST.chars||(spec.part?parts>=MOST.parts:shapes>=MOST.shapes)){say("the picture is too long: everything from <"+kind+"> number "+(shapes+parts+1)+" on was cut off");break}
    if(!top.keep)continue;if(spec.part)parts++;else shapes++;
    size+=len+(words?words.length+7:0);top.k.push([kind,at,words]);
  }
  return shapes+parts?root:[];
}
const write=t=>t.map(([k,a,c])=>"<"+k+Object.keys(a).map(n=>" "+n+'="'+a[n]+'"').join("")+(k==="g"?">"+write(c)+"</g>":c!=null?">"+c+"</"+k+">":"/>")).join("");
/* ---------- the ready-drawn parts, written in the same script ---------- */
const shade=(c,k)=>"#"+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(c.slice(i,i+2),16)*(k<1?k:1)+(k>1?(255-parseInt(c.slice(i,i+2),16))*(k-1):0)))).toString(16).padStart(2,"0")).join("");
const line=(d,c,w,more)=>'<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+w+'"'+(more||"")+"/>",area=(d,c,more)=>'<path d="'+d+'" fill="'+c+'"'+(more||"")+"/>",dot=(x,y,r,c,more)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"'+(more||"")+"/>";
const swing=(x,y,a,b,t,s,w)=>'<g about="'+x+" "+y+'" turn="'+a+" "+b+'" time="'+t+'" way="back" ease="soft"'+(w?' wait="'+w+'"':"")+">"+s+"</g>",fixed=(x,y,a,s)=>'<g transform="rotate('+a+" "+x+" "+y+')">'+s+"</g>";
const look=(a,n)=>({skin:a["skin"+n]||"#F2BE96",hair:a["hair"+n]||(n?"#6B3F26":"#3F2618"),style:a["style"+n]||(n?"long":"short"),top:a["top"+n]||a["dress"+n]||(n?"#E94B7A":"#2B5BE8"),legs:a["legs"+n]||"#2B3350",dress:a["dress"+n]||"",beard:a["beard"+n]==="yes",shoes:a.shoes||"#1F1D2E"});
const INK="#2A2233";
/* heads: from the front, and from the side looking right */
const headBack=(p,side)=>p.style==="long"?area(side?"M0-99.5Q-13-101-13.8-84-14.5-69-9-62.5-2-62-1.5-78z":"M-12-88C-14-103 14-103 12-88L13.5-68Q8-62 0-63-8-62-13.5-68z",shade(p.hair,.86)):p.style==="bun"?dot(side?-9:0,side?-96:-101.5,5.6,shade(p.hair,.9)):p.style==="curly"?(side?[[-9,-88],[-8,-95],[-9,-81]]:[[-10.5,-84],[10.5,-84],[-11,-91],[11,-91]]).map(([x,y])=>dot(x,y,4.6,p.hair)).join(""):"";
const headFront=(p,calm)=>'<rect x="-3.4" y="-79" width="6.8" height="8" fill="'+shade(p.skin,.86)+'"/>'+dot(-10.3,-86,2.2,shade(p.skin,.92))+dot(10.3,-86,2.2,shade(p.skin,.92))+'<ellipse cy="-87" rx="10.4" ry="11" fill="'+p.skin+'"/>'
  +(p.beard?area("M-10.3-87Q-10-75.5 0-75 10-75.5 10.3-87 8-82 4-83H-4Q-8-82-10.3-87z",p.hair):"")
  +'<ellipse cx="-6.2" cy="-83" rx="2.2" ry="1.4" fill="#F0705E" opacity=".3"/><ellipse cx="6.2" cy="-83" rx="2.2" ry="1.4" fill="#F0705E" opacity=".3"/>'
  +(calm?line("M-5.5-86.6q1.7 1.6 3.4 0M2.1-86.6q1.7 1.6 3.4 0",INK,.9):dot(-3.8,-87,1.25,INK)+dot(3.8,-87,1.25,INK)+line("M-5.5-90.3q1.7-1 3.2-.3M2.3-90.6q1.7-.7 3.200.3",shade(p.hair,.8),.8))+area("M-3.2-81.8q3.2 1 6.4 0-.8 3.4-3.2 3.4t-3.2-3.4z","#8E2F2A")
  +(p.style==="bald"?"":p.style==="curly"?[[-8,-94],[-3,-98],[3,-98],[8,-94]].map(([x,y])=>dot(x,y,4.8,p.hair)).join(""):p.style==="short"?area("M-11.2-86Q-13-100 0-100 13-100 11.2-86 10-91.5 7-93.5 1-91-6-94-9.5-91.5-11.2-86z",p.hair):area("M-11.4-85Q-13.5-100 0-100 13.5-100 11.4-85 9-92 3-95-5-93-11.4-85z",p.hair));
const headSide=(p,calm)=>'<rect x="-3" y="-79" width="6.4" height="8" fill="'+shade(p.skin,.86)+'"/><ellipse cx=".5" cy="-87" rx="10" ry="11" fill="'+p.skin+'"/>'+area("M9.5-88.5q3.6 1.8 2.4 3.6-1 1-3 .6z",p.skin)
  +(p.beard?area("M-3-85Q0-75.2 6-75.8 10.5-77 10-82.5 6-83 3.5-82 1-86-3-85z",p.hair):"")+'<ellipse cx="4.5" cy="-82.5" rx="2.2" ry="1.4" fill="#F0705E" opacity=".3"/>'
  +(calm?line("M4.4-87q1.5 1.5 3.2 0",INK,.9):dot(6.2,-87.5,1.25,INK)+line("M4.6-91q1.7-.9 3.3 0",shade(p.hair,.8),.8))+line("M5.2-80.8q2.4 1 4-.8","#8E2F2A",1)+dot(-3,-86,2,shade(p.skin,.9))
  +(p.style==="bald"?"":p.style==="curly"?[[-7,-92],[-3.5,-97],[2,-98.5],[7,-96]].map(([x,y])=>dot(x,y,4.8,p.hair)).join(""):area("M-9.8-81Q-13.5-100 0-100 10-100.5 10.5-92.5 5-94.5 0-92.5-1.5-88-4.5-87.5-5-82-7.5-80z",p.hair));
/* what a hand is holding, drawn around the hand at 0,0 with the arm hanging down */
const HOLD={suitcase:'<rect x="-13" y="4" width="26" height="19" rx="2.5" fill="#8A5A34"/><path d="M-13 12h26" fill="none" stroke="#6B4325" stroke-width="1.4"/><path d="M-4 4V1h8v3" fill="none" stroke="#5E3A1F" stroke-width="1.8"/><rect x="-9" y="4" width="2.4" height="19" fill="#6B4325"/><rect x="6.6" y="4" width="2.4" height="19" fill="#6B4325"/>',
  flowers:area("M-5-6L0 9 5-6z","#FFF3DC")+line("M-3-8L0 3 3-8M0-11V3","#2F8A4E",1.3)+[[-5,-10,"#FF5B6E"],[0,-14,"#FFD23F"],[5,-10,"#FF8FB0"],[-2,-8,"#FFFFFF"],[2.5,-7,"#E94B7A"]].map(([x,y,c])=>dot(x,y,3.4,c)+dot(x,y,1.2,"#F5A524")).join(""),
  present:'<rect x="-9" y="-10" width="18" height="15" rx="1.5" fill="#2FA37A"/><rect x="-1.6" y="-10" width="3.2" height="15" fill="#FFD23F"/><rect x="-9" y="-4.5" width="18" height="3" fill="#FFD23F"/>'+line("M0-10q-7-8-7-2 1 3 7 2 6 1 7-2 0-6-7 2","#FFD23F",1.8),
  balloon:line("M0 0Q-5-18 0-36","#FFFFFF",.7)+'<g about="0 0" turn="-5 5" time="1.9" way="back"><ellipse cy="-47" rx="10" ry="12" fill="#FF7A85 #E03A4C"/><ellipse cx="-3.5" cy="-51" rx="2.2" ry="3.6" fill="#FFFFFF" opacity=".5"/></g>',
  glass:area("M-3.5-13h7l-1 6q-2.5 2.6-5 0z","#FFE08A")+line("M0-5V2M-2.6 2h5.2","#F3F6FF",1.1)};
/* an arm hanging from a shoulder at x,-68; up and bend are [from,to] turns of the whole arm and of the forearm */
const arm=(p,x,up,bend,t,c,hold,wait)=>{const q=(s,X,Y,r)=>r[0]===r[1]?fixed(X,Y,r[0],s):swing(X,Y,r[0],r[1],t,s,wait);
  return q(line("M"+x+"-68V-55",c,7)+q(line("M"+x+"-55V-44",c,6.4)+(hold?'<g transform="translate('+x+" -39.5)"+(up[0]+bend[0]&&hold!=="suitcase"?" rotate("+(-up[0]-bend[0])+")":"")+'">'+HOLD[hold]+"</g>":"")+dot(x,-40,3.5,p.skin),x,-55,bend),x,-68,up)};
const leg=(p,x,th,sh,t,c,skin)=>{const q=(s,X,Y,r)=>r[0]===r[1]?fixed(X,Y,r[0],s):swing(X,Y,r[0],r[1],t,s);
  return q(line("M"+x+"-42V-23",skin||c,skin?6:8.4)+q(line("M"+x+"-23V-5",skin||c,skin?5.4:7.4)+area("M"+(x-4)+"-5h7q6 1 6 5H"+(x-4)+"z",p.shoes),x,-23,sh),x,-42,th)};
const skirt=(p,side,flare)=>p.dress?area(side?"M-7-54L-"+(11+flare)+"-19Q0-15 "+(11+flare)+"-19L7-54z":"M-9.5-54L-"+(14+flare)+"-19Q0-15 "+(14+flare)+"-19L9.5-54z",p.dress+" "+shade(p.dress,.82)):"";
const bodyFront=p=>area("M-12.5-68Q-13-74-6-74.5H6Q13-74 12.5-68L10.5-39.5Q0-37-10.5-39.5z",(p.dress||p.top)+" "+shade(p.dress||p.top,.84))+(p.dress?"":line("M0-72V-40",shade(p.top,.72),.9))+area("M-4.5-74.5Q0-69 4.5-74.5z",shade(p.skin,.86));
const bodySide=p=>area("M-7.5-69Q-7-75 0-75 7.5-75 8-68L7.5-39.5Q0-37.5-7.5-39.5z",(p.dress||p.top)+" "+shade(p.dress||p.top,.84));
const feetFront=(p,c)=>[-5.2,5.2].map(x=>line("M"+x+"-42V-5",p.dress?p.skin:p.legs,p.dress?5.6:8.4)+area("M"+(x-5)+" 0q0-5 5-5t5 5z",p.shoes)).join("");
const shadow='<ellipse cy="1" rx="17" ry="3" fill="#0B0D22" opacity=".22"/>',bob=(s,n,t)=>'<g to="0 -'+n+'" time="'+t+'" way="back" ease="soft">'+s+"</g>";
function figure(p,pose,hold){
  const far=shade(p.top,.76),farLeg=p.dress?shade(p.skin,.85):shade(p.legs,.78),near=p.dress?p.skin:p.legs,sk=p.dress?p.skin:"";
  if(pose==="walk"||pose==="run"){const r=pose==="run",t=r?.28:.46,th=r?[-44,36]:[-25,25],sh=r?[14,72]:[2,32],rev=x=>[x[1],x[0]],u=r?[-44,48]:[-26,26],b=r?[-82,-70]:[-22,-10];
    return shadow+bob('<g transform="rotate('+(r?7:1.5)+' 0 -42)">'+headBack(p,1)+arm(p,0,r?u:hold==="suitcase"?[0,0]:u,b,t,far)+"</g>"+leg(p,0,rev(th),rev(sh),t,farLeg,p.dress?farLeg:"")+leg(p,0,th,sh,t,near,sk)+skirt(p,1,3)+'<g transform="rotate('+(r?7:1.5)+' 0 -42)">'+bodySide(p)+headSide(p)
      +(hold?arm(p,0,hold==="suitcase"?[-3,5]:[-38,-32],hold==="suitcase"?[-2,2]:[-52,-52],t,p.top,hold):arm(p,0,rev(u),b,t,p.top))+"</g>",r?3.5:1.8,t/2)}
  if(pose==="sit")return headBack(p,1)+arm(p,0,[-30,-30],[-45,-45],1,far)+bodySide(p)+line("M1-41H22V-5",farLeg,8)+line("M0-41H20V-5",near,8.4)+(p.dress?area("M-8-52L-8-37H19Q21-44 12-46z",p.dress):"")+area("M16-5h7q6 1 6 5H16z",p.shoes)+bob(headSide(p),.9,1.6)+arm(p,0,hold?[-28,-28]:[-22,-20],hold?[-70,-70]:[-48,-46],1.7,p.top,hold);
  const legs=shadow+(pose==="dance"?swing(0,-42,-5,5,.5,feetFront(p)):feetFront(p))+skirt(p,0,0),up=headFront(p),L=(u,b,t,w)=>arm(p,-11.8,u,b,t,p.top,"",w),R=(u,b,t,h,w)=>arm(p,11.8,u,b,t,p.top,h,w);
  if(pose==="cheer")return bob(legs+headBack(p)+L([150,168],[14,4],.32)+R([-150,-168],[-14,-4],.32,hold)+bodyFront(p)+up,5,.32);
  if(pose==="dance")return'<g about="0 0" turn="-3.5 3.5" time=".5" way="back" ease="soft">'+legs+headBack(p)+bodyFront(p)+L([35,115],[40,60],.5)+R([-115,-35],[-60,-40],.5,hold)+swing(0,-76,4,-4,.5,up)+"</g>";
  const rest=hold&&hold!=="suitcase"?[[-18,-18],[-92,-92]]:hold?[[-5,-5],[-2,-2]]:[[-9,-6],[-6,-4]];
  if(pose==="wave")return legs+bob(headBack(p)+L([9,9],[6,6],1)+bodyFront(p)+swing(0,-76,2,6,.8,up)+(hold?arm(p,-11.8,[18,18],[30,30],1,p.top,hold):"")+R([-132,-126],[-55,-8],.34),.7,1.5);
  return legs+bob(headBack(p)+L([6,9],[4,6],1.9)+bodyFront(p)+swing(0,-76,-1.5,1.5,2.3,up)+R(rest[0],rest[1],1.9,hold),.9,1.9);
}
function couple(a,b,pose){
  const far=p=>p.dress?shade(p.skin,.85):shade(p.legs,.78),near=p=>p.dress?p.skin:p.legs,legs=p=>line("M-2.5-42V-5",far(p),p.dress?5.6:8)+area("M-6.5 0q0-5 4-5h4q6 1 6 5z",p.shoes)+line("M3-42V-5",near(p),p.dress?5.6:8.4)+area("M-1 0q0-5 4-5h4q6 1 6 5z",p.shoes)+skirt(p,1,0);
  const flip=s=>'<g transform="scale(-1 1)">'+s+"</g>",put=(x,s)=>'<g transform="translate('+x+' 0)">'+s+"</g>",wide='<ellipse cy="1" rx="30" ry="3.5" fill="#0B0D22" opacity=".22"/>';
  if(pose==="hands")return wide+put(-17,figure(a,"stand").replace(shadow,""))+put(17,figure(b,"stand").replace(shadow,""))+line("M-6-60L0-45",a.top,6.6)+line("M6-60L0-45",b.dress||b.top,6.6)+dot(-.8,-44,3.6,a.skin)+dot(1.4,-43.5,3.4,b.skin);
  if(pose==="dance"){const step=(p,t)=>swing(0,-42,-7,7,t,legs(p));
    return'<g about="0 0" turn="-3 3" time=".9" way="back" ease="soft">'+wide+put(-15,headBack(a,1)+step(a,.9)+bodySide(a)+swing(0,-76,3,-3,.9,headSide(a,1)))+put(15,flip(headBack(b,1)+step(b,.9)+bodySide(b)+swing(0,-76,-3,3,.9,headSide(b,1))))
      +line("M13-66L1-57",shade(b.dress||b.top,.82),6.2)+line("M-13-66L-1-56",shade(a.top,.86),6.4)+dot(0,-56.5,3.8,b.skin)+line("M-13-65Q-2-50 11-52",a.top,6.8)+dot(13,-52,3.5,a.skin)+line("M14-67Q2-60-10-67",b.dress||b.top,6.4)+dot(-12.5,-67.5,3.4,b.skin)+"</g>"}
  /* a hug (or a kiss): close together, heads touching, arms round each other */
  const kiss=pose==="kiss",gap=kiss?9:7.5;
  return wide+'<g about="0 0" turn="-1.8 1.8" time="1.7" way="back" ease="soft">'+put(-gap,headBack(a,1)+legs(a))+put(gap,flip(headBack(b,1)+legs(b)))+line("M"+gap+"-65Q0-60-"+(gap+7)+"-63",shade(b.dress||b.top,.82),6.4)
    +put(-gap,bodySide(a))+put(gap,flip(bodySide(b)))+(kiss?put(-gap-1.5,fixed(0,-76,3,headSide(a,1)))+put(gap+1.5,flip(fixed(0,-76,3,headSide(b,1)))):put(-gap+.5,fixed(0,-76,9,headSide(a,1)))+put(gap-1,'<g transform="translate(0 2)">'+flip(fixed(0,-76,12,headSide(b,1)))+"</g>"))
    +line("M-"+(gap+1)+"-66Q0-54 "+(gap+5)+"-53",a.top,7)+dot(gap+7,-53,3.5,a.skin)+line("M"+(gap+1)+"-67Q2-68-"+(gap+4)+"-60",b.dress||b.top,6.6)+dot(-gap-6,-59,3.4,b.skin)+"</g>";
}
const PART={
  person(a){const p=look(a,"");let s=figure(p,a.pose||"stand",a.holding);if(a.stop)s='<g hide="'+a.stop+'">'+s+'</g><g show="'+a.stop+'">'+figure(p,a.then||"stand",a.holding)+"</g>";return a.child==="yes"?'<g transform="scale(.62 .6)">'+s+"</g>":s},
  pair:a=>couple(look(a,""),look(a,"2"),a.pose||"hug"),
  dog(a){const c=a.coat||"#B5702F",d=shade(c,.72),l=shade(c,1.35),tail=(x,y)=>'<g about="'+x+" "+y+'" turn="-24 22" time=".18" way="back" ease="soft">'+line("M"+x+" "+y+"Q"+(x-9)+" "+(y-4)+" "+(x-10)+" "+(y-15),c,4)+"</g>";
    const head=(x,y)=>'<g transform="translate('+x+" "+y+')"><g about="-4 6" turn="-3 4" time=".7" way="back" ease="soft"><ellipse rx="9" ry="8" fill="'+c+'"/><ellipse cx="8" cy="3" rx="6.5" ry="4.6" fill="'+l+'"/>'+dot(13.5,.8,1.9,INK)+dot(3,-2,1.4,INK)+area("M8 7q3 1 4-.5 1 6-1.5 6.5-2.5 0-2.5-6z","#F2707E")+area("M-6-7q-7 2-6 13 1 4 5 2 4-6 5-12z",d)+"</g></g>";
    const pose=k=>k==="run"?'<ellipse cy="1" rx="22" ry="2.5" fill="#0B0D22" opacity=".22"/>'+bob([[-13,d,0],[11,d,1]].map(([x,q,o])=>swing(x,-17,o?-38:34,o?34:-38,.2,line("M"+x+"-17V-2",q,5))).join("")+tail(-17,-25)+line("M-12-23Q0-26 12-24",c,14)+[[-11,1],[13,0]].map(([x,o])=>swing(x,-17,o?-38:34,o?34:-38,.2,line("M"+x+"-17V-2",c,5.4))).join("")+head(21,-35)+line("M13-31l7 5","#E03A4C",3),4,.2)
      :k==="sit"?'<ellipse cy="1" rx="17" ry="2.5" fill="#0B0D22" opacity=".22"/>'+tail(-12,-6)+area("M-14 0Q-18-20-2-30L10-32Q14-18 11 0z",c)+area("M4-28Q12-24 10-6L6-6Q8-18 2-24z",l)+line("M8-14V-2",d,5)+line("M10-14V-2",c,5.4)+line("M-8-3h8",d,6)+head(9,-40)+line("M3-34l9 3","#E03A4C",3)
      :'<ellipse cy="1" rx="21" ry="2.5" fill="#0B0D22" opacity=".22"/>'+line("M-10-18V-2M14-18V-2",d,5)+tail(-17,-25)+line("M-12-23Q0-25 12-24",c,14)+line("M-14-18V-2M11-18V-2",c,5.4)+head(21,-36)+line("M13-32l7 5","#E03A4C",3);
    return a.stop?'<g hide="'+a.stop+'">'+pose(a.pose||"run")+'</g><g show="'+a.stop+'">'+pose(a.then||"stand")+"</g>":pose(a.pose||"stand")},
  car(a){const c=a.colour||"#E2402F",d=shade(c,.78),roll=x=>'<g transform="translate('+x+' -12)">'+dot(0,0,12,"#1C1B2B")+(a.stop==="0"?"":'<g about="0 0" turn="0 360" time=".7" way="loop"'+(a.stop?' until="'+a.stop+'"':"")+">")+dot(0,0,7,"#D9DEEA")+area("M-1.4-6.4h2.8v12.8h-2.8zM-6.4-1.4h12.8v2.8H-6.4z","#8C93AB")+(a.stop==="0"?"":"</g>")+dot(0,0,2,"#4B5068")+"</g>";
    return'<ellipse rx="58" ry="4" fill="#0B0D22" opacity=".3"/>'+(a.lights==="yes"?'<path d="M50-27L125-44V-2L50-20z" fill="#FFF0B8 #FFF0B8" opacity=".22"/>':"")+'<g to="0 -1.3" time=".3" way="back"'+(a.stop?' until="'+a.stop+'"':"")+'><g transform="translate(-56 -54)">'
      +(a.luggage==="yes"?area("M30-3h44v2.5H30z","#2B2D42")+'<rect x="33" y="-17" width="20" height="14" rx="2.5" fill="#8A5A34"/>'+area("M40-19h6v3h-6zM33-11h20v1.8H33z","#5E3A1F")+'<rect x="56" y="-14" width="15" height="11" fill="#2FA37A"/>'+area("M62.3-14h2.5v11h-2.5zM56-9.5h15v2H56zM63.5-14q-7-6-5-1zM63.5-14q7-6 5-1z","#FFD23F"):"")
      +area("M2 36V24q0-9 11-11l9-1.5Q33-1 48-1h17q14 0 26 14.5l12 2.5q7 2 7 9v10q0 4-4 4H6q-4 0-4-3z",shade(c,1.12)+" "+c)+area("M2 30h108v5q0 4-4 4H6q-4 0-4-3z",d)+area("M29 13q8-10 19-10h4v11H28.5z","#BFE3F5")+area("M57 3h8q11 0 20 11H57z","#BFE3F5")
      +(a.driver==="no"?"":area("M60 14q0-4 5-4.5 6 0 6.5 4.5z",a.top||"#2B4BFF")+dot(66.5,6.8,4,a.skin||"#F2BE96")+area("M62.3 6.5q-.4-5 4.4-5t4.4 3.6q-3-1.2-5-.6-1.6 1.4-2 3z",a.hair||"#3F2618"))
      +area("M74 14l3-5 1.300.8-2.6 4.2z","#1C1B2B")+'<rect x="59" y="18" width="8" height="2" rx="1" fill="'+shade(c,.6)+'"/>'+area("M103 21q7 1 7 7h-6z","#FFF3C4")+area("M2 21h5v6H2z","#FFB03A")+"</g></g>"+roll(-30)+roll(32)},
  plane(a){const c=a.colour||"#E2402F";return'<g to="0 -3" time="1.8" way="back" ease="soft">'+area("M-60-14L-78-44H-64L-44-20z",c)+area("M-20-6L-46 12h14L10-4z",shade("#E8EDF7",.8))+area("M-72-20Q-66-30-30-30H44Q70-28 76-16 70-2 44-2H-26Q-60-4-72-20z","#FFFFFF #D3DBEA")+area("M-70-16Q-30-10 75-14 70-2 44-2H-26Q-58-4-70-16z",c,' opacity=".9"')+area("M54-26q12 3 16 8H56z","#4B6B8C")+[-34,-22,-10,2,14,26,38].map(x=>'<rect x="'+x+'" y="-24" width="6" height="7" rx="2.5" fill="#5C86AD"/>').join("")+area("M0-10L-34 22h16L30-8z","#F4F7FD #B9C4D8")+'<rect x="-18" y="4" width="18" height="7" rx="3.5" fill="'+shade(c,.8)+'"/>'+area("M-60-20L-82-10h12l22-7z","#E8EDF7")+"</g>"},
  house(a){const w=a.wall||"#FFF4E2",r=a.roof||"#4A4C6B",d=a.door||"#C8322F",lit=a.lit!=="no",gl=lit?"#FFE9A6 #FFC861":"#A9CDE4 #7FA9C6",win=(x,y)=>'<rect x="'+(x-2)+'" y="'+(y-2)+'" width="30" height="28" rx="1.5" fill="#7A4A2B"/><rect x="'+x+'" y="'+y+'" width="26" height="24" fill="'+gl+'"/>'+area("M"+(x+12)+" "+y+"h2v24h-2zM"+x+" "+(y+11)+"h26v2h-26z","#7A4A2B")+'<rect x="'+(x-4)+'" y="'+(y+26)+'" width="34" height="4" fill="'+(a.snow==="yes"?"#FFFFFF":shade(w,.85))+'"/>',leaf='<rect x="-46" y="-52" width="30" height="52" fill="'+d+'"/><rect x="-42" y="-47" width="22" height="16" rx="1.5" fill="'+shade(d,.8)+'"/><rect x="-42" y="-26" width="22" height="20" rx="1.5" fill="'+shade(d,.8)+'"/>'+dot(-20,-28,1.9,"#FFD98A");
    return(lit?'<ellipse cy="-40" rx="130" ry="70" fill="glow #FFD98A" opacity=".5"/>':"")+'<rect x="38" y="-128" width="15" height="30" fill="#8A4B3C"/><rect x="35" y="-131" width="21" height="5" fill="'+(a.snow==="yes"?"#FFFFFF":"#6E3A30")+'"/>'+[0,1.1,2.2].map(t=>'<g from="0 0" to="10 -32" size=".6 2" fade=".5 0" time="3.3" wait="'+t+'" way="loop">'+dot(45,-137,5,"#FFFFFF")+"</g>").join("")
      +'<rect x="-70" y="-76" width="140" height="76" fill="'+w+" "+shade(w,.9)+'"/>'+area("M-82-74L-50-114H50L82-74z",a.snow==="yes"?"#FFFFFF #DCE6F5":shade(r,1.15)+" "+r)+(a.snow==="yes"?area("M-82-74q8 9 16 1 8 9 17 1 9 8 17 0 8 9 17 0 8 8 16 0 9 9 17 0 8 8 16 0 9 9 16 0 8 8 16-2-60-6-148 0z","#FFFFFF"):'<rect x="-73" y="-76" width="146" height="4" fill="'+shade(r,.8)+'"/>')
      +win(-6,-58)+win(34,-58)+'<rect x="-49" y="-55" width="36" height="55" fill="#7A4A2B"/><rect x="-46" y="-52" width="30" height="52" fill="'+(lit?"#FFE9A6 #FFD27A":"#5C4A3A")+'"/>'+(a.open?'<g hide="'+a.open+'">'+leaf+'</g><g show="'+a.open+'"><rect x="-46" y="-52" width="7" height="52" fill="'+shade(d,.75)+'"/></g>':leaf)+'<rect x="-52" y="-3" width="42" height="4" fill="#B9A58A"/>'},
  tree(a){const k=a.kind||"round",sn=a.snow==="yes",c=a.colour||(k==="palm"?"#3E9B4F":k==="pine"?"#1F6B4A":"#3F8F4F"),sway=(y,s)=>'<g about="0 '+y+'" turn="-1.2 1.2" time="2.6" way="back" ease="soft">'+s+"</g>",cap=(y,w)=>sn?area("M0-"+(y+30)+"L-"+w+"-"+(y+8)+"q"+w/3+" 7 "+w*.66+" 0t"+w*.66+" 0 "+w*.66+" 0z","#FFFFFF"):"";
    if(k==="palm")return'<ellipse rx="14" ry="2.5" fill="#0B0D22" opacity=".2"/>'+area("M-5 0Q-2-45 6-84L11-83Q4-45 5 0z","#A0703F #7A5230")+sway(-84,[[-46,-62],[-38,-90],[-14,-112],[28,-112],[52,-92],[60,-64]].map(([x,y],i)=>area("M8-86Q"+(x+8)/2+" "+(y-14)+" "+x+" "+y+"Q"+(x+12)/2+" "+(y+2)+" 8-82z",i%2?c:shade(c,.82))).join("")+dot(5,-81,4,"#6B4325")+dot(12,-80,4,"#7A4E2B"));
    if(k==="pine")return'<ellipse rx="22" ry="3" fill="#0B0D22" opacity=".2"/><rect x="-4" y="-16" width="8" height="16" fill="#5A3A26"/>'+sway(-10,[[12,30,.8],[34,24,.92],[56,18,1.06]].map(([y,w,s])=>area("M0-"+(y+38)+"L-"+w+"-"+y+"Q0-"+(y-6)+" "+w+"-"+y+"z",shade(c,s))+(sn?area("M0-"+(y+38)+"L-"+w*.55+"-"+(y+15)+"q"+w*.18+" 6 "+w*.36+" 0t"+w*.37+" 0 "+w*.37+" 0z","#FFFFFF"):"")).join(""));
    return'<ellipse rx="24" ry="3" fill="#0B0D22" opacity=".2"/>'+area("M-4.5 0L-3-40h6l1.5 40z","#6B4630")+sway(-34,dot(-15,-48,17,shade(c,.86))+dot(15,-47,18,shade(c,.8))+dot(0,-64,22,c)+dot(-7,-70,11,shade(c,1.16),' opacity=".6"')+(sn?area("M-20-72Q-14-88 0-87 15-88 20-72 12-78 6-73-2-79-8-73-15-78-20-72z","#FFFFFF"):""))}};
const drawn=new Map();
/* one part as script, standing at its place */
function part([k,a]){
  const at=(a.at||"0 0").split(/[ ,]+/),s=+(a.size||1),key=k+JSON.stringify(a);let t=drawn.get(key);
  if(!t){if(drawn.size>80)drawn.clear();t=read('<g transform="translate('+at[0]+" "+at[1]+") scale("+(a.facing==="left"?-s:s)+" "+s+')">'+PART[k](a)+"</g>",null,true);drawn.set(key,t)}
  return t[0];
}
const EASE={even:"linear",in:"ease-in",out:"ease-out",soft:"ease-in-out",spring:"cubic-bezier(.3,1.7,.5,1)"},pt=s=>s.split(/[ ,]+/);
/* the numbers behind a moving group, with everything not mentioned filled in; null when it does not move */
function motion(a){
  if(!(a.from||a.to||a.turn||a.size||a.fade))return null;
  const ends=(v,d)=>{const q=v?v.split(" "):[];return q.length>1?q:[d,q.length?q[0]:d]},way=a.way||"back",time=Math.max(.1,+(a.time||4)),wait=+(a.wait||0);
  return{f:pt(a.from||"0 0"),e:pt(a.to||"0 0"),r:ends(a.turn,"0"),s:ends(a.size,"1"),o:ends(a.fade,"1"),way,time,wait,about:a.about?pt(a.about):null,ease:a.ease||(way==="loop"?"even":way==="once"?"out":"soft"),
    n:a.until&&way!=="once"?Math.max(1,Math.round((+a.until-wait)/time)):0};
}
let made=0;
/* the picture as moving SVG for the page; its styles are the .film rules */
function play(raw,box){
  const id="fe"+(++made),fills=new Map(),ink=v=>{if(!/ /.test(v))return v;if(!fills.has(v))fills.set(v,id+"-"+fills.size);return"url(#"+fills.get(v)+")"};
  const go=t=>t.map(n=>{
    const[k,a,c]=n;if(KIND[k].part)return go([part(n)]);
    if(k!=="g"){const fs=k==="text"?Math.min(+(a["font-size"]||16),a.width?a.width/(Math.max(3,c.length)*.6):99):0;
      const s=Object.keys(a).filter(x=>k!=="text"||!/^(font-size|width)$/.test(x)).map(x=>" "+x+'="'+(x==="fill"?ink(a[x]):a[x])+'"').join("");
      return"<"+k+(a.fill?"":' fill="#2A2F55"')+s+(a.stroke?' stroke-linecap="round" stroke-linejoin="round"':"")+(k==="text"?' font-size="'+fs.toFixed(1)+'"'+(a.stroke?' paint-order="stroke"':"")+">"+c+"</text>":"/>")}
    let inner=go(c);const q=motion(a);
    if(q)inner='<g class="mv '+q.way+(q.about?"":" ct")+(q.n?" un":"")+'" style="--fx:'+q.f[0]+"px;--fy:"+q.f[1]+"px;--tx:"+q.e[0]+"px;--ty:"+q.e[1]+"px;--r0:"+q.r[0]+"deg;--r1:"+q.r[1]+"deg;--s0:"+q.s[0]+";--s1:"+q.s[1]+";--o0:"+q.o[0]+";--o1:"+q.o[1]+";--px:"+(q.about?q.about[0]:0)+"px;--py:"+(q.about?q.about[1]:0)+"px"+";--t:"+q.time+"s;--w:"+q.wait+"s;--e:"+EASE[q.ease]+(q.n?";--n:"+q.n:"")+'">'+inner+"</g>";
    if(a.show)inner='<g class="sh" style="--w:'+a.show+'s">'+inner+"</g>";
    if(a.hide)inner='<g class="hd" style="--w:'+a.hide+'s">'+inner+"</g>";
    return a.transform||a.opacity?"<g"+(a.transform?' transform="'+a.transform+'"':"")+(a.opacity?' opacity="'+a.opacity+'"':"")+">"+inner+"</g>":inner}).join("");
  const body=go(read(raw));
  return'<svg viewBox="0 0 320 200"'+(box||"")+">"+defs(fills)+'<rect width="320" height="200" fill="#8FD3F4"/>'+body+"</svg>";
}
function defs(fills){let s="";fills.forEach((id,v)=>{const p=v.split(" ");s+=p[0]==="glow"?'<radialGradient id="'+id+'"><stop offset="0" stop-color="'+p[1]+'"/><stop offset=".35" stop-color="'+p[1]+'" stop-opacity=".55"/><stop offset="1" stop-color="'+p[1]+'" stop-opacity="0"/></radialGradient>':'<linearGradient id="'+id+'" x1="0" y1="0" '+(p[2]?'x2="1" y2="0"':'x2="0" y2="1"')+'><stop offset="0" stop-color="'+p[0]+'"/><stop offset="1" stop-color="'+p[1]+'"/></linearGradient>'});return s?"<defs>"+s+"</defs>":""}
const kept=new Map(),clean=raw=>{if(!raw||typeof raw!=="string")return"";if(kept.has(raw))return kept.get(raw);const s=write(read(raw));if(kept.size>30)kept.clear();kept.set(raw,s);return s};
return{read,write,clean,play,motion,part,defs,KIND,EASE};
})();
/*/film-engine*/
export { FILM };

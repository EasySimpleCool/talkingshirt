// On-page iOS-style keyboard for touch devices. iOS won't open its own
// keyboard from a programmatic focus(), so this one shows instead.
(()=>{
const i=document.getElementById("autoKeyboard");
if(!i||matchMedia("(hover: hover) and (pointer: fine)").matches)return;
i.inputMode="none";
const add=(d,t)=>d.appendChild(document.createElement(t)),h=add(document.body,"ios-keys"),r=h.attachShadow({mode:"open"});
h.hidden=true;
add(r,"style").textContent=`
:host{position:fixed;inset:auto 0 0;z-index:99999;max-width:540px;margin:auto;padding:4px 0 calc(6px + env(safe-area-inset-bottom));background:#d1d5db;touch-action:manipulation;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
div{display:flex;justify-content:center}
button{appearance:none;position:relative;flex:none;width:10%;height:clamp(37px,10dvh,54px);border:0;padding:0;background:none;color:#08090b;font:24px -apple-system,Arial,sans-serif}
button:before{content:"";position:absolute;inset:5px 3px;border-radius:6px;background:var(--b,white);box-shadow:0 1px #858991;z-index:-1}
.f{--b:#acb3be}
button:active:before{background:#929ba9}
.t button{flex:1}
.t :first-child,.t :last-child{flex:none;width:12%}
.t :first-child{margin-right:3%}
.t :last-child{margin-left:3%}
.s,div:last-child button{font-size:16px}
div:last-child button{width:13%}
div:last-child .f:not(.s){font-size:27px}
div:last-child :nth-child(3){flex:1}
div:last-child :last-child{width:24%;--b:#007aff;color:white}`;
let p=0,u=!i.value;
const m=["ABC","123","#+=","☺︎"];
function draw(){
const a=["qwertyuiop asdfghjkl zxcvbnm",'1234567890 -/:;()$&@" .,?!\'','[]{}#%^*+= _\\|~<>€£¥• .,?!\'',"😂🤣🥹😍😎😭🙃😘😅🤔 👍👏🙌🙏🔥💯🤍🖤💙 🎉🚀💀💪🤝✨😈"][p];
const l=(u&&!p?a.toUpperCase():a).split(" ").map(s=>[...s]);
l[2].unshift([u?"⬆︎":"⇧","#+=","123","#+="][p]);
l[2].push("⌫");
l.push([p&&p!=3?"ABC":"123",p==3?"ABC":"☺︎","space","Done"]);
r.querySelectorAll("div").forEach(d=>d.remove());
for(let row of l){
let d=add(r,"div");
if(row==l[2])d.className="t";
for(let k of row){
let b=add(d,"button");
b.textContent=k;
if(k=="⇧"||k=="⌫"||m.includes(k))b.className=k.length==3?"f s":"f";
const label={"⇧":"Shift","⬆︎":"Shift","⌫":"Delete","☺︎":"Emoji"}[k];
if(label)b.ariaLabel=label;
}
}
}
draw();
i.addEventListener("focus",()=>h.hidden=false);
r.addEventListener("mousedown",e=>e.preventDefault());
r.addEventListener("click",e=>{
let k=e.target.textContent;
if(e.target.tagName!="BUTTON")return;
if(k=="Done"){i.blur();h.hidden=true;return}
i.focus({preventScroll:true});
if(k=="⇧"||k=="⬆︎")u=!u;
else if(m.includes(k))p=m.indexOf(k);
else{
let a=i.selectionStart,b=i.selectionEnd;
if(k=="⌫"){
k="";
if(a==b&&a)a=new Intl.Segmenter().segment(i.value).containing(a-1).index;
}
if(k=="space")k=" ";
if(i.maxLength>=0&&i.value.length+a-b+k.length>i.maxLength)return;
i.setRangeText(k,a,b,"end");
i.dispatchEvent(new Event("input",{bubbles:true}));
if(p&&k==" ")p=0;
else if(u==!i.value)return;
u=!i.value;
}
draw();
});
})();

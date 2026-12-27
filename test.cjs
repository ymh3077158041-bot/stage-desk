'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');
const parts=[...html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)].map(x=>x[1]);
assert.equal(parts.length,3);
for(let js of parts)new vm.Script(js);
let env={module:{exports:{}},crypto:require('node:crypto').webcrypto};
vm.runInNewContext(parts[0],env);
const S=env.module.exports,ex=[{"label":"有效-基础双行LF","text":"星岚\n云舟","ok":true,"size":2},{"label":"有效-CRLF首尾空格空行与大小写","text":"  Aurora  \r\n   \r\n  Borealis  \r\n","ok":true,"size":2},{"label":"有效-仅CR全角字母数字","text":"Ａｌｐｈａ ０１\rＢｅｔａ ０２\r","ok":true,"size":2},{"label":"有效-复合字符表情与标点","text":"Café  ☕！\n星岚🌟","ok":true,"size":2},{"label":"有效-HTML文字标签","text":"<b>星岚</b>\n<i>云舟</i>","ok":true,"size":2},{"label":"有效-不识别表头与数字后缀","text":"姓名\n编号 01\n编号 02","ok":true,"size":3},{"label":"有效-18码点边界含表情","text":"😀一二三四五六七八九十一二三四五六七","ok":true,"size":1},{"label":"有效-内部多空格与不同标点","text":"星  岚！\n星 岚？","ok":true,"size":2},{"label":"无效-仅空白行空列表","text":"\n   \n\r\n","ok":false,"size":0},{"label":"无效-大小写重复","text":"AURORA\naurora","ok":false,"size":0},{"label":"无效-NFKC全角重复","text":"ＡＵＲＯＲＡ\naurora","ok":false,"size":0},{"label":"无效-连续空白重复","text":"星  岚\n星 岚","ok":false,"size":0},{"label":"无效-NFKC复合字符重复","text":"Café\nCafé","ok":false,"size":0},{"label":"无效-内部tab整份拒绝","text":"星岚\n云舟\t晨星\n松果","ok":false,"size":0},{"label":"无效-19码点超长","text":"😀一二三四五六七八九十一二三四五六七八","ok":false,"size":0},{"label":"无效-零宽空格U+200B","text":"星​岚\n云舟","ok":false,"size":0},{"label":"无效-双向控制U+202E","text":"投影‮甲\n云舟","ok":false,"size":0},{"label":"无效-控制字符U+0001","text":"星岚\u0001云舟\n松果","ok":false,"size":0}];
const pack=g=>JSON.parse(JSON.stringify(g)),names=n=>Array.from({length:n},(_,i)=>'来宾 '+(i+1)).join('\n');
for(let c of ex)test('名单 · '+c.label,()=>{if(!c.ok)assert.throws(()=>S.read(c.text));else assert.equal(S.read(c.text).length,c.size)});
test('精确保留称呼，不把数字转成数值',()=>assert.deepEqual(pack(S.read('007\r\n甲  乙\r\n001\n甲 乙2')),['007','甲  乙','001','甲 乙2']));
test('限额与人数',()=>{let g=S.start(names(1500));assert.equal(S.left(g),1500);assert.throws(()=>S.start(names(1501)));for(let n of [-1,.1,0,NaN,9,Infinity,'1'])assert.throws(()=>S.draw(g,'纪念',n));assert.throws(()=>S.draw(g,'',2));assert.equal(g.rounds.length,0)});
test('跨轮、跨奖项唯一并拒绝超出余量',()=>{
 let g=S.start(names(1500));for(let i=0;i<187;i++)S.draw(g,'环节'+(i+1),8);
 assert.equal(S.left(g),4);assert.throws(()=>S.draw(g,'末轮',5));assert.equal(g.rounds.length,187);
 S.draw(g,'末轮',4);assert.equal(S.left(g),0);assert.equal(S.played(g).size,1500);assert.throws(()=>S.draw(g,'更多',1));assert.equal(S.left(S.check(pack(g))),0);
});
test('彩排与正式名单隔离，存档恢复后继续排除已选',()=>{
 let trial=S.start('A\nB'),actual=S.start('A\nB');S.draw(trial,'测试',2);assert.equal(S.left(actual),2);
 let i=S.draw(actual,'正式',1).ids[0], copy=S.check(pack(actual));
 let j=S.draw(copy,'二轮',1).ids[0];assert.notEqual(i,j);assert.equal(S.left(actual),1);
});
test('缺席保留原始记录，不能重补，补选者也可缺席',()=>{
 let g=S.start(names(5)),a=S.draw(g,'礼遇',2).ids[0];
 assert.throws(()=>S.replace(g,0,a));S.mark(g,0,a);assert.throws(()=>S.mark(g,0,a));
 let b=S.replace(g,0,a).ids[0];assert.throws(()=>S.replace(g,0,a));assert.notEqual(a,b);
 S.mark(g,1,b);let c=S.replace(g,1,b).ids[0];
 assert.equal(new Set([a,b,c]).size,3);assert.equal(S.left(g),1);assert.deepEqual(pack(S.check(pack(g))),pack(g));
 assert.match(S.csv(g),/缺席/);assert.match(S.csv(g),/补选/);
});
test('存档解析拒绝改坏的引用、重复号码和越界',()=>{
 let g=S.start(names(8)),r=S.draw(g,'纪念',1);S.mark(g,0,r.ids[0]);S.replace(g,0,r.ids[0]);let untouched=JSON.stringify(g);
 for(let change of [
  x=>x.names.push(x.names[0]),x=>x.names[0]='\n',x=>x.rounds[0].ids[0]=100,x=>x.rounds[1].ids=x.rounds[0].ids,
  x=>x.rounds[0].absent=[100],x=>x.rounds[1].origin='12/1',x=>x.rounds[0].at='无',x=>x.rounds[1].name='新标题',
  x=>x.rounds[0].absent.push(x.rounds[0].absent[0]),x=>x.rounds[0].at=8640000000000001,x=>x.rounds[0].ids=[-1]
 ]){let v=pack(g);change(v);assert.throws(()=>S.check(v))}
 assert.equal(JSON.stringify(g),untouched);
});
test('CSV 保留引号、分隔符、前导零并将公式开头改为文本',()=>{
 let g=S.start('007\n+250\n=1+1\nA,"B"\n@代号\n1234567891234');S.draw(g,'-奖项',6);
 let data=S.csv(g);assert.equal(data[0],'\uFEFF');for(let target of ['"\'007"','"\'=1+1"','"A,""B"""','"\'@代号"','"\'+250"','"\'-奖项"','"\'1234567891234"'])assert(data.includes(target),target);
 assert.equal(data.trim().split('\r\n').length,7);
});
test('损坏名单和超额补选不会改动历史',()=>{
 let g=S.start('小满');let r=S.draw(g,'致意',1);S.mark(g,0,r.ids[0]);let s=JSON.stringify(g);assert.throws(()=>S.replace(g,0,0));assert.equal(JSON.stringify(g),s);
 assert.throws(()=>S.check({names:[null],rounds:[]}));assert.throws(()=>S.check(Object.create(null)));
});
test('页面无需外部资源、名单不写入浏览器存储',()=>{
 assert(!/XMLHttpRequest|localStorage|sessionStorage|indexedDB|\.innerHTML|\bfetch\s*\(|sendBeacon|<script\s+src|<link.*stylesheet|<img.*src=/i.test(html));
 assert(html.includes('textContent'));assert(html.includes('canvas'));
});

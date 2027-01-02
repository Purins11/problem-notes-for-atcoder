import asyncio
from pathlib import Path
from playwright.async_api import async_playwright
R=Path(__file__).resolve().parent.parent
VARS={'light':'--background-primary:#fff;--background-secondary:#f6f6f6;--text-normal:#222;--text-muted:#5c5c5c;--background-modifier-border:#e0e0e0;--interactive-accent:#7a5af5;--text-on-accent:#fff;--btn:#fff',
'dark':'--background-primary:#1e1e1e;--background-secondary:#262626;--text-normal:#dadada;--text-muted:#b3b3b3;--background-modifier-border:#363636;--interactive-accent:#7a5af5;--text-on-accent:#fff;--btn:#363636'}
SHIM='''
const mk=(p,t,o={})=>{const e=document.createElement(t);if(o.cls)e.className=o.cls;if(o.text!==undefined)e.textContent=o.text;if(o.type)e.type=o.type;if(o.placeholder)e.placeholder=o.placeholder;p.append(e);return e};
Object.assign(HTMLElement.prototype,{setText(t){this.textContent=t},createEl(t,o){return mk(this,t,o)},createDiv(o){return mk(this,"div",o)},createSpan(o){return mk(this,"span",o)},empty(){this.replaceChildren()},addClass(c){this.classList.add(c)}});
class MarkdownView{};const obs={MarkdownRenderChild:class{constructor(e){this.containerEl=e}},Plugin:class{},PluginSettingTab:class{},Platform:{isWin:true},Modal:class{constructor(){this.titleEl=document.querySelector('#m h3');this.contentEl=document.querySelector('#m div')}},Setting:class{},Notice:class{},MarkdownView,ItemView:class{constructor(l){this.contentEl=l}}};
const module={exports:{}},process={platform:"win32",env:{}};const require=n=>n==="obsidian"?obs:{};
'''
async def main():
  async with async_playwright() as pw:
    b=await pw.chromium.launch(); 
    for m,v in VARS.items():
      pg=await b.new_page(viewport={'width':680,'height':800})
      pg.on('pageerror',lambda e:print('ERR',e))
      await pg.set_content(f'''<style>:root{{{v};--radius-s:4px;--radius-m:8px;--font-ui-smaller:12px;--font-ui-small:13px;--font-monospace:monospace}}body{{margin:0;display:flex;gap:20px;background:var(--background-primary);color:var(--text-normal);font:14px sans-serif}}.p{{width:300px;padding:12px;box-sizing:border-box}}button{{border:1px solid var(--background-modifier-border);border-radius:5px;background:var(--btn);color:var(--text-normal);padding:4px 10px}}button.mod-cta{{background:var(--interactive-accent);color:#fff}}{(R/'styles.css').read_text()}</style><div class=p id=a></div><div class=p id=b></div><div id=l style="position:absolute;left:12px;top:560px;width:300px"><h3></h3><div></div></div><div id=m style="position:absolute;left:12px;top:420px;width:300px"><h3></h3><div></div></div><script>{SHIM}{(R/'main.js').read_text().replace('</script','<\\/script')}
window.ExcalidrawAutomate={{getAPI(){{}}}};
const view={{file:{{path:"n",basename:"abc400_c 2＾a b＾2"}},editor:{{getValue:()=>"頂点\\n## 入力\\n```\\nN M\\nA_1 B_1\\n⋮\\nA_M B_M\\n```\\n## 入力例 1\\n```\\n3 1\\n1 2\\n```\\n"}}}};
const go=(id,items)=>new ProblemPanel(document.getElementById(id),{{currentNote:()=>view,isSplit:()=>id=="a",problemInfo:()=>({{status:id=="a"?"解説AC":"挑戦中"}}),running:null,results:{{path:"n",limit:2,items}}}}).render();
window.ExcalidrawAutomate={{getAPI(){{}}}};
new ProblemPanel(document.body.appendChild(Object.assign(document.createElement("div"),{{className:"p",style:"position:absolute;left:320px;top:560px;background:var(--background-primary)"}})),{{currentNote:()=>null,isSplit:()=>false}}).render();
go("a",[{{name:"1",status:"AC",ms:64,input:"20\\n",output:"5\\n",actual:"5\\n"}},{{name:"2",status:"AC",ms:61,input:"400\\n",output:"24\\n",actual:"24\\n"}}]);
go("b",[{{name:"1",status:"AC",ms:64,input:"20\\n",output:"5\\n",actual:"5\\n"}},{{name:"2",status:"WA",ms:2310,input:"400\\n",output:"24\\n",actual:"23\\n"}},{{name:"3",status:"RE",ms:70,input:"1\\n",output:"1\\n",actual:"",error:"Traceback (most recent call last):\\n  コードの4行目, in <module>\\n    print(n // 0)\\nZeroDivisionError: integer division or modulo by zero"}}]);
new ProblemModal(null,"import","",false,()=>{{}}).onOpen();
</script>''')
      await pg.screenshot(path=f'/tmp/panel_{m}.png'); await pg.close()
    for m,v in VARS.items():
      pg=await b.new_page(viewport={'width':700,'height':860}); pg.on('pageerror',lambda e:print('ERR',e))
      await pg.set_content(f'''<style>:root{{{v};--text-on-accent:#fff;--text-faint:{'#999' if m=='light' else '#777'};--radius-s:4px;--radius-m:8px;--font-ui-smaller:12px;--font-ui-small:13px;--font-ui-medium:15px;--font-monospace:monospace}}body{{margin:0;padding:24px;background:var(--background-primary);color:var(--text-normal);font:15px sans-serif}}a{{color:var(--interactive-accent)}}{(R/'styles.css').read_text()}</style><div id=s></div><script>{SHIM}{(R/'main.js').read_text().replace('</script','<\\/script')}
const ps=[];const today=localDate();let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
for(let n=0;n<74;n++){{const L="abcd"[Math.floor(rnd()*3.3)],c="abc"+(300+n),d=addDays(today,-Math.floor(rnd()*rnd()*82)),h=L>"b"&&rnd()<.55,st=n%9==0?"あとで":h?(rnd()<.3?"復習AC":"解説AC"):"自力AC";ps.push({{contest:c,task:c+"_"+L,status:st,solved:st=="あとで"?"":d,review:st=="解説AC"?addDays(d,7):"",file:{{basename:c+"_"+L+" 問題名"}}}})}}
ps.splice(0,ps.length,...ps.filter((p,i)=>p.status!="解説AC"||i%4==0));
new StatsBlock(document.getElementById("s"),{{collectProblems:()=>ps,statsBlocks:new Set()}}).onload();
</script>'''); await pg.screenshot(path=f'/tmp/stats_{m}.png'); await pg.close()
    await b.close()
asyncio.run(main())

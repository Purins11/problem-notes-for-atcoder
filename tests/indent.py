import asyncio
from pathlib import Path
from playwright.async_api import async_playwright
T=Path(__file__).resolve().parent; F='```python\n'
async def main():
  async with async_playwright() as pw:
    b=await pw.chromium.launch(); pg=await b.new_page(); pg.on('pageerror',lambda e:print('ERR',e)); await pg.set_content('<body></body>')
    await pg.evaluate("s=>{window.SRC=s}",(T/'../main.js').read_text()); await pg.add_script_tag(path='/tmp/indent.js')
    async def t(doc,keys,want,wrap=True):
        await pg.evaluate("d=>start(d)",(F+doc+'\n```\nafter') if wrap else doc)
        for k in keys: await (pg.keyboard.press(k[1:]) if k.startswith('!') else pg.keyboard.type(k))
        got=await pg.evaluate("text()"); want=(F+want+'\n```\nafter') if wrap else want
        assert got==want,f'\n--- got\n{got}\n--- want\n{want}'
    E,B='!Enter','!Backspace'
    await t('|',['for i in range(n):',E,'if i % 2 == 0:',E,'print(i)',E,B,B,'x = 1',E,'y'],'for i in range(n):\n    if i % 2 == 0:\n        print(i)\nx = 1\ny|')
    await t('|',['while True:  # くり返す: ',E,'break',E,'z'],'while True:  # くり返す: \n    break\nz|')
    await t('|',['def f(a):',E,'return a',E],'def f(a):\n    return a\n|')
    await t('s = "a:"|',[E],'s = "a:"\n|')
    await t('d = {|}',[E,'1: 2,',E,'3: 4'],'d = {\n    1: 2,\n    3: 4|\n}')
    await t('for i in a:|  print(i)',[E],'for i in a:\n    |print(i)')
    await t('\tif x:|',[E,B],'\tif x:\n\t|')
    await t('      |x',[B],'    |x')
    await t('ab|c',[B],'a|c')
    await t(' |x',[B],'|x')
    await t('returned = 1|',[E],'returned = 1\n|')
    await t('    x|',[E,'!Control+z'],'    x|')
    # コードブロックの外、ほかの言語、``` の行では何もしない（ふつうのEnterのまま）
    n=await pg.evaluate("""async()=>{const {pythonEnter:e,pythonBackspace:b}=plugin.constructor.internals;const out=[];for(const d of ["方針:|\\n```python\\nx\\n```","```js\\nif:|\\n```","```python|\\nx\\n```","```python\\nx\\n```|"]){await start(d);out.push(e(view),b(view))}return out}""")
    assert n==[False]*8,n
    await t('for x in y:|',[], 'for x in y:|'); await pg.evaluate("plugin.settings.autoIndent=false"); await pg.keyboard.press('Enter'); print('オフのとき:',repr(await pg.evaluate("text()")))
    K='!Tab'; L='list(map(int, input().split()))'; await pg.evaluate("plugin.settings.autoIndent=true")
    await t('|',['A = li',K],'A = '+L+'|')
    await t('|',['B = lli',K,'N'],'B = [list(map(int, input().split())) for _ in range(N|)]')
    await t('|',['li',K,E,'x'],L+'\nx|')
    for doc in ['xli|','a.li|','li|st','foo|']: await t(doc,[K],doc.replace('|','\t|'))  # 広げないときは、いつものTab
    await t('```js\nli|\n```',[K],'```js\nli\t|\n```',False); await t('li|',[K],'li\t|',False)
    await t('A = li|',[K,'!Control+z'],'A = li|')
    await pg.evaluate("window.SET={snippets:'pp = print($0)'}"); await t('pp|',[K],'print(|)'); await t('li|',[K],'li\t|'); await pg.evaluate("window.SET={snippets:''}"); await t('pp|',[K],'pp\t|')
    await b.close(); print('indent OK')
asyncio.run(main())

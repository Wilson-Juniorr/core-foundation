import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright, expect
P=Path('/dev-server/docs/verification/post-quote-rhythm')
def cand(i,name,**k):
 base=dict(runId=f'00000000-0000-4000-8000-00000000010{i}',contactId=f'00000000-0000-4000-8000-00000000020{i}',contactName=name,conversationId='c'+str(i),startedAt='2026-12-06T02:28:00Z',updatedAt='2026-12-06T02:30:00Z',status='active',contactsDone=0,lastContactAt=None,currentNextAt='2026-12-09T22:48:00Z',currentReason=None,nextAt='2026-12-08T13:00:00Z',nextReason='Entender em que ponto ficou a análise',responsible='system',discardedDrafts=0,droppedWait=None,opportunities=[],opportunityId=None,blocker=None)
 base.update(k);return base
state=dict(candidates=[
 cand(1,'Cliente sintético A',currentNextAt='2026-12-24T13:00:00Z',droppedWait=dict(excerpt='Não pode ser tão caro, pq mais pra frente quero colocar meus filhos',until='2026-12-24T13:00:00Z')),
 cand(2,'Cliente sintético B',status='paused',currentNextAt=None),
 cand(3,'Cliente sintético C',contactsDone=1,lastContactAt='2026-12-07T13:00:00Z',nextAt='2026-12-10T18:00:00Z',nextReason='Descobrir uma dúvida concreta',discardedDrafts=3),
 cand(4,'Cliente sintético D',opportunities=[dict(id='00000000-0000-4000-8000-000000000301',title='Cotação família'),dict(id='00000000-0000-4000-8000-000000000302',title='Cotação empresa')]),
 cand(5,'Cliente sintético E',nextAt=None,nextReason=None,responsible=None,blocker='Há um envio em andamento ou sem confirmação. Resolva na conversa antes de trocar. Nada foi alterado.'),
],stages=[dict(id='00000000-0000-4000-8000-000000000401',name='Novo negócio'),dict(id='00000000-0000-4000-8000-000000000402',name='Cotação enviada')],calls=[],failRun='00000000-0000-4000-8000-000000000103')
FN="""export const listLegacyAdoptionFn=async()=>{const s=window.fixtureState;return structuredClone({candidates:s.candidates,stages:s.stages})};
export const adoptLegacyRunFn=async(arg)=>{const s=window.fixtureState;s.calls.push(arg.data);if(arg.data.runId===s.failRun)return {ok:false,error:'O acompanhamento mudou enquanto você conferia. Atualize a lista e confirme de novo. Nada foi alterado.'};const c=s.candidates.find(x=>x.runId===arg.data.runId);s.candidates=s.candidates.filter(x=>x!==c);return {ok:true,runId:c.runId,nextAt:c.nextAt,contactsDone:c.contactsDone,responsible:'system'}};
"""
async def main():
 out=[]
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width,height in [(1440,1000),(375,812)]:
   ctx=await browser.new_context(viewport={'width':width,'height':height});page=await ctx.new_page();errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   html="""<!DOCTYPE html><html lang='pt-BR'><head><title>Conferência sintética</title><meta name='viewport' content='width=device-width,initial-scale=1'></head><body><div id='fixture'></div><script>window.fixtureState=STATE;</script><script type='module'>import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type='module' src='/@vite/client'></script><script type='module' src='/src/__legacy-preview.tsx'></script></body></html>""".replace('STATE',json.dumps(state))
   await page.route('**/*',lambda r:r.fulfill(status=200,content_type='text/html',body=html) if r.request.resource_type=='document' and r.request.url.startswith('http://localhost:8080') else r.continue_())
   await page.route('**/src/lib/post-quote.functions.ts*',lambda r:r.fulfill(status=200,content_type='application/javascript',body=FN))
   async def overflow(): return await page.evaluate("document.documentElement.scrollWidth>window.innerWidth")
   await page.goto('http://localhost:8080/')
   await expect(page.get_by_role('heading',name='5 clientes ainda estão no agente antigo')).to_be_visible()
   assert not await overflow()
   await page.screenshot(path=str(P/f'{width}_notice.png'))
   await page.get_by_role('button',name='Conferir acompanhamentos antigos',exact=True).click()
   d=page.get_by_role('dialog');await expect(d).to_be_visible()
   await expect(d.get_by_text('Contato 1 de 8 · 08/12/2026',exact=False).first).to_be_visible()
   await expect(d.get_by_text('Contato 2 de 8',exact=False)).to_be_visible()
   await expect(d.get_by_text('mais pra frente quero colocar meus filhos',exact=False)).to_be_visible()
   await expect(d.get_by_text('sem confirmação',exact=False)).to_be_visible()
   # sem etapa escolhida, nada sem cotação pode ser trocado
   single=d.get_by_role('button',name='Trocar este cliente',exact=True)
   await expect(single).to_have_count(5)
   for i in range(5): await expect(single.nth(i)).to_be_disabled()
   bulk=d.get_by_role('button',name='Trocar o que está pronto',exact=True)
   await expect(bulk).to_be_disabled()
   await page.wait_for_function("document.getAnimations().every(a=>a.playState!=='running'||a.effect.getComputedTiming().iterations===Infinity)")
   await page.screenshot(path=str(P/f'{width}_review.png'))
   await d.get_by_label('Etapa das cotações que ainda não estão registradas').click()
   await page.get_by_role('option',name='Cotação enviada',exact=True).click()
   bulk3=d.get_by_role('button',name='Trocar os 3 prontos',exact=True)
   await expect(bulk3).to_be_enabled()
   # D exige escolha; E segue bloqueado
   await expect(single.nth(3)).to_be_disabled(); await expect(single.nth(4)).to_be_disabled()
   await bulk3.click()
   await expect(d.get_by_text('Cliente sintético A',exact=True)).to_have_count(0)
   await expect(d.get_by_text('Cliente sintético B',exact=True)).to_have_count(0)
   await expect(page.get_by_text('2 clientes passaram ao ritmo do pós-cotação. Nada foi enviado.',exact=True)).to_be_visible()
   await expect(d.get_by_role('alert')).to_contain_text('mudou enquanto você conferia')
   calls=await page.evaluate('window.fixtureState.calls')
   assert [c['runId'][-1] for c in calls]==['1','2','3'], calls
   assert all(c['stageId'].endswith('402') and c['opportunityId'] is None for c in calls), calls
   # escolhendo a cotação de D
   await d.get_by_label('Cotação a acompanhar').click()
   await page.get_by_role('option',name='Cotação família',exact=True).click()
   row=d.get_by_role('listitem').filter(has_text='Cliente sintético D')
   await row.get_by_role('button',name='Trocar este cliente',exact=True).click()
   await expect(d.get_by_text('Cliente sintético D',exact=True)).to_have_count(0)
   await expect(d.get_by_role('listitem')).to_have_count(2)
   calls=await page.evaluate('window.fixtureState.calls')
   assert calls[-1]['opportunityId'].endswith('301') and calls[-1]['stageId'] is None, calls[-1]
   assert not await overflow()
   await page.wait_for_function("document.getAnimations().every(a=>a.playState!=='running'||a.effect.getComputedTiming().iterations===Infinity)")
   await page.screenshot(path=str(P/f'{width}_done.png'))
   assert not errors, errors
   out.append(f'{width}px OK: aviso, conferência, etapa obrigatória, troca em lote (3 chamadas, 1 recusa visível), escolha de cotação, bloqueio preservado; sem overflow/erros')
   await ctx.close()
  await browser.close()
 (P/'results.txt').write_text('\n'.join(out)+'\n');print('\n'.join(out))
asyncio.run(main())

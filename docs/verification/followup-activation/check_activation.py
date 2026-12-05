import asyncio,json,re
from pathlib import Path
from playwright.async_api import async_playwright, expect
P=Path('/dev-server/docs/verification/followup-activation'); ROOT=Path('/dev-server')
ids=['00000000-0000-4000-8000-00000000000'+str(i) for i in range(1,6)]
conv='00000000-0000-4000-8000-000000000020'
now='2026-12-04T15:30:00Z'
contacts=[dict(id=i,name=n,phone=None,email=None,source=None,notes=None,is_archived=False,created_at=now,updated_at=now) for i,n in zip(ids,['Cliente sintético A','Cliente sintético B','Cliente sintético C','Cliente sintético D','Cliente sintético E'])]
def signal(i,status='active',responsible='ai',date='2026-12-07T13:00:00Z',action=None):
 return dict(contact_id=i,followup_status=status,blocked_actions=0,last_inbound_at=None,post_quote={'run':{'status':status,'next_contact_at':date,'next_contact_reason':'Acompanhamento da cotação','next_contact_responsible':responsible,'last_contact_accepted_at':None},'action':action,'reviews':0})
act={'status':'blocked','scheduled_for':'2026-12-04T13:00:00Z','decision_reason':'Conferir recebimento antes de nova tentativa','send_state':'uncertain','last_error':None}
signals=[signal(ids[0],responsible='human'),signal(ids[1],date='2026-12-04T13:00:00Z'),signal(ids[2]),signal(ids[3],status='paused'),signal(ids[4],action=act)]
conversation=dict(id=conv,contact_id=ids[0],contact_name=contacts[0]['name'],external_chat_id='fixture',phone_number=None,display_name=None,last_message_at=now,last_message_preview='Ainda estou avaliando as opções.',unread_count=0)
opp=dict(id=ids[1],contact_id=ids[0],pipeline_stage_id=ids[2],title='Cotação sintética',status='open',estimated_value=None,next_action_description='Responder dúvida',next_action_at=None,contact_name=contacts[0]['name'],stage_name='Cotação',notes=None,created_at=now,updated_at=now)
smart={'control':{'owner':'human','state':'waiting_human','next_responsible':'human','next_responsible_reason':'Responder dúvida sobre as opções.','pressure_score':0,'audio_context_unknown':False},'run':{'autonomy':'auto','smart_state':'needs_human','next_evaluation_at':'2026-12-07T13:00:00Z'},'commitments':[],'pending':[],'basis':{'messages_considered':2,'inbound_count':1,'outbound_count':1,'untranscribed_media':0,'last_inbound_preview':None,'memory_summary':None,'commercial':{'situation':'Analisando opções','summary':'Cliente sintético está avaliando a cotação.','objective':'Responder dúvida sobre as opções.','partial':True}}}
state={'contacts':contacts,'signals':signals,'opportunities':[opp],'conversations':[conversation],'detail':{'conversation':conversation,'messages':[],'hasMore':False},'smart':smart,'handoff':{'owner':'human','hasSmartRun':True,'canReturn':False,'customerWaiting':True,'handoff':{'reason':'Responder dúvida sobre as opções','at':None},'returnPlan':None,'analyzingAt':None,'instructions':[]},'post':{'run':{'id':ids[2],'opportunity_id':opp['id'],'status':'active','contacts_done':0,'next_contact_at':None,'next_contact_reason':'Aguardando resposta do consultor','next_contact_responsible':'human','last_contact_accepted_at':None},'action':None,'reviews':[]},'contactDetail':{'contact':contacts[0],'opportunities':[opp],'timeline':[]},'events':[]}
state['detail']['messages']=[dict(id='message-1',external_message_id=None,direction='outbound',message_type='text',text_content='Enviei as opções para você comparar com calma.',media_url=None,media_mime_type=None,media_filename=None,media_duration=None,status='read',sent_at='2026-12-04T12:30:00Z',delivered_at=None,read_at=None,metadata={}),dict(id='message-2',external_message_id=None,direction='inbound',message_type='text',text_content='Obrigado. Ainda estou avaliando as opções e depois te retorno.',media_url=None,media_mime_type=None,media_filename=None,media_duration=None,status='received',sent_at='2026-12-04T13:00:00Z',delivered_at=None,read_at=None,metadata={})]
values={'getAutomationPolicy' :{'automation_paused':False,'require_approval_all':False,'test_mode':False},'getWhatsAppOperationalStatus':'connected','getWhatsAppConnection':{'status':'connected'},'listContacts':'$contacts','getContactSignals':'$signals','listOpportunities':'$opportunities','listPipelineStages':[{'id':ids[2],'name':'Cotação','position':0,'is_active':True}],'getDashboardMetrics':{'activeContacts':5,'openOpportunities':1,'withoutNextAction':1,'dueToday':1,'attention':[opp]},'getOperationalDashboard':{'followingUp':4,'waitingOnYou':2,'scheduledAutomations':2,'overdue':1,'withoutNextAction':1,'recentReplies':1,'failures':0,'criticalItems':[]},'listAttentionItems':{'items':[],'counts':{'now':0,'today':0,'overdue':0,'automatic':0,'waiting':0,'snoozed':0,'critical':0},'syncedAt':now},'listConversations':'$conversations','getConversation':'$detail','getContactConversation':conversation,'getConversationSmart':'$smart','getAgentHandoffFn':'$handoff','postQuoteViewFn':'$post','getContactDetail':'$contactDetail','getFollowupSummary':{'run':None,'scheduled':[],'last_stopped_run':None},'findDuplicateContacts':[],'getIntelligence':{'memory':None,'insights':[]},'listSmartFlowsFn':[],'listFollowupFlows':[]}


state['post']={'run':None,'action':None,'reviews':[],'activationPlan':{'at':'2026-12-07T13:00:00Z','reason':'Ativo · aguardando intervalo da conversa recente'}}
state['signals'][0]['last_inbound_at']='2026-12-05T02:00:00Z'
def opt(i,name,route,detail,available=True,reason=None,needs=False,already=False,replaces=None):
 return dict(id=i,name=name,description=None,route=route,detail=detail,available=available,blockedReason=reason,alreadyActive=already,replacesClassic=replaces,needsOpportunity=needs,blockedByLive=False)
base_ctx=dict(live=None,canContact=True,hasConversation=True,contactBlockedReason=None,openOpportunities=[{'id':opp['id'],'title':'Cotação sintética'}],pendingHumanItem=None)
pq=opt('10000000-0000-4000-8000-0000000000a1','Pós-cotação · política v1','post_quote','Pós-cotação',needs=True)
sm=opt('10000000-0000-4000-8000-0000000000a2','Retomada inteligente','smart','Inteligente')
cl=opt('10000000-0000-4000-8000-0000000000a3','Cadência sintética','classic','Etapas fixas · 2 etapa(s)')
legacy={'id':'r1','flow_id':'old','flow_name':'Smart antigo','kind':'smart','policy_key':None,'status':'paused','opportunity_id':None}
conflict='Já existe “Smart antigo” (pausado) nesta conversa. É um acompanhamento inteligente antigo; ele não é convertido nem cancelado automaticamente. Para ativar outro, encerre o atual em Acompanhamento. Nada foi alterado.'
state['contexts']={
 'normal':dict(base_ctx,options=[pq,sm,cl]),
 'conflict':dict(base_ctx,live=legacy,options=[dict(o,available=False,blockedReason=conflict,blockedByLive=True) for o in (pq,sm,cl)]),
 'empty':dict(base_ctx,options=[]),
}
state['ctxMode']='normal'; state['activateMode']='ok'; state['calls']=[]
values['previewFollowupFlow']={'flow_name':'Cadência sintética','step_count':2,'first_action_type':'text_message','first_action_at':'2026-12-07T13:00:00Z','first_action_content':None}
SPECIAL={
 'getActivationContextFn':"async()=>{const s=window.fixtureState;if(s.ctxMode==='loading')await new Promise(r=>setTimeout(r,4000));if(s.ctxMode==='error')throw Error('Falha sintética ao carregar');return structuredClone(s.contexts[s.ctxMode])}",
 'activateFollowupFn':"async(arg)=>{const s=window.fixtureState;s.calls.push(arg.data);if(s.activateMode==='error')throw Error('Este fluxo está desativado. Ative-o em Follow-ups ou escolha outro.');const pqRoute=arg.data.flowId.endsWith('a1');return {route:pqRoute?'post_quote':'classic',runId:'run-new',existing:false,status:'active',nextAt:'2026-12-07T13:00:00Z',nextLabel:pqRoute?'Próximo contato':'Primeiro envio previsto',nextReason:pqRoute?'Ativo · aguardando intervalo da conversa recente':'Respostas anteriores à ativação não interrompem; uma resposta nova do cliente encerra este fluxo.',responsible:'system'}}",
}
async def main():
 out=[]
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width,height in [(1440,1000),(375,812)]:
   context=await browser.new_context(viewport={'width':width,'height':height});page=await context.new_page();errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   html="""<!DOCTYPE html><html lang='pt-BR'><head><title>Ativação sintética</title><meta name='viewport' content='width=device-width,initial-scale=1'></head><body><div id='fixture'></div><script>window.fixtureState=STATE;</script><script type='module'>import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type='module' src='/@vite/client'></script><script type='module' src='/src/__activation-preview.tsx'></script></body></html>""".replace('STATE',json.dumps(state))
   await page.route('**/*',lambda r:r.fulfill(status=200,content_type='text/html',body=html) if r.request.resource_type=='document' and r.request.url.startswith('http://localhost:8080') else r.continue_())
   async def functions(r):
    name=r.request.url.split('/src/lib/')[1].split('?')[0]
    names=re.findall(r'export (?:const|async function|function) (\w+)',(ROOT/'src/lib'/name).read_text());body=''
    for n in names:
     if n in SPECIAL: body+='export const '+n+'='+SPECIAL[n]+';\n';continue
     v=values.get(n,[]);expr='structuredClone(window.fixtureState.'+v[1:]+')' if isinstance(v,str) and v.startswith('$') else json.dumps(v)
     if n.startswith(('send','control','resolve','return','save','approve','start','activate')):expr="(()=>{throw Error('Mutação não permitida nesta fixture')})()"
     body+='export const '+n+'=async(...args)=>('+expr+');\n'
    await r.fulfill(status=200,content_type='application/javascript',body=body)
   await page.route('**/src/lib/*.functions.ts*',functions)
   await page.route('**/src/integrations/supabase/client.ts*',lambda r:r.fulfill(status=200,content_type='application/javascript',body="export const supabase={auth:{getUser:async()=>({data:{user:{id:'synthetic'}}}),getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}};"))
   async def open_dialog(mode):
    await page.evaluate("m=>{window.fixtureState.ctxMode=m;window.fixtureClient.removeQueries({queryKey:['followup','activation']})}",mode)
    btn=page.get_by_role('button',name='Ativar acompanhamento',exact=True).filter(visible=True).first
    await btn.click()
    d=page.get_by_role('dialog');await expect(d).to_be_visible();await settle();return d
   async def settle():
    await page.wait_for_function("document.getAnimations().every(a=>a.playState!=='running'||a.effect.getComputedTiming().iterations===Infinity)")
   async def close(d):
    await d.get_by_role('button',name='Cancelar',exact=True).click();await expect(d).to_be_hidden()
   async def overflow():
    return await page.evaluate("document.documentElement.scrollWidth>window.innerWidth")
   await page.goto('http://localhost:8080/clientes/'+ids[0]+'?aba=acompanhamento')
   tools=page.get_by_text('Ferramentas de acompanhamento',exact=True)
   await expect(tools).to_be_visible()
   await tools.click()
   # 1. três tipos listados, nenhum pré-selecionado; recência não bloqueia
   d=await open_dialog('normal')
   for n in ['Pós-cotação · política v1','Retomada inteligente','Cadência sintética']:
    await expect(d.get_by_text(n,exact=True)).to_be_visible()
   await expect(d.get_by_text('Escolha um fluxo para continuar.',exact=True)).to_be_visible()
   submit=d.get_by_role('button',name='Ativar acompanhamento',exact=True)
   await expect(submit).to_be_disabled()
   await expect(d.get_by_text(re.compile('respondeu'))).to_have_count(0)
   await settle();await page.screenshot(path=str(P/f'{width}_choose.png'))
   # 2. clássico → API → resultado com agenda
   await d.get_by_role('radio',name=re.compile('Cadência sintética')).click()
   await expect(d.get_by_text(re.compile('Primeira ação: Mensagem de texto'))).to_be_visible()
   await expect(submit).to_be_enabled()
   await submit.click()
   await expect(d.get_by_text('Acompanhamento ativo',exact=True)).to_be_visible()
   await expect(d.get_by_text(re.compile('Primeiro envio previsto'))).to_be_visible()
   await settle();await page.screenshot(path=str(P/f'{width}_classic_done.png'))
   call=(await page.evaluate("window.fixtureState.calls"))[-1]
   assert call['flowId'].endswith('a3') and call['replaceClassic'] is False and call['contextNote'] is None, call
   await d.get_by_role('button',name='Fechar',exact=True).click();await expect(d).to_be_hidden()
   # 3. pós-cotação: oportunidade única pré-selecionada, nota opcional
   d=await open_dialog('normal')
   await d.get_by_role('radio',name=re.compile('Pós-cotação · política v1')).click()
   await expect(d.get_by_label('Oportunidade (cotação)')).to_contain_text('Cotação sintética')
   await expect(d.get_by_label('O que ficou combinado? (opcional)')).to_be_visible()
   await settle();await page.screenshot(path=str(P/f'{width}_post_quote.png'))
   await d.get_by_role('button',name='Ativar acompanhamento',exact=True).click()
   await expect(d.get_by_text(re.compile('Próximo contato'))).to_be_visible()
   call=(await page.evaluate("window.fixtureState.calls"))[-1]
   assert call['flowId'].endswith('a1') and call['opportunityId']==opp['id'], call
   await d.get_by_role('button',name='Fechar',exact=True).click();await expect(d).to_be_hidden()
   # 4. inteligente sem oportunidade; erro do servidor explica a condição
   await page.evaluate("window.fixtureState.activateMode='error'")
   d=await open_dialog('normal')
   await d.get_by_role('radio',name=re.compile('Retomada inteligente')).click()
   await d.get_by_role('button',name='Ativar acompanhamento',exact=True).click()
   await expect(d.get_by_role('alert')).to_contain_text('Não foi ativado: Este fluxo está desativado. Ative-o em Follow-ups ou escolha outro.')
   call=(await page.evaluate("window.fixtureState.calls"))[-1]
   assert call['flowId'].endswith('a2') and call['opportunityId']==opp['id'] or call['opportunityId'] is None, call
   await settle();await page.screenshot(path=str(P/f'{width}_server_error.png'))
   await close(d); await page.evaluate("window.fixtureState.activateMode='ok'")
   # 5. conflito antigo nomeado, nada selecionável
   n=len(await page.evaluate("window.fixtureState.calls"))
   d=await open_dialog('conflict')
   await expect(d.get_by_role('status').filter(has_text='Já existe “Smart antigo” (pausado)')).to_be_visible()
   await expect(d.get_by_role('radio')).to_have_count(3)
   for i in range(3): await expect(d.get_by_role('radio').nth(i)).to_be_disabled()
   await expect(d.get_by_role('button',name='Ativar acompanhamento',exact=True)).to_be_disabled()
   await settle();await page.screenshot(path=str(P/f'{width}_conflict.png'))
   await close(d)
   assert len(await page.evaluate("window.fixtureState.calls"))==n
   # 6. vazio / erro / carregando distinguíveis
   d=await open_dialog('empty'); await expect(d.get_by_text('Nenhum fluxo ativo',exact=True)).to_be_visible(); await settle();await page.screenshot(path=str(P/f'{width}_empty.png')); await close(d)
   d=await open_dialog('error'); await expect(d.get_by_text('Não foi possível carregar os fluxos',exact=True)).to_be_visible(); await expect(d.get_by_role('button',name='Tentar novamente')).to_be_visible(); await settle();await page.screenshot(path=str(P/f'{width}_error.png')); await close(d)
   d=await open_dialog('loading'); await expect(d.get_by_role('status',name='Carregando fluxos')).to_be_visible(); await settle();await page.screenshot(path=str(P/f'{width}_loading.png')); await close(d)
   ov=await overflow()
   out.append(f'{width}px: jornada OK; chamadas={len(await page.evaluate("window.fixtureState.calls"))}; overflow_horizontal={ov}; erros_pagina={errors}')
   await context.close()
  await browser.close()
 (P/'results.txt').write_text('\n'.join(out)+'\n'); print('\n'.join(out))
asyncio.run(main())

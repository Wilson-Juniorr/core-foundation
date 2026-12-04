import asyncio,json,re
from pathlib import Path
from playwright.async_api import async_playwright
P=Path('/dev-server/docs/verification/visual-redesign/after'); ROOT=Path('/dev-server')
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
values={'getAutomationPolicy':{'automation_paused':False,'require_approval_all':False,'test_mode':False},'getWhatsAppOperationalStatus':'connected','getWhatsAppConnection':{'status':'connected'},'listContacts':'$contacts','getContactSignals':'$signals','listOpportunities':'$opportunities','listPipelineStages':[{'id':ids[2],'name':'Cotação','position':0,'is_active':True}],'getDashboardMetrics':{'activeContacts':5,'openOpportunities':1,'withoutNextAction':1,'dueToday':1,'attention':[opp]},'getOperationalDashboard':{'followingUp':4,'waitingOnYou':2,'scheduledAutomations':2,'overdue':1,'withoutNextAction':1,'recentReplies':1,'failures':0,'criticalItems':[]},'listAttentionItems':{'items':[],'counts':{'now':0,'today':0,'overdue':0,'automatic':0,'waiting':0,'snoozed':0,'critical':0},'syncedAt':now},'listConversations':'$conversations','getConversation':'$detail','getContactConversation':conversation,'getConversationSmart':'$smart','getAgentHandoffFn':'$handoff','postQuoteViewFn':'$post','getContactDetail':'$contactDetail','getFollowupSummary':{'run':None,'scheduled':[],'last_stopped_run':None},'findDuplicateContacts':[],'getIntelligence':{'memory':None,'insights':[]},'listSmartFlowsFn':[],'listFollowupFlows':[]}
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width,height in [(1440,1000),(375,812)]:
   context=await browser.new_context(viewport={'width':width,'height':height});page=await context.new_page();errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('console',lambda m: print('console',m.type,m.text) if m.type=='error' and 'WebSocket' not in m.text else None)
   html='''<!DOCTYPE html><html lang='pt-BR'><head><title>Fixture visual — Próximo Passo</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&family=Open+Sans:wght@400;500;600;700&display=swap"></head><body><div id="fixture"></div><script>window.fixtureState=STATE;</script><script type="module">import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/@vite/client"></script><script type="module" src="/src/__visual-redesign-preview.tsx"></script></body></html>'''.replace('STATE',json.dumps(state))
   await page.route('**/*',lambda r: r.fulfill(status=200,content_type='text/html',body=html) if r.request.resource_type=='document' and r.request.url.startswith('http://localhost:8080') else r.continue_())
   async def functions(r):
    name=r.request.url.split('/src/lib/')[1].split('?')[0]
    source=(ROOT/'src/lib'/name).read_text()
    names=re.findall(r'export (?:const|async function|function) (\w+)',source)
    body=''
    for n in names:
     v=values.get(n,[])
     expr='structuredClone(window.fixtureState.'+v[1:]+')' if isinstance(v,str) and v.startswith('$') else json.dumps(v)
     if n.startswith(('send','activate','control','resolve','return','save','interpret','approve')):
      expr="(()=>{window.fixtureState.events.push('"+n+"');throw Error('Adoção do acompanhamento anterior indisponível. Nenhuma alteração realizada.')})()"
     body+='export const '+n+'=async()=>('+expr+');\n'
    await r.fulfill(status=200,content_type='application/javascript',body=body)
   await page.route('**/src/lib/*.functions.ts*',functions)
   await page.route('**/src/integrations/supabase/client.ts*',lambda r:r.fulfill(status=200,content_type='application/javascript',body="export const supabase={auth:{getUser:async()=>({data:{user:{id:'synthetic'}}}),getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}};"))
   for slug,path in [('today','/dashboard'),('conversation','/conversas?conversa='+conv),('contact','/clientes/'+ids[0]+'?aba=acompanhamento')]:
    await page.goto('http://localhost:8080'+path,wait_until='networkidle')
    await page.wait_for_timeout(1500)
    assert await page.get_by_role('heading', name='Hoje' if slug=='today' else 'Conversas' if slug=='conversation' else 'Cliente sintético A', exact=True).count()>0
    print('body', (await page.locator('body').inner_text())[:250])
    await page.screenshot(path=str(P/f'{width}_journey_{slug}.png'))
    print(width,slug,'overflow',await page.evaluate('document.documentElement.scrollWidth>innerWidth'),'errors',errors)
   # Real links with synthetic query responses; mutations remain intercepted.
   await page.goto('http://localhost:8080/dashboard',wait_until='networkidle')
   await page.get_by_role('link',name='Responder cliente',exact=True).click()
   await page.get_by_role('heading',name='Conversas',exact=True).wait_for()
   await page.get_by_role('textbox',name='Mensagem',exact=True).fill('Rascunho sintético preservado')
   if width==375:
    await page.get_by_role('button',name='Acompanhamento',exact=True).click()
    scope=page.get_by_role('dialog')
   else: scope=page.get_by_role('complementary',name='Acompanhamento da conversa')
   await scope.get_by_text('Contexto parcial · somente fatos disponíveis',exact=True).wait_for()
   assert await scope.get_by_role('button',name='Terminei, continuar acompanhamento',exact=True).count()==0
   await page.wait_for_timeout(650)
   await page.screenshot(path=str(P/f'{width}_journey_context.png'))
   await scope.get_by_role('button',name='Responder cliente',exact=True).click()
   await page.wait_for_timeout(700)
   assert await page.get_by_role('textbox',name='Mensagem',exact=True).input_value()=='Rascunho sintético preservado'
   assert await page.get_by_role('textbox',name='Mensagem',exact=True).evaluate('(el)=>document.activeElement===el')
   if width==375:
    await page.get_by_role('button',name='Acompanhamento',exact=True).click()
    await page.keyboard.press('Escape');await page.wait_for_timeout(500)
    assert await page.get_by_role('button',name='Acompanhamento',exact=True).evaluate('(el)=>document.activeElement===el')
   # Change conversation and return without losing the original draft.
   if width==375: await page.get_by_role('button',name='Voltar para a lista de conversas',exact=True).click()
   if width==375:
    await page.get_by_text('Cliente sintético A',exact=True).click()
    assert await page.get_by_role('textbox',name='Mensagem',exact=True).input_value()=='Rascunho sintético preservado'
   # Zero, one and multiple quotes; the existing activation command is intercepted.
   await page.goto('http://localhost:8080/clientes/'+ids[0]+'?aba=acompanhamento',wait_until='networkidle')
   await page.evaluate('window.fixtureState.post={run:null,action:null,reviews:[]};window.fixtureState.contactDetail.opportunities=[]')
   await page.reload(wait_until='networkidle')
   # reload resets fixture state, so use source-state mutations on the next navigation within the router instead
   for count in [0,1,2]:
    fixture=dict(state);fixture['post']={'run':None,'action':None,'reviews':[]};fixture['contactDetail']={'contact':contacts[0],'opportunities':[dict(opp,id=ids[i+1],title='Cotação sintética '+str(i+1)) for i in range(count)],'timeline':[]}
    localhtml=html.replace(json.dumps(state),json.dumps(fixture))
    async def document_route(r, request, h=localhtml):
     if r.request.resource_type=='document' and r.request.url.startswith('http://localhost:8080'): await r.fulfill(status=200,content_type='text/html',body=h)
     else: await r.fallback()
    await page.route('**/*',document_route)
    await page.goto('http://localhost:8080/clientes/'+ids[0]+'?aba=acompanhamento',wait_until='networkidle')
    activate=page.get_by_role('button',name='Ativar pós-cotação',exact=True)
    if count==0:
     assert await activate.count()==0
     await page.get_by_role('button',name='Nova oportunidade',exact=True).wait_for()
    elif count==1:
     assert await activate.is_enabled()
     await activate.click()
     await page.get_by_role('alert').filter(has_text='Adoção do acompanhamento anterior indisponível').wait_for()
     assert await page.get_by_text('Não ativado',exact=True).count()==1
    else:
     assert await activate.is_disabled()
     await page.get_by_role('combobox',name='Oportunidade da cotação').click()
     await page.get_by_role('option',name='Cotação sintética 2',exact=True).click()
     assert await activate.is_enabled()
    await page.screenshot(path=str(P/f'{width}_journey_activation_{count}.png'))
    assert not await page.evaluate('document.documentElement.scrollWidth>innerWidth')
    await page.unroute('**/*',document_route)
   print(json.dumps({'viewport':width,'journeys':'today link → reply focus; drawer/context; draft kept; activation zero/one/multiple; legacy error visible','page_errors':errors}))
   assert not errors
   await context.close()
  await browser.close()
asyncio.run(main())

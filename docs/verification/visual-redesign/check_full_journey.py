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
state['detail']['messages']=[dict(id='message-1',external_message_id=None,direction='outbound',message_type='text',text_content='Enviei as opções para você comparar com calma.',media_url=None,media_mime_type=None,media_filename=None,media_duration=None,status='read',sent_at='2026-12-04T12:30:00Z',delivered_at=None,read_at=None,metadata={}),dict(id='message-2',external_message_id=None,direction='inbound',message_type='text',text_content='Obrigado. Ainda estou avaliando as opções e depois te retorno.',media_url=None,media_mime_type=None,media_filename=None,media_duration=None,status='received',sent_at='2026-12-04T13:00:00Z',delivered_at=None,read_at=None,metadata={})]
values={'getAutomationPolicy' :{'automation_paused':False,'require_approval_all':False,'test_mode':False},'getWhatsAppOperationalStatus':'connected','getWhatsAppConnection':{'status':'connected'},'listContacts':'$contacts','getContactSignals':'$signals','listOpportunities':'$opportunities','listPipelineStages':[{'id':ids[2],'name':'Cotação','position':0,'is_active':True}],'getDashboardMetrics':{'activeContacts':5,'openOpportunities':1,'withoutNextAction':1,'dueToday':1,'attention':[opp]},'getOperationalDashboard':{'followingUp':4,'waitingOnYou':2,'scheduledAutomations':2,'overdue':1,'withoutNextAction':1,'recentReplies':1,'failures':0,'criticalItems':[]},'listAttentionItems':{'items':[],'counts':{'now':0,'today':0,'overdue':0,'automatic':0,'waiting':0,'snoozed':0,'critical':0},'syncedAt':now},'listConversations':'$conversations','getConversation':'$detail','getContactConversation':conversation,'getConversationSmart':'$smart','getAgentHandoffFn':'$handoff','postQuoteViewFn':'$post','getContactDetail':'$contactDetail','getFollowupSummary':{'run':None,'scheduled':[],'last_stopped_run':None},'findDuplicateContacts':[],'getIntelligence':{'memory':None,'insights':[]},'listSmartFlowsFn':[],'listFollowupFlows':[]}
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
     if n=='listContacts':
      body+="""export const listContacts=async(...args)=>{const mode=window.fixtureState.mode;if(mode==='loading')await new Promise(r=>setTimeout(r,1500));if(mode==='error')throw Error('Falha sintética de consulta');const term=(args[0]?.data?.search||'').toLowerCase();return structuredClone(window.fixtureState.contacts.filter(c=>c.name.toLowerCase().includes(term)))};
"""
      continue
     if n=='activatePostQuoteFn':
      expr="((args)=>{window.fixtureState.events.push('activate');window.fixtureState.activationInput=args;window.fixtureState.post={run:{id:'activated-run',opportunity_id:window.fixtureState.contactDetail.opportunities[0].id,status:'active',contacts_done:0,next_contact_at:'2026-12-07T13:00:00Z',next_contact_reason:'Ativo · aguardando intervalo da conversa recente',next_contact_responsible:'system',last_contact_accepted_at:null},action:null,reviews:[],activationPlan:null,activationPlanError:null};return {status:'activated'}})(...args)"
     elif n=='returnAgentNowFn':
      expr="(()=>{window.fixtureState.events.push('return');window.fixtureState.handoff.owner='ai';window.fixtureState.handoff.canReturn=false;return {status:'ok'}})()"
     elif n=='resolvePostQuoteFn':
      expr="(()=>{window.fixtureState.events.push('resolve');window.fixtureState.post.action=null;return {status:'ok'}})()"
     elif n.startswith(('send','control','save','interpret','approve')):
      expr="(()=>{window.fixtureState.events.push('"+n+"');throw Error('Comando sintético recusado sem alteração.')})()"
     body+='export const '+n+'=async(...args)=>('+expr+');\n'
    await r.fulfill(status=200,content_type='application/javascript',body=body)
   await page.route('**/src/lib/*.functions.ts*',functions)
   await page.route('**/src/integrations/supabase/client.ts*',lambda r:r.fulfill(status=200,content_type='application/javascript',body="export const supabase={auth:{getUser:async()=>({data:{user:{id:'synthetic'}}}),getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}};"))
   await page.goto('http://localhost:8080/conversas?conversa='+conv,wait_until='networkidle')
   await page.get_by_text('Obrigado. Ainda estou avaliando as opções e depois te retorno.',exact=True).wait_for()
   await page.screenshot(path=str(P/f'{width}_journey_messages.png'))
   if width==375:
    trigger=page.get_by_role('button',name='Abrir navegação',exact=True)
    await trigger.click()
    await page.get_by_role('dialog').wait_for()
    await page.keyboard.press('Escape')
    await page.wait_for_timeout(400)
    assert await trigger.evaluate('(el)=>document.activeElement===el')
   assert not await page.evaluate('document.documentElement.scrollWidth>innerWidth')

   await page.goto('http://localhost:8080/dashboard',wait_until='networkidle')
   selected=page.get_by_role('tab',name=re.compile('Pendências'))
   await selected.focus();await page.keyboard.press('ArrowRight')
   assert await page.get_by_role('tab',name=re.compile('Retornos')).get_attribute('aria-selected')=='true'
   await page.get_by_role('tab',name=re.compile('Automático')).click()
   await page.get_by_text('Cliente sintético C',exact=True).wait_for()

   await page.goto('http://localhost:8080/clientes',wait_until='networkidle')
   await page.get_by_role('combobox',name='Filtrar acompanhamento').click()
   await page.get_by_role('option',name='Automático',exact=True).click()
   assert await page.get_by_text('Cliente sintético A',exact=True).count()==0
   await page.get_by_role('textbox',name='Buscar clientes').fill('Cliente sintético C')
   await page.wait_for_timeout(500)
   assert await page.get_by_text('Cliente sintético C',exact=True).count()==1
   assert await page.get_by_text('Cliente sintético B',exact=True).count()==0

   await page.get_by_role('textbox',name='Buscar clientes').fill('')
   await page.get_by_role('combobox',name='Filtrar acompanhamento').click()
   await page.get_by_role('option',name='Todos os acompanhamentos',exact=True).click()
   await page.evaluate("window.fixtureState.post={run:null,action:null,reviews:[],activationPlan:{at:'2026-12-07T13:00:00Z',reason:'Ativo · aguardando intervalo da conversa recente',responsible:'system',status:'active',smartState:'human_active',returnMode:'auto',returnReason:'Cliente em silêncio depois da conversa',activationFloorAt:'2026-12-05T15:30:00Z',humanCooldownAt:'2026-12-05T13:00:00Z',customerCommitmentAt:null},activationPlanError:null};window.fixtureState.contactDetail.opportunities=[window.fixtureState.opportunities[0]]")
   await page.get_by_role('link',name=re.compile('Cliente sintético A')).click()
   await page.get_by_role('tab',name='Acompanhamento',exact=True).click()
   await page.get_by_text('Ativo · aguardando intervalo da conversa recente',exact=True).wait_for()
   await page.get_by_text('07/12/2026 às 10:00 · São Paulo',exact=True).wait_for()
   await page.get_by_text('O que ficou combinado? · opcional',exact=True).click()
   await page.get_by_placeholder('Ex.: opções enviadas e última resposta').fill('Enviei a proposta e ficou combinado avaliar com calma.')
   await page.screenshot(path=str(P/f'{width}_journey_activation_arm_preview.png'))
   await page.get_by_role('button',name='Ativar pós-cotação',exact=True).click()
   await page.get_by_text('Ativo',exact=True).wait_for()
   assert await page.evaluate("window.fixtureState.events.includes('activate')")
   assert await page.evaluate("window.fixtureState.activationInput.data.contextNote==='Enviei a proposta e ficou combinado avaliar com calma.'")
   assert not await page.evaluate("window.fixtureState.events.some(e=>e.startsWith('send'))")
   await page.get_by_text('0 de 8',exact=True).wait_for()
   await page.screenshot(path=str(P/f'{width}_journey_activation_success.png'))
   await page.get_by_role('tab',name='Resumo',exact=True).click()
   await page.evaluate("window.fixtureState.post={run:{id:'human-wait',opportunity_id:window.fixtureState.opportunities[0].id,status:'paused',smart_state:'needs_human',stop_reason:null,contacts_done:0,next_contact_at:'2026-12-07T13:00:00Z',next_contact_reason:'Aguardando você · Você tem um retorno prometido: Enviar opção por valor',next_contact_responsible:'human',last_contact_accepted_at:null},action:null,reviews:[]}")
   await page.get_by_role('tab',name='Acompanhamento',exact=True).click()
   await page.get_by_text('Resolver pendência com você',exact=True).wait_for()
   await page.get_by_role('button',name='Opções do acompanhamento',exact=True).click()
   assert await page.get_by_role('menuitem',name='Resolva a pendência para retomar',exact=True).is_disabled()
   await page.keyboard.press('Escape')

   await page.evaluate("window.fixtureState.handoff.owner='human';window.fixtureState.handoff.canReturn=true;window.fixtureState.handoff.customerWaiting=false")
   await page.get_by_role('link',name='Conversa',exact=True).click()
   if width==375:
    await page.get_by_role('button',name='Acompanhamento',exact=True).click();scope=page.get_by_role('dialog')
   else: scope=page.get_by_role('complementary',name='Acompanhamento da conversa')
   await scope.get_by_role('button',name='Terminei, continuar acompanhamento',exact=True).click()
   await scope.get_by_text('O agente está acompanhando. Se você mandar mensagem, ele sai na hora.',exact=True).wait_for()
   assert await page.evaluate("window.fixtureState.events.includes('return')")
   if width==375: await page.keyboard.press('Escape')

   await page.evaluate("window.fixtureState.post={run:{id:'blocked-run',opportunity_id:window.fixtureState.opportunities[0].id,status:'active',contacts_done:0,next_contact_at:'2026-12-04T13:00:00Z',next_contact_reason:'Aguardando confirmação',next_contact_responsible:'ai',last_contact_accepted_at:null},action:{id:'blocked-action',status:'blocked',scheduled_for:'2026-12-04T13:00:00Z',decision_reason:'Confirme antes de qualquer nova tentativa',send_state:'uncertain',send_started_at:'2026-12-04T13:00:00Z',last_error:null,content:'Rascunho sintético'},reviews:[]}")
   await page.get_by_role('button',name='Opções da conversa').click()
   await page.get_by_role('menuitem',name='Ver cliente',exact=True).click()
   await page.get_by_role('tab',name='Acompanhamento',exact=True).click()
   await page.get_by_text('Envio sem confirmação · reenvio suspenso',exact=True).wait_for()
   await page.get_by_role('textbox',name='O que você verificou').fill('Mensagem não aparece na conversa sintética')
   await page.get_by_role('button',name='Não chegou',exact=True).click()
   await page.wait_for_timeout(400)
   assert await page.get_by_text('Envio sem confirmação · reenvio suspenso',exact=True).count()==0
   assert await page.evaluate("window.fixtureState.events.includes('resolve')")
   await page.screenshot(path=str(P/f'{width}_journey_block_resolved.png'))

   for mode in ['loading','error','empty']:
    fixture=dict(state);fixture['mode']=None if mode=='empty' else mode
    if mode=='empty': fixture.update(contacts=[],signals=[],opportunities=[])
    localhtml=html.replace(json.dumps(state),json.dumps(fixture))
    async def state_route(r, request, h=localhtml):
     if r.request.resource_type=='document' and r.request.url.startswith('http://localhost:8080'): await r.fulfill(status=200,content_type='text/html',body=h)
     else: await r.fallback()
    await page.route('**/*',state_route)
    await page.goto('http://localhost:8080/clientes',wait_until='domcontentloaded' if mode=='loading' else 'networkidle')
    if mode=='loading': await page.locator('[aria-busy=true]').first.wait_for()
    elif mode=='error': await page.get_by_role('button',name='Tentar novamente',exact=True).wait_for()
    else: await page.get_by_text('Nenhum cliente cadastrado',exact=True).wait_for()
    await page.screenshot(path=str(P/f'{width}_state_{mode}.png'))
    assert not await page.evaluate('document.documentElement.scrollWidth>innerWidth')
    await page.unroute('**/*',state_route)
   assert not await page.evaluate('document.documentElement.scrollWidth>innerWidth')
   print(json.dumps({'viewport':width,'journeys':'messages; keyboard filters; search; activation; return; blocked resolution; loading/error/empty','page_errors':errors}))
   assert not errors
   await context.close()
  await browser.close()
asyncio.run(main())

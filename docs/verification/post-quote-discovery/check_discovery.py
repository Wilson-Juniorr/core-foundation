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

P=Path('/tmp/browser/post-quote-discovery');P.mkdir(exist_ok=True)
state['post']={'run':None,'action':None,'reviews':[],'activationPlan':{'at':'2026-12-07T13:00:00Z','reason':'Ativo · aguardando intervalo da conversa recente'}}
state['signals'][0]['last_inbound_at']='2026-12-05T02:00:00Z'
state['classicFlows']=[{'id':'classic-fixture','name':'Fluxo sintético de etapas','is_active':True,'step_count':2}]
state['flowMode']='normal'
values['getContactSignals']='$signals'
values['listFollowupFlows']='$classicFlows'
values['previewFollowupFlow']={'flow_name':'Fluxo sintético de etapas','step_count':2,'first_action_type':'text_message','first_action_at':'2026-12-07T13:00:00Z','first_action_content':None}
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width,height in [(1440,1000),(375,812)]:
   context=await browser.new_context(viewport={'width':width,'height':height});page=await context.new_page();errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   html="""<!DOCTYPE html><html lang='pt-BR'><head><title>Jornada sintética — Próximo Passo</title><meta name='viewport' content='width=device-width,initial-scale=1'></head><body><div id='fixture'></div><script>window.fixtureState=STATE;</script><script type='module'>import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type='module' src='/@vite/client'></script><script type='module' src='/src/__visual-redesign-preview.tsx'></script></body></html>""".replace('STATE',json.dumps(state))
   await page.route('**/*',lambda r:r.fulfill(status=200,content_type='text/html',body=html) if r.request.resource_type=='document' and r.request.url.startswith('http://localhost:8080') else r.continue_())
   async def functions(r):
    name=r.request.url.split('/src/lib/')[1].split('?')[0]
    names=re.findall(r'export (?:const|async function|function) (\w+)',(ROOT/'src/lib'/name).read_text());body=''
    for n in names:
     v=values.get(n,[]);expr='structuredClone(window.fixtureState.'+v[1:]+')' if isinstance(v,str) and v.startswith('$') else json.dumps(v)
     if n=='listFollowupFlows':
      body+="export const listFollowupFlows=async()=>{const s=window.fixtureState;if(s.flowMode==='loading')await new Promise(r=>setTimeout(r,2000));if(s.flowMode==='error')throw Error('Falha sintética');return structuredClone(s.classicFlows)};\n";continue
     if n=='activatePostQuoteFn':
      expr="(()=>{window.fixtureState.events.push('activate');window.fixtureState.post={run:{id:'armed',opportunity_id:window.fixtureState.contactDetail.opportunities[0].id,status:'active',contacts_done:0,next_contact_at:'2026-12-07T13:00:00Z',next_contact_reason:'Ativo · aguardando intervalo da conversa recente',next_contact_responsible:'system',last_contact_accepted_at:null},action:null,reviews:[]};return {status:'activated'}})()"
     elif n=='startFollowupFlow':expr="(()=>{window.fixtureState.events.push('classicStart');return {runId:'synthetic-classic'}})()"
     elif n.startswith(('send','control','resolve','return','save','approve')):expr="(()=>{throw Error('Mutação não permitida nesta fixture')})()"
     body+='export const '+n+'=async(...args)=>('+expr+');\n'
    await r.fulfill(status=200,content_type='application/javascript',body=body)
   await page.route('**/src/lib/*.functions.ts*',functions)
   await page.route('**/src/integrations/supabase/client.ts*',lambda r:r.fulfill(status=200,content_type='application/javascript',body="export const supabase={auth:{getUser:async()=>({data:{user:{id:'synthetic'}}}),getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}};"))
   await page.goto('http://localhost:8080/clientes/'+ids[0]+'?aba=acompanhamento',wait_until='networkidle')
   await page.get_by_text('Primeiro retorno previsto',exact=True).wait_for()
   await page.screenshot(path=str(P/f'{width}_dedicated.png'))
   await page.get_by_text('Ferramentas de acompanhamento',exact=True).click()
   await page.get_by_role('button',name='Outros fluxos',exact=True).click()
   await page.get_by_role('menuitem',name='Fluxo clássico · etapas fixas',exact=True).click()
   modal=page.get_by_role('dialog');await modal.wait_for()
   await modal.get_by_text('Selecione um fluxo para continuar.',exact=True).wait_for()
   assert await modal.get_by_role('button',name='Iniciar fluxo clássico',exact=True).is_disabled()
   await modal.get_by_text(re.compile('Última resposta')).wait_for()
   await page.screenshot(path=str(P/f'{width}_classic_no_selection.png'))
   await modal.get_by_role('combobox',name='Fluxo clássico').click()
   await page.get_by_role('option',name='Fluxo sintético de etapas · 2 etapa(s)',exact=True).click()
   assert await modal.get_by_role('button',name='Iniciar fluxo clássico',exact=True).is_enabled()
   await page.screenshot(path=str(P/f'{width}_classic_recent_selected.png'))
   await modal.get_by_role('button',name='Ir para ativação de pós-cotação',exact=True).click()
   await modal.wait_for(state='hidden')
   await page.wait_for_timeout(400)
   assert await page.evaluate("document.activeElement.id==='pos-cotacao'")
   assert await page.evaluate('window.fixtureState.events.length===0')
   # Multiple eligible opportunities require deliberate choice.
   await page.evaluate("window.fixtureState.contactDetail.opportunities.push({...window.fixtureState.contactDetail.opportunities[0],id:'00000000-0000-4000-8000-000000000009',title:'Outra cotação sintética'});window.fixtureClient.invalidateQueries()")
   await page.get_by_role('combobox',name='Oportunidade da cotação').wait_for()
   assert await page.locator('#pos-cotacao').get_by_role('button',name='Ativar pós-cotação',exact=True).is_disabled()
   await page.get_by_role('combobox',name='Oportunidade da cotação').click()
   await page.get_by_role('option',name='Cotação sintética',exact=True).click()
   await page.locator('#pos-cotacao').get_by_role('button',name='Ativar pós-cotação',exact=True).click()
   await page.get_by_text('0 de 8',exact=True).wait_for()
   assert await page.evaluate("JSON.stringify(window.fixtureState.events)==='[\"activate\"]'")
   # Existing run: navigating exposes existing appointment, never calls activation again.
   await page.get_by_role('button',name='Ativar pós-cotação',exact=True).click()
   assert await page.evaluate("window.fixtureState.events.length===1")
   await page.get_by_text('07/12/2026 às 10:00',exact=True).wait_for()
   await page.screenshot(path=str(P/f'{width}_existing.png'))
   # Distinct list loading/error/empty; no selection or mutation during a failure.
   for mode in ['loading','error','empty']:
    await page.evaluate("([mode])=>{window.fixtureState.flowMode=mode;window.fixtureState.classicFlows=mode==='empty'?[]:window.fixtureState.classicFlows;window.fixtureClient.removeQueries({queryKey:['followup','flows']})}",[mode])
    await page.get_by_role('button',name='Outros fluxos',exact=True).click()
    await page.get_by_role('menuitem',name='Fluxo clássico · etapas fixas',exact=True).click()
    text={'loading':'Carregando fluxos…','error':'Não foi possível carregar os fluxos.','empty':'Nenhum fluxo clássico ativo. Gerencie os fluxos em Follow-ups.'}[mode]
    await modal.get_by_text(text,exact=True).wait_for(timeout=20000)
    assert await modal.get_by_role('button',name='Iniciar fluxo clássico',exact=True).is_disabled()
    await page.screenshot(path=str(P/f'{width}_classic_{mode}.png'))
    if mode=='error':
     await page.evaluate("window.fixtureState.flowMode='normal'")
     await modal.get_by_role('button',name='Tentar novamente').click()
     await modal.get_by_text('Selecione um fluxo para continuar.',exact=True).wait_for()
    await modal.get_by_role('button',name='Cancelar',exact=True).click()
   await page.goto('http://localhost:8080/conversas?conversa='+conv,wait_until='networkidle')
   if width==375:await page.get_by_role('button',name='Acompanhamento',exact=True).click()
   scope=page.get_by_role('dialog') if width==375 else page.get_by_role('complementary',name='Acompanhamento da conversa')
   await scope.get_by_text('Outros fluxos e agendamentos',exact=True).click()
   await scope.get_by_role('button',name='Ativar pós-cotação',exact=True).last.click()
   await page.wait_for_timeout(400)
   await page.screenshot(path=str(P/f'{width}_conversation_entry.png'))
   print('conversation focus',width,await page.evaluate("({id:document.activeElement.id,tag:document.activeElement.tagName,text:document.activeElement.textContent?.slice(0,120),panels:document.querySelectorAll('#pos-cotacao').length})"))
   assert await page.evaluate("document.activeElement.id==='pos-cotacao'")
   assert await page.evaluate('window.fixtureState.events.length===0')
   assert not await page.evaluate('document.documentElement.scrollWidth>innerWidth')
   assert not errors,errors
   print(json.dumps({'viewport':width,'ficha':'ok','recencia_com_selecao':'habilitado','navegacao_sem_mutacao':'ok','oportunidades':'ok','ciclo_existente':'preservado','loading_erro_vazio_retry':'ok','conversa':'ok','overflow':False,'page_errors':errors},ensure_ascii=False))
   await context.close()
  await browser.close()
asyncio.run(main())

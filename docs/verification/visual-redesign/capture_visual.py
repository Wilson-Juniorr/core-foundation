import asyncio,json,re,sys
from pathlib import Path
from playwright.async_api import async_playwright
phase=sys.argv[1] if len(sys.argv)>1 else 'after'
assert phase in ('before','after')
P=Path('/dev-server/docs/verification/visual-redesign')/phase; ROOT=Path('/dev-server')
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
   for slug,path in [('today','/dashboard'),('conversations','/conversas?conversa='+conv),('clients','/clientes'),('contact','/clientes/'+ids[0])]:
    await page.goto('http://localhost:8080'+path,wait_until='networkidle')
    await page.wait_for_timeout(1200)
    await page.screenshot(path=str(P/f'{width}_{slug}.png'))
    print(width,slug,'overflow',await page.evaluate('document.documentElement.scrollWidth>innerWidth'),'errors',errors)
   print(json.dumps({'viewport':width,'captures':4,'page_errors':errors}))
   assert not errors
   await context.close()
  await browser.close()
asyncio.run(main())

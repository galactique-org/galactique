import { Automations } from './automations'
import { Zap } from 'lucide-react'
import { PersonalMail } from './mail'
import { Mail } from 'lucide-react'
import { labelFor } from './locale'
import { Practice } from './practice'
import { Building2 } from 'lucide-react'
import { practice } from './common'
import { TeamSpace } from './team'
import { Company } from './company'
import { Books } from './ledger'
import { controllerAccess } from '../shared/ledger'
import { BookOpenCheck } from 'lucide-react'
import { Staffing } from './staffing'
import { CalendarDays } from 'lucide-react'
import { Revenue } from './revenue'
import { salesAccess } from '../shared/revenue'
import { TrendingUp } from 'lucide-react'
import { Learning } from './answers'
import { analysisChoices } from '../shared/work-analysis'
import { AnalysisPage } from './analysis'
import { WorkTools } from './work-tools'
import { toolsFor } from '../shared/work-tools'
import { GuideIndex } from './guides'
import { ReviewReports } from './reviews'
import { subjectsFor } from '../shared/reviews'
import { SpecialistPage } from './specialists'
import { AccessPage, PlanningPage } from './planning'
import { productName } from '../shared/brand'
import { UsersPage } from './users'
import { EquipmentPage, FeedbackPage } from './service'
import { Users } from 'lucide-react'
import { ChartNoAxesCombined, ShieldCheck } from 'lucide-react'
import { ResponsePage } from './response'
import { tabsFor } from '../shared/response'
import { RadioTower } from 'lucide-react'
import { SupportPage } from './support'
import { MessagesSquare } from 'lucide-react'
import { ProductHome } from './portals'
import { duties, externalLabels, isExternal, intake } from '../shared/participation'
import { Agent, StaffHome, homeNames } from './agent'
import { ReviewQueue } from './attention'
import { Employee } from './employee'
import { ServiceMap } from './insights'
import { useEffect, useState } from 'react'
import {
  LayoutDashboard,
  Laptop,
  MessageSquareText,
  Sparkles,
  Inbox,
  ClipboardCheck,
  ShoppingBag,
  BookOpen,
  ChartColumn,
  Search,
  ChevronRight,
  ChevronDown,
  PanelLeft,
  Bell,
  Grid2X2,
  Workflow,
  Settings,
  Star,
  Layers,
  ListChecks,
  CircleHelp,
  Plus,
} from 'lucide-react'
import { mayWork } from '../shared/model'
import { Applications, AppIcon } from './applications'
import { useData } from './data'
import type { Application } from '../shared/apps'
import { useApp, Avatar, Heading, singular } from './common'
import { Dashboard, Reports } from './dashboard'
import { Queue } from './queue'
import { Directory, Knowledge, Catalog } from './products'
import { Studio } from './studio'
const main = [
  ['overview', 'Overview', LayoutDashboard],
  ['mine', 'My work', Inbox],
  ['work', 'All work', ListChecks],
  ['requests', 'My requests', ShoppingBag],
  ['approvals', 'Approvals', ClipboardCheck],
  ['attention', 'Needs attention', ListChecks],
  ['catalog', 'Service catalog', ShoppingBag],
  ['knowledge', 'Knowledge', BookOpen],
  ['reports', 'Reports', ChartColumn],
] as const
const labels: Record<string, string> = {
  ...Object.fromEntries(main.map(([k, t]) => [k, t])),
  guides: 'Workflow library',
  learn: 'Learning and updates',
  analysis: 'Work insights',
  tools: 'MCP tools',
  reviews: 'Operational reports',
  specialists: 'Agent studio',
  planning: 'Portfolio planning',
  practice: 'Practice company',
  team: 'Team space',
  mail: 'Mail',
  automations: 'Automations',
  company: 'Company workspace',
  ledger: 'General ledger',
  staffing: 'People & leave',
  revenue: 'Sales pipeline',
  'access-review': 'Access analyzer',
  users: 'Users',
  equipment: 'My equipment',
  feedback: 'Service feedback',
  response: 'Service response',
  agent: 'Agent',
  support: 'Support chat',
  requests: 'My requests',
  services: 'Help center',
  invoices: 'Invoices',
  apps: 'All applications',
  library: 'Model library',
  design: 'Application designer',
  app: 'Applications',
  studio: 'Platform studio',
  work: 'All work',
  map: 'Service map',
  saved: 'Saved views',
}
export function BrandMark() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M2 12 15 4a2 2 0 0 1 2 0l13 8-7 4.3L16 12l-7 4.3Z" fill="#345cf6" />
      <path d="M2 19.7 9 15.4 16 19.7 23 15.4 30 19.7 17 28a2 2 0 0 1-2 0Z" fill="#345cf6" />
      <path d="m9 15.4 7-4.3 7 4.3-7 4.3Z" fill="#83abff" />
    </svg>
  )
}
function Brand() {
  return (
    <a className="brand" href="#overview">
      <BrandMark />
      {productName}
    </a>
  )
}
export function Shell({ route }: { route: string }) {
  const {
    workspace,
    mailEnabled,
    impersonatedBy,
    visits,
    show,
    queueVisit,
    externalLogin,
    user,
    mine,
    pending,
    byKey,
    open,
    settings,
    events,
    create,
    outstanding,
  } = useApp()
  const [path, params] = route.split('?'),
    [key, id] = path.split('/')
  const schema = key === 'table' && Object.hasOwn(byKey, id) ? byKey[id] : undefined
  const outside = isExternal(user)
  const personalMail = !!(mailEnabled || window.harbor || window.portable)
  const tools = toolsFor(user, Object.values(byKey))
  const choices = analysisChoices(user, Object.values(byKey))
  const reports = subjectsFor(user, Object.values(byKey))
  const duty = key === 'duty' ? user.duties?.find((d) => d === id) : user.duties?.[0]
  const focused = !!(duty && user.role !== 'developer' && user.role !== 'approver')
  const home = user.external
    ? externalLabels[user.external.kind]
    : focused && duty
      ? duties[duty][0]
      : homeNames[user.role]
  const title =
    key === 'overview' || key === 'duty'
      ? home
      : schema?.label || (Object.hasOwn(labels, key) ? labels[key] : 'Overview')
  const [compact, toggle] = useState(false)
  const [mobile, setMobile] = useState(false)
  const apps = useData<Application[]>(outside ? '' : 'apps')
  const shortcuts =
    (user.managed || user.duties) && user.role !== 'admin'
      ? apps?.filter((a) =>
          a.views.some((v) => v.models.some((m) => byKey[m] && mayWork(byKey[m], user))),
        )
      : apps
  useEffect(() => {
    setMobile(false)
    document.title =
      (impersonatedBy ? user.name + ' · ' : '') +
      (schema ? title : labelFor(title)) +
      ' · ' +
      productName
  }, [route, title, impersonatedBy, user.name])
  const employee = user.role === 'employee'
  const admin = user.role === 'admin'
  const manageUsers = admin && workspace && !externalLogin
  const unread = events.some((e) => e.id > settings.read)
  const [current, setCurrent] = useState(() => matchMedia('(max-width: 900px)').matches)
  useEffect(() => {
    const resize = () => {
      const small = matchMedia('(max-width: 900px)').matches
      setCurrent(small)
      if (!small) setMobile(false)
    }
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  const newBtn = (!schema || mayWork(schema, user) || intake.includes(schema.key)) &&
    key !== 'approvals' &&
    key !== 'saved' && (
      <button className="btn primary" onClick={() => create(schema?.key)}>
        <Plus />
        {schema ? 'New ' + singular(schema.label).toLowerCase() : 'Create'}
      </button>
    )
  return (
    <div className={'app ' + (compact && !current ? 'collapsed ' : '') + (mobile ? 'mobilenav' : '')}>
      {mobile && (
        <button className="navback" aria-label="Dismiss navigation" onClick={() => setMobile(false)} />
      )}
      <aside>
        <Brand />
        <nav
          onClick={(e) => {
            if ((e.target as Element).closest('a')) setMobile(false)
          }}
        >
          <h5>{user.group}</h5>
          {!!window.portable && (admin || practice) && (
            <a href="#practice" className={key === 'practice' ? 'selected' : ''}>
              <Building2 />
              Practice company
            </a>
          )}
          <a className={key === 'agent' ? 'selected' : ''} href="#agent">
            <Sparkles />
            {labelFor('Agent')}
          </a>
          {!outside && (
            <a href="#automations" className={key === 'automations' ? 'selected' : ''}>
              <Zap />
              Automations
            </a>
          )}
          {user.external?.kind !== 'supplier' && (
            <a href="#support" className={key === 'support' ? 'selected' : ''}>
              <MessagesSquare />
              {labelFor('Support chat')}
            </a>
          )}
          {user.role === 'developer' && (
            <a className={key === 'design' ? 'selected' : ''} href="#design">
              <Workflow />
              {labelFor('Application designer')}
            </a>
          )}
          {!outside && (
            <>
              {personalMail && (
                <a className={key === 'mail' ? 'selected' : ''} href="#mail">
                  <Mail />
                  Mail
                </a>
              )}
              <a className={key === 'team' ? 'selected' : ''} href="#team">
                <MessageSquareText />
                Team space
              </a>
              <a className={key === 'company' ? 'selected' : ''} href="#company">
                <Layers />
                Company workspace
              </a>
              <a className={key === 'staffing' ? 'selected' : ''} href="#staffing">
                <CalendarDays />
                People &amp; leave
              </a>
              <a className={key === 'equipment' ? 'selected' : ''} href="#equipment">
                <Laptop /> My equipment
                {!!outstanding?.equipment && (
                  <span aria-hidden="true" className="count hot">
                    {outstanding.equipment}
                  </span>
                )}
              </a>
              <a className={key === 'feedback' ? 'selected' : ''} href="#feedback">
                <MessageSquareText /> Service feedback
                {!!outstanding?.feedback && (
                  <span aria-hidden="true" className="count">
                    {outstanding.feedback}
                  </span>
                )}
              </a>
            </>
          )}
          {outside ? (
            <>
              <a href="#overview" className={key === 'overview' ? 'selected' : ''}>
                <Inbox />
                {labelFor(home)}
              </a>
            </>
          ) : employee ? (
            <>
              {(
                [
                  ['overview', 'Help center', LayoutDashboard],
                  ['requests', 'My requests', Inbox],
                  ['catalog', 'Service catalog', ShoppingBag],
                  ['knowledge', 'Knowledge', BookOpen],
                ] as const
              ).map(([h, t, Icon]) => (
                <a key={h} href={'#' + h} className={key === h ? 'selected' : ''}>
                  <Icon />
                  {labelFor(t)}
                </a>
              ))}
            </>
          ) : (
            <>
              {user.duties?.map((d, i) => (
                <a
                  key={d}
                  href={i === 0 && focused ? '#overview' : '#duty/' + d}
                  className={
                    (key === 'overview' && i === 0 && focused) || (key === 'duty' && id === d)
                      ? 'selected'
                      : ''
                  }
                >
                  <Layers />
                  {duties[d][0]}
                </a>
              ))}
              {user.duties && <h5>{labelFor('Workspace')}</h5>}
              {main
                .filter(([href]) => !(user.duties && href === 'overview' && focused))
                .filter(
                  ([href]) =>
                    !(
                      user.role === 'developer' &&
                      (['attention', 'catalog'].includes(href) ||
                        (href === 'approvals' && !user.approvals?.length))
                    ) && !(user.role === 'agent' && !user.approvals?.length && href === 'approvals'),
                )
                .map(([href, t, Icon]) => (
                  <a key={href} href={'#' + href} className={key === href ? 'selected' : ''}>
                    <Icon />
                    {labelFor(href === 'overview' ? homeNames[user.role] : t)}
                    {href === 'mine' && <span className="count">{mine}</span>}
                    {href === 'approvals' && pending > 0 && <span className="count hot">{pending}</span>}
                  </a>
                ))}
              {salesAccess(user) && (
                <a href="#revenue" className={key === 'revenue' ? 'selected' : ''}>
                  <TrendingUp />
                  Sales pipeline
                </a>
              )}
              {controllerAccess(user) && (
                <a href="#ledger" className={key === 'ledger' ? 'selected' : ''}>
                  <BookOpenCheck />
                  General ledger
                </a>
              )}
              <a href="#services" className={key === 'services' ? 'selected' : ''}>
                <CircleHelp />
                {labelFor('Help center')}
              </a>
              <a href="#guides" className={key === 'guides' ? 'selected' : ''}>
                <BookOpen />
                {labelFor('Workflow library')}
              </a>
              {!!reports.length && (
                <a href="#reviews" className={key === 'reviews' ? 'selected' : ''}>
                  <ListChecks />
                  {labelFor('Operational reports')}
                </a>
              )}
              {!!tabsFor(user, Object.values(byKey)).length && (
                <a href="#response" className={key === 'response' ? 'selected' : ''}>
                  <RadioTower />
                  {labelFor('Service response')}
                </a>
              )}
              {['goal', 'demand', 'project'].every((k) => byKey[k] && mayWork(byKey[k], user)) && (
                <a href="#planning" className={key === 'planning' ? 'selected' : ''}>
                  <ChartNoAxesCombined />
                  {labelFor('Portfolio planning')}
                </a>
              )}
              {admin && (
                <a href="#specialists" className={key === 'specialists' ? 'selected' : ''}>
                  <Sparkles />
                  {labelFor('Agent studio')}
                </a>
              )}
              {manageUsers && (
                <a href="#users" className={key === 'users' ? 'selected' : ''}>
                  <Users />
                  {labelFor('Users')}
                </a>
              )}
              {admin && (
                <a href="#access-review" className={key === 'access-review' ? 'selected' : ''}>
                  <ShieldCheck />
                  {labelFor('Access analyzer')}
                </a>
              )}
              <h5>{labelFor('Applications')}</h5>
              {shortcuts?.slice(0, 6).map((a) => (
                <a
                  key={a.slug}
                  className={key === 'app' && id === a.slug ? 'selected' : ''}
                  href={'#app/' + a.slug}
                >
                  <AppIcon slug={a.slug} />
                  {a.name}
                </a>
              ))}
              <a href="#apps" className={key === 'apps' ? 'selected' : ''}>
                <Grid2X2 />
                {labelFor('All applications')}
              </a>
              <a href="#library" className={key === 'library' || key === 'table' ? 'selected' : ''}>
                <Layers />
                {labelFor('Model library')}
              </a>
            </>
          )}
          {!outside && (settings.favorites.length > 0 || settings.views.length > 0) && (
            <>
              <h5>{labelFor('Favorites')}</h5>
              {settings.favorites.map(
                (k) =>
                  byKey[k] && (
                    <a key={k} href={'#table/' + k}>
                      <Star />
                      {byKey[k].label}
                    </a>
                  ),
              )}
              {settings.views.map((v) => (
                <a href={v.route} key={v.name}>
                  <Star />
                  {v.name}
                </a>
              ))}
            </>
          )}
        </nav>
        <div className="sidefoot">
          {admin && (
            <a className={key === 'studio' ? 'selected' : ''} href="#studio">
              <Workflow />
              {labelFor('Platform studio')}
            </a>
          )}
          <button onClick={() => open({ type: 'settings' })}>
            <Settings />
            {labelFor('Settings')}
          </button>
        </div>
      </aside>
      <div className="surface">
        <header>
          <div className="crumb">
            <button
              className="icon"
              title={labelFor('Toggle navigation')}
              onClick={() => (current ? setMobile(!mobile) : toggle(!compact))}
            >
              <PanelLeft />
            </button>
            <em />
            <a href={schema ? '#library' : key === 'app' || key === 'design' ? '#apps' : '#overview'}>
              {schema ? schema.area : workspace || 'Workspace'}
            </a>
            <ChevronRight size={14} />
            <strong>{schema ? title : labelFor(title)}</strong>
          </div>
          <button className="finder" onClick={() => open({ type: 'search' })}>
            <Search size={17} />
            <span>{labelFor('Search anything...')}</span>
            <kbd>⌘ K</kbd>
          </button>
          <div className="tools">
            {!outside && (
              <button
                title={labelFor('Help')}
                className="icon help"
                onClick={() => open({ type: 'help' })}
              >
                <CircleHelp />
              </button>
            )}
            <button
              className="icon"
              title={labelFor('Notifications')}
              onClick={() => open({ type: 'alerts' })}
            >
              <Bell />
              {unread && <i />}
            </button>
            <em />
            <button
              className="profile"
              title={labelFor(workspace ? 'My account' : 'Switch user')}
              onClick={() => open({ type: 'profile' })}
            >
              <Avatar name={user.name} />
              <span>{user.name}</span>
              <ChevronDown size={14} />
            </button>
          </div>
        </header>
        <main key={route}>
          {Object.keys(visits).length > 0 && (
            <div className="notice stack" role="status">
              <b>Unsent visit updates · {Object.keys(visits).length}</b>
              <small>
                Reconnect to review and send. Drafts are lost if you reload this tab or sign out.
              </small>
              {Object.keys(visits).map((id) => (
                <div key={id} className="row wrap">
                  <button className="link" onClick={() => show(id)}>
                    Review draft · {id}
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      if (window.confirm('Discard the unsent update for ' + id + '?')) queueVisit(id)
                    }}
                  >
                    Discard update
                  </button>
                </div>
              ))}
            </div>
          )}
          {key === 'practice' && window.portable && (admin || practice) ? (
            <Practice />
          ) : key === 'agent' ? (
            <Agent id={id} record={new URLSearchParams(params).get('record') || undefined} />
          ) : key === 'support' && user.external?.kind !== 'supplier' ? (
            <SupportPage id={id} />
          ) : outside ? (
            <ProductHome section={key} />
          ) : key === 'learn' ? (
            <Learning />
          ) : key === 'automations' ? (
            <Automations key={user.name + '-' + params} params={params || ''} />
          ) : key === 'mail' && personalMail ? (
            <PersonalMail key={user.name} />
          ) : key === 'team' ? (
            <TeamSpace key={user.name + '-' + params} params={params || ''} />
          ) : key === 'company' ? (
            <Company key={user.name} params={params || ''} />
          ) : key === 'staffing' ? (
            <Staffing key={user.name} tab={id || undefined} />
          ) : key === 'equipment' ? (
            <EquipmentPage audit={id === 'audit' && mayWork(byKey.asset, user)} />
          ) : key === 'feedback' ? (
            <FeedbackPage />
          ) : (key === 'duty' && duty) || (key === 'overview' && focused) ? (
            <ProductHome duty={duty} />
          ) : key === 'tools' && tools.length ? (
            <WorkTools tools={tools} />
          ) : key === 'analysis' && choices.length ? (
            <AnalysisPage choices={choices} />
          ) : key === 'guides' && !employee ? (
            <GuideIndex id={id} />
          ) : key === 'reviews' && reports.length ? (
            <ReviewReports choices={reports} />
          ) : key === 'specialists' && admin ? (
            <SpecialistPage />
          ) : key === 'users' && manageUsers ? (
            <UsersPage id={id} params={new URLSearchParams(params)} />
          ) : key === 'access-review' && admin ? (
            <AccessPage />
          ) : key === 'revenue' && salesAccess(user) ? (
            <Revenue tab={id || undefined} />
          ) : key === 'ledger' && controllerAccess(user) ? (
            <Books key={user.name} />
          ) : key === 'planning' &&
            ['goal', 'demand', 'project'].every((k) => byKey[k] && mayWork(byKey[k], user)) ? (
            <PlanningPage />
          ) : key === 'response' ? (
            <ResponsePage />
          ) : key === 'services' ? (
            <Employee />
          ) : key === 'overview' && !admin && !employee ? (
            <StaffHome apps={apps} />
          ) : key === 'requests' || (employee && key === 'overview') ? (
            <Employee all={key === 'requests'} />
          ) : key === 'attention' && !employee ? (
            <ReviewQueue />
          ) : key === 'map' ? (
            <ServiceMap id={id} />
          ) : key === 'apps' ||
            key === 'app' ||
            ((admin || user.role === 'developer') && key === 'design') ? (
            <Applications
              apps={apps}
              mode={key}
              slug={id}
              path={path}
              params={new URLSearchParams(params)}
            />
          ) : key === 'library' ? (
            <Directory />
          ) : key === 'catalog' ? (
            <Catalog />
          ) : key === 'knowledge' ? (
            <Knowledge />
          ) : key === 'reports' ? (
            <Reports />
          ) : key === 'studio' && admin ? (
            <Studio tab={id} />
          ) : schema || ['mine', 'approvals', 'work'].includes(key) ? (
            <>
              <Heading
                title={title}
                sub={
                  key === 'mine'
                    ? 'Open work assigned to you'
                    : key === 'approvals'
                      ? 'Review pending decisions across your applications'
                      : undefined
                }
              >
                {schema && mayWork(schema, user) && (
                  <a className="btn" href={'#guides/' + schema.key}>
                    Workflow guide
                  </a>
                )}
                {schema && <Favorite id={schema.key} />}
                {id === 'asset' && mayWork(byKey.asset, user) && (
                  <a className="btn" href="#equipment/audit">
                    Equipment audit
                  </a>
                )}
                {['ci', 'service', 'application'].includes(id) && (
                  <a className="btn" href="#map">
                    Service map
                  </a>
                )}
                {id === 'ci' && admin && (
                  <button className="btn" onClick={() => open({ type: 'reconcile' })}>
                    Reconcile
                  </button>
                )}
                {newBtn}
              </Heading>
              {key === 'work' && !employee && (
                <div className="row wrap workShortcuts">
                  <a className="btn thin" href="#work?status=open">
                    All open work
                  </a>
                  <a
                    className="btn thin"
                    href={'#work?status=open&group=' + encodeURIComponent(user.group)}
                  >
                    My group
                  </a>
                  <a className="btn thin" href="#work?status=open&owner=-">
                    Unassigned
                  </a>
                  <a className="btn thin" href="#work?status=overdue">
                    Overdue
                  </a>
                </div>
              )}
              <Queue schema={schema} path={path} params={new URLSearchParams(params)} />
            </>
          ) : admin ? (
            <Dashboard />
          ) : employee ? (
            <Employee />
          ) : (
            <StaffHome apps={apps} />
          )}
        </main>
      </div>
    </div>
  )
}
export function Favorite({ id }: { id: string }) {
  const {
      settings: { favorites },
      pref,
    } = useApp(),
    on = favorites.includes(id)
  return (
    <button
      className={'icon ' + (on ? 'fav' : '')}
      title={on ? 'Remove favorite' : 'Add favorite'}
      onClick={() => pref({ favorites: on ? favorites.filter((k) => k !== id) : [...favorites, id] })}
    >
      <Star fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}

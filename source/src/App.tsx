import { useEffect, useMemo, useState } from 'react';
import { auth, api, invitesClient, type AuthUser } from '@appdeploy/client';
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Bell,
  Boxes,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  Download,
  FileBarChart,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Truck,
  Users,
  Warehouse,
  X,
  RefreshCw,
  Eye,
  Pencil,
  CircleDollarSign,
  CalendarDays,
  ChartNoAxesCombined,
  CircleCheckBig,
  Filter,
} from 'lucide-react';

type RecordRow = Record<string, any> & { id: string };
type PageKey =
  | 'dashboard'
  | 'inventory'
  | 'movements'
  | 'alerts'
  | 'procurement'
  | 'suppliers'
  | 'deliveries'
  | 'reports'
  | 'team'
  | 'audit'
  | 'settings';
const nav: { key: PageKey; label: string; icon: any; group: string }[] = [
  {
    key: 'dashboard',
    label: 'Overview',
    icon: LayoutDashboard,
    group: 'WORKSPACE',
  },
  { key: 'inventory', label: 'Inventory', icon: Boxes, group: 'WORKSPACE' },
  {
    key: 'movements',
    label: 'Stock movements',
    icon: ArrowUpFromLine,
    group: 'WORKSPACE',
  },
  {
    key: 'alerts',
    label: 'Low stock alerts',
    icon: AlertTriangle,
    group: 'WORKSPACE',
  },
  {
    key: 'procurement',
    label: 'Procurement',
    icon: ClipboardList,
    group: 'SUPPLY CHAIN',
  },
  {
    key: 'suppliers',
    label: 'Suppliers',
    icon: Building2,
    group: 'SUPPLY CHAIN',
  },
  {
    key: 'deliveries',
    label: 'Deliveries',
    icon: Truck,
    group: 'SUPPLY CHAIN',
  },
  {
    key: 'reports',
    label: 'Reports & analytics',
    icon: FileBarChart,
    group: 'INSIGHTS',
  },
  { key: 'team', label: 'Team & roles', icon: Users, group: 'ADMINISTRATION' },
  {
    key: 'audit',
    label: 'Audit trail',
    icon: ShieldCheck,
    group: 'ADMINISTRATION',
  },
  {
    key: 'settings',
    label: 'Settings',
    icon: Settings,
    group: 'ADMINISTRATION',
  },
];
const titles: Record<PageKey, string> = {
  dashboard: 'Operational overview',
  inventory: 'Inventory management',
  movements: 'Stock movements',
  alerts: 'Low stock alerts',
  procurement: 'Procurement management',
  suppliers: 'Supplier directory',
  deliveries: 'Delivery tracking',
  reports: 'Reports & analytics',
  team: 'Team & permissions',
  audit: 'Audit trail',
  settings: 'System settings',
};
const roleNames: Record<string, string> = {
  owner: 'System Administrator',
  senior_management: 'Senior Management',
  manager: 'Supervisor / Manager',
  staff: 'Inventory Staff',
};
const tableFor: Record<string, string> = {
  inventory: 'inventory',
  procurement: 'procurement',
  suppliers: 'suppliers',
  deliveries: 'deliveries',
  movements: 'movements',
  audit: 'audit',
};
const money = (v: number) =>
  new Intl.NumberFormat('en-PK', {
    style: 'currency',
    currency: 'PKR',
    maximumFractionDigits: 0,
  }).format(v || 0);
const dateLabel = (v: string) =>
  v
    ? new Date(v).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [role, setRole] = useState('staff');
  const [provisioning, setProvisioning] = useState(false);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('staff');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteLink, setInviteLink] = useState('');
  const [page, setPage] = useState<PageKey>('dashboard');
  const [rows, setRows] = useState<Record<string, RecordRow[]>>({});
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState<{
    table: string;
    record?: RecordRow;
  } | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [mobileNav, setMobileNav] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const boot = await api.get('/api/bootstrap');
      const assignedRole = boot.data.role?.role;
      if (!assignedRole) {
        setRole('unassigned');
        setProvisioning(true);
        setRows({});
        setTeamMembers([]);
        return;
      }
      setProvisioning(false);
      setRole(assignedRole);
      const names = [
        'inventory',
        'movements',
        'procurement',
        'suppliers',
        'deliveries',
        ...(assignedRole === 'owner' ? ['audit'] : []),
      ];
      const results = await Promise.all(
        names.map(async name => {
          const res = await api.get('/api/' + name);
          return [name, res.data.items || []] as const;
        })
      );
      setRows(Object.fromEntries(results));
      if (assignedRole === 'owner') {
        const team = await api.get('/api/team');
        setTeamMembers(team.data.members || []);
      } else {
        setTeamMembers([]);
      }
      setErrorText('');
    } catch (e: any) {
      setErrorText(
        e?.response?.data?.error ||
          e?.message ||
          'Unable to load application data.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      try {
        const current = await auth.getUser();
        if (!active) return;
        setUser(current);
        if (!current) {
          setLoading(false);
          return;
        }
        const inviteCode = invitesClient.getPendingCode();
        if (inviteCode) {
          try {
            await api.post('/api/team/join', { code: inviteCode });
            invitesClient.clearPendingCode();
          } catch (inviteError: any) {
            setErrorText(inviteError?.response?.data?.error || 'The team invitation could not be accepted. Contact the workspace administrator.');
          }
        }
        await load();
      } catch (restoreError: any) {
        if (active) {
          setErrorText(restoreError?.message || 'Your sign-in session could not be restored. Please try signing in again.');
          setLoading(false);
        }
      }
    };
    void restoreSession();
    return () => { active = false; };
  }, []);

  const isAdmin = role === 'owner';
  const isManager = role === 'manager' || role === 'owner';
  const canEdit = ['staff', 'manager', 'owner'].includes(role);
  const canManageSupply = isManager;
  const allInventory = rows.inventory || [];
  const movements = rows.movements || [];
  const procurement = rows.procurement || [];
  const suppliers = rows.suppliers || [];
  const deliveries = rows.deliveries || [];
  const alerts = allInventory.filter(
    i =>
      Number(i.availableQuantity ?? i.currentQuantity ?? 0) <=
        Number(i.reorderLevel ?? 0) && i.status !== 'Archived'
  );
  const pendingProcurement = procurement.filter(p =>
    ['Submitted', 'Under Review'].includes(p.status)
  );
  const pendingDeliveries = deliveries.filter(d =>
    ['Expected', 'In Transit', 'Delayed', 'Partially Received'].includes(
      d.status
    )
  );
  const filteredInventory = useMemo(
    () =>
      allInventory.filter(i =>
        [i.itemId, i.name, i.category, i.location]
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase())
      ),
    [allInventory, query]
  );

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 3500);
  };
  const openCreate = (table: string) => {
    setForm({});
    setModal({ table });
  };
  const openEdit = (table: string, record: RecordRow) => {
    setForm(
      Object.fromEntries(
        Object.entries(record).map(([k, v]) => [k, String(v ?? '')])
      )
    );
    setModal({ table, record });
  };
  const saveRecord = async () => {
    if (!modal) return;
    setSaving(true);
    try {
      const payload: Record<string, any> = { ...form };
      for (const key of [
        'currentQuantity',
        'reservedQuantity',
        'minimumStockLevel',
        'reorderLevel',
        'quantity',
        'orderedQuantity',
        'receivedQuantity',
      ]) {
        if (payload[key] !== undefined && payload[key] !== '')
          payload[key] = Number(payload[key]);
      }
      if (modal.record)
        await api.put('/api/' + modal.table + '/' + modal.record.id, payload);
      else await api.post('/api/' + modal.table, payload);
      setModal(null);
      await load(true);
      showNotice(
        modal.record
          ? 'Record updated successfully.'
          : 'Record created successfully.'
      );
    } catch (e: any) {
      setErrorText(
        e?.response?.data?.error || 'The record could not be saved.'
      );
    } finally {
      setSaving(false);
    }
  };
  const recordMovement = async (type: 'Stock In' | 'Stock Out') => {
    const item = prompt('Enter the exact Item ID:');
    if (!item) return;
    const qty = Number(prompt('Enter quantity:'));
    if (!Number.isFinite(qty) || qty <= 0) {
      showNotice('Enter a valid positive quantity.');
      return;
    }
    const reference = prompt('Enter a reference / destination:') || 'General';
    try {
      await api.post('/api/movements', {
        itemId: item,
        type,
        quantity: qty,
        reference,
        date: new Date().toISOString(),
        performedBy: user?.name || user?.email || 'Signed-in user',
      });
      await load(true);
      showNotice(type + ' recorded successfully.');
    } catch (e: any) {
      showNotice(e?.response?.data?.error || 'Movement could not be recorded.');
    }
  };
  const recordGoodsReceipt = async (record: RecordRow) => {
    const quantity = Number(prompt('Enter the quantity physically received:'));
    if (!Number.isFinite(quantity) || quantity <= 0) {
      showNotice('Enter a positive receipt quantity.');
      return;
    }
    try {
      await api.post('/api/deliveries/' + record.id + '/receive', { quantity });
      await load(true);
      showNotice('Goods receipt recorded and inventory updated.');
    } catch (e: any) {
      showNotice(e?.response?.data?.error || 'Goods receipt could not be recorded.');
    }
  };

  const inviteMember = async () => {
    if (!inviteEmail.trim()) return;
    setInviteBusy(true);
    setInviteLink('');
    try {
      const result = await api.post('/api/team/invite', { email: inviteEmail.trim(), role: inviteRole });
      setInviteLink(result.data.joinUrl || '');
      setInviteEmail('');
      await load(true);
      showNotice(result.data.emailed ? 'Invitation email sent.' : 'Invitation created. Share the generated link securely.');
    } catch (e: any) {
      setErrorText(e?.response?.data?.error || 'The invitation could not be created.');
    } finally {
      setInviteBusy(false);
    }
  };

  const acknowledgeAlert = async (item: RecordRow) => {
    try {
      await api.post('/api/inventory/' + item.id + '/acknowledge-alert', {});
      await load(true);
      showNotice('Low-stock alert acknowledged.');
    } catch (e: any) {
      showNotice(e?.response?.data?.error || 'Alert could not be acknowledged.');
    }
  };

  const approveRequest = async (record: RecordRow, status: string) => {
    const reason =
      status === 'Rejected' ? prompt('Enter the reason for rejection:') : '';
    if (status === 'Rejected' && !reason?.trim()) return;
    try {
      await api.put('/api/procurement/' + record.id, {
        ...record,
        status,
        decisionReason: reason || '',
        reviewedBy: user?.email || user?.name || 'Approver',
        decisionAt: new Date().toISOString(),
      });
      await load(true);
      showNotice('Procurement request ' + status.toLowerCase() + '.');
    } catch (e: any) {
      showNotice(e?.response?.data?.error || 'Unable to update request.');
    }
  };

  if (loading)
    return (
      <div className="loading-screen">
        <img className="sicpa-logo loading-logo" src="/resources/sicpa-logo.jpg" alt="SICPA" />
        <span>Preparing your workspace…</span>
      </div>
    );
  if (!user)
    return (
      <main className="login-shell">
        <section className="login-art">
          <div className="login-art-grid" />
          <div className="login-brand">
            <img className="sicpa-logo login-logo" src="/resources/sicpa-logo.jpg" alt="SICPA" />
            <span><i>SMART OPERATIONS</i></span>
          </div>
          <div className="login-message">
            <p className="eyebrow">INVENTORY · PROCUREMENT · VISIBILITY</p>
            <h1>
              Clarity across
              <br />
              every movement.
            </h1>
            <p>
              A unified academic prototype for inventory control and supply
              chain coordination.
            </p>
          </div>
          <div className="login-foot">ACADEMIC PROTOTYPE / 2026</div>
        </section>
        <section className="login-panel">
          <div className="login-panel-inner">
            <span className="eyebrow">WORKSPACE ACCESS</span>
            <h2>Welcome back</h2>
            <p>
              Sign in with your verified AppDeploy account to access the management workspace. Email access uses the platform's secure passwordless sign-in flow.
            </p>
            <button
              className="primary-btn wide"
              onClick={() =>
                auth
                  .signInWithRedirect()
                  .catch((e: any) => setErrorText(e.message))
              }
            >
              Continue with secure sign in <ChevronRight size={17} />
            </button>
            {errorText && <p className="error-text">{errorText}</p>}
            <div className="login-note">
              <ShieldCheck size={17} /> Protected access with role-based
              permissions
            </div>
          </div>
          <div className="login-disclaimer">
            Academic Prototype · Proposed Management Solution · Not an Official
            SICPA System
          </div>
        </section>
      </main>
    );

  const pageTitle = titles[page];
  const grouped = nav.filter(item => (item.key !== 'team' && item.key !== 'audit') || isAdmin).reduce(
    (acc, item) => {
      (acc[item.group] ||= []).push(item);
      return acc;
    },
    {} as Record<string, typeof nav>
  );
  const tableRows =
    page === 'inventory'
      ? filteredInventory
      : page === 'movements'
        ? movements
        : page === 'procurement'
          ? procurement
          : page === 'suppliers'
            ? suppliers
            : page === 'deliveries'
              ? deliveries
              : page === 'audit'
                ? rows.audit || []
                : [];
  const columns: Record<string, string[]> = {
    inventory: [
      'itemId',
      'name',
      'category',
      'currentQuantity',
      'reservedQuantity',
      'availableQuantity',
      'reorderLevel',
      'location',
      'status',
    ],
    movements: [
      'id',
      'itemName',
      'type',
      'quantity',
      'previousBalance',
      'updatedBalance',
      'reference',
      'performedBy',
      'date',
    ],
    procurement: [
      'requestId',
      'itemName',
      'requestedQuantity',
      'preferredSupplier',
      'requestedBy',
      'requestDate',
      'requiredDate',
      'status',
    ],
    suppliers: [
      'supplierId',
      'name',
      'contactPerson',
      'email',
      'phone',
      'status',
    ],
    deliveries: [
      'deliveryId',
      'supplierName',
      'requestId',
      'expectedDate',
      'orderedQuantity',
      'receivedQuantity',
      'status',
    ],
    audit: ['user', 'action', 'module', 'recordId', 'timestamp'],
  };
  const columnLabels: Record<string, string> = {
    itemId: 'Item ID',
    name: 'Item name',
    category: 'Category',
    currentQuantity: 'Current stock',
    reservedQuantity: 'Reserved',
    availableQuantity: 'Available',
    reorderLevel: 'Reorder level',
    location: 'Storage location',
    status: 'Status',
    id: 'Transaction ID',
    itemName: 'Item',
    type: 'Movement',
    quantity: 'Quantity',
    previousBalance: 'Previous',
    updatedBalance: 'New balance',
    reference: 'Reference',
    performedBy: 'Performed by',
    date: 'Date',
    requestId: 'Request ID',
    requestDate: 'Requested',
    requiredDate: 'Required by',
    requestedQuantity: 'Qty requested',
    preferredSupplier: 'Supplier',
    requestedBy: 'Requested by',
    supplierId: 'Supplier ID',
    contactPerson: 'Contact',
    email: 'Email',
    phone: 'Phone',
    deliveryId: 'Delivery ID',
    supplierName: 'Supplier',
    expectedDate: 'Expected',
    orderedQuantity: 'Ordered',
    receivedQuantity: 'Received',
    user: 'User',
    action: 'Action',
    module: 'Module',
    recordId: 'Record',
    timestamp: 'Timestamp',
  };

  const renderTable = (name: string) => (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {(columns[name] || []).map(c => (
              <th key={c}>{columnLabels[c] || c}</th>
            ))}
            <th> </th>
          </tr>
        </thead>
        <tbody>
          {(name === 'inventory' ? filteredInventory : rows[name] || []).map(
            (r: RecordRow) => (
              <tr key={r.id}>
                {(columns[name] || []).map(c => (
                  <td key={c}>
                    {c === 'status' ? (
                      <span
                        className={
                          'status status-' +
                          String(r[c] || '')
                            .toLowerCase()
                            .replaceAll(' ', '-')
                        }
                      >
                        {r[c] || 'Active'}
                      </span>
                    ) : c.toLowerCase().includes('date') ||
                      c === 'timestamp' ? (
                      dateLabel(r[c])
                    ) : c === 'currentQuantity' ||
                      c === 'availableQuantity' ||
                      c === 'quantity' ||
                      c === 'requestedQuantity' ||
                      c === 'orderedQuantity' ||
                      c === 'receivedQuantity' ||
                      c === 'reorderLevel' ||
                      c === 'reservedQuantity' ? (
                      (r[c] ?? '—')
                    ) : (
                      (r[c] ?? '—')
                    )}
                  </td>
                ))}
                <td>
                  {((name === 'inventory' || name === 'procurement') && canEdit || ['suppliers', 'deliveries'].includes(name) && canManageSupply) && (
                    <button className="icon-btn" title="View or edit" onClick={() => openEdit(name, r)}><Pencil size={15} /></button>
                  )}
                  {name === 'deliveries' && canManageSupply && Number(r.receivedQuantity || 0) < Number(r.orderedQuantity || 0) && (
                    <button className="text-btn" onClick={() => recordGoodsReceipt(r)}>Receive goods</button>
                  )}
                </td>
              </tr>
            )
          )}
          {!(name === 'inventory' ? filteredInventory : rows[name] || [])
            .length && (
            <tr>
              <td
                colSpan={(columns[name] || []).length + 1}
                className="empty-cell"
              >
                No records found. Add a record to get started.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );

  const pageActions = () => {
    if (page === 'inventory')
      return (
        <>
          {canEdit && (
            <button
              className="primary-btn"
              onClick={() => openCreate('inventory')}
            >
              <Plus size={16} /> Add item
            </button>
          )}
        </>
      );
    if (page === 'movements')
      return (
        <>
          {canEdit && (
            <>
              <button
                className="secondary-btn"
                onClick={() => recordMovement('Stock In')}
              >
                <ArrowDownToLine size={16} /> Stock in
              </button>
              <button
                className="primary-btn"
                onClick={() => recordMovement('Stock Out')}
              >
                <ArrowUpFromLine size={16} /> Stock out
              </button>
            </>
          )}
        </>
      );
    if (page === 'procurement' && canEdit)
      return (
        <button
          className="primary-btn"
          onClick={() => openCreate(tableFor[page])}
        >
          <Plus size={16} /> New{' '}
          {page === 'procurement'
            ? 'request'
            : page === 'suppliers'
              ? 'supplier'
              : 'delivery'}
        </button>
      );
    if (['suppliers', 'deliveries'].includes(page) && canManageSupply)
      return (
        <button className="primary-btn" onClick={() => openCreate(tableFor[page])}>
          <Plus size={16} /> New {page === 'suppliers' ? 'supplier' : 'delivery'}
        </button>
      );
    return null;
  };

  if (provisioning)
    return (
      <main className="provisioning-screen">
        <section className="provisioning-card">
          <img className="sicpa-logo provisioning-logo" src="/resources/sicpa-logo.jpg" alt="SICPA" />
          <span className="eyebrow">WORKSPACE ACCESS</span>
          <h1>Your account is authenticated</h1>
          <p>Your verified account ({user.email || user.name || 'signed-in account'}) does not yet have a SICPA prototype workspace role.</p>
          <p>The application owner receives System Administrator access automatically when signing in with the same verified AppDeploy account. Other users must be invited by that owner.</p>
          {errorText && <p className="error-text">{errorText}</p>}
          <button className="secondary-btn" onClick={() => load()}> <RefreshCw size={15} /> Check access again </button>
          <button className="text-btn" onClick={() => auth.signOut().then(() => { setUser(null); setProvisioning(false); })}>Sign out</button>
          <small>Academic Prototype · Not an Official SICPA System</small>
        </section>
      </main>
    );

  return (
    <div className="app-shell">
      <aside className={'sidebar ' + (mobileNav ? 'sidebar-open' : '')}>
        <div className="sidebar-brand">
          <img className="sicpa-logo sidebar-logo" src="/resources/sicpa-logo.jpg" alt="SICPA" />
          <div><span>SMART OPERATIONS</span></div>
          <button className="mobile-close" onClick={() => setMobileNav(false)}>
            <X size={18} />
          </button>
        </div>
        <div className="workspace-label">
          WORKSPACE <span className="live-dot" />
        </div>
        {Object.entries(grouped).map(([group, items]) => (
          <div className="nav-group" key={group}>
            <div className="nav-heading">{group}</div>
            {items.map(item => (
              <button
                key={item.key}
                className={'nav-item ' + (page === item.key ? 'active' : '')}
                onClick={() => {
                  setPage(item.key);
                  setMobileNav(false);
                  setQuery('');
                }}
              >
                <item.icon size={17} />
                <span>{item.label}</span>
                {item.key === 'alerts' && alerts.length > 0 && (
                  <em>{alerts.length}</em>
                )}
              </button>
            ))}
          </div>
        ))}
        <div className="sidebar-bottom">
          <div className="prototype-tag">
            <span /> DEMO ENVIRONMENT
          </div>
          <p>
            Academic Prototype
            <br />
            Not an official SICPA system
          </p>
        </div>
      </aside>
      {mobileNav && (
        <div className="scrim" onClick={() => setMobileNav(false)} />
      )}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu" onClick={() => setMobileNav(true)}>
              <Menu size={20} />
            </button>
            <img className="sicpa-logo topbar-logo" src="/resources/sicpa-logo.jpg" alt="SICPA" />
            <span className="crumb">Workspace</span>
            <ChevronRight size={14} />
            <strong>{pageTitle}</strong>
          </div>
          <div className="topbar-right">
            <span className="sample-pill">
              <span /> SAMPLE DATA
            </span>
            <button
              className="icon-btn"
              onClick={() => setPage('alerts')}
              title="Alerts"
            >
              <Bell size={18} />
              {alerts.length > 0 && <i className="notification-dot" />}
            </button>
            <div className="profile-chip">
              <div className="avatar">
                {(user.name || user.email || 'U').slice(0, 1).toUpperCase()}
              </div>
              <div>
                <strong>{user.name || user.email}</strong>
                <span>{roleNames[role] || role}</span>
              </div>
              <button
                className="icon-btn"
                onClick={() =>
                  auth.signOut().then(() => {
                    setUser(null);
                    setRows({});
                    setRole('staff');
                    setProvisioning(false);
                    setTeamMembers([]);
                  })
                }
                title="Sign out"
              >
                <LogOut size={16} />
              </button>
            </div>
          </div>
        </header>
        <div className="page-content">
          {errorText && (
            <div className="error-banner">
              <AlertTriangle size={16} />
              {errorText}
              <button onClick={() => load()}>
                <RefreshCw size={14} /> Retry
              </button>
            </div>
          )}
          {notice && (
            <div className="toast">
              <Check size={16} />
              {notice}
            </div>
          )}
          <div className="page-heading">
            <div>
              <p className="eyebrow">SICPA SMART INVENTORY & SUPPLY CHAIN</p>
              <h1>{pageTitle}</h1>
              <p className="subheading">
                {page === 'dashboard'
                  ? 'A consolidated view of inventory health and supply activity.'
                  : 'Manage records, monitor status and maintain operational traceability.'}
              </p>
            </div>
            <div className="heading-actions">
              <button
                className="secondary-btn"
                onClick={() => {
                  setRefreshing(true);
                  load(true);
                }}
              >
                <RefreshCw size={15} className={refreshing ? 'spin' : ''} />{' '}
                Refresh
              </button>
              {pageActions()}
            </div>
          </div>

          {page === 'dashboard' && (
            <>
              <div className="metric-grid">
                <Metric
                  icon={Package}
                  label="Inventory items"
                  value={allInventory.length}
                  note="Registered items"
                />
                <Metric
                  icon={Warehouse}
                  label="Available units"
                  value={allInventory
                    .reduce(
                      (a, i) =>
                        a +
                        Number(i.availableQuantity ?? i.currentQuantity ?? 0),
                      0
                    )
                    .toLocaleString()}
                  note="Across all locations"
                />
                <Metric
                  icon={AlertTriangle}
                  label="Low stock items"
                  value={alerts.length}
                  note="At or below reorder level"
                  tone={alerts.length ? 'warning' : ''}
                />
                <Metric
                  icon={ClipboardList}
                  label="Pending requests"
                  value={pendingProcurement.length}
                  note="Awaiting review"
                />
                <Metric
                  icon={Truck}
                  label="Open deliveries"
                  value={pendingDeliveries.length}
                  note="In the delivery pipeline"
                />
                <Metric
                  icon={Activity}
                  label="Stock movements"
                  value={movements.length}
                  note="Recorded transactions"
                />
              </div>
              <div className="dashboard-grid">
                <section className="panel chart-panel">
                  <div className="panel-head">
                    <div>
                      <h3>Inventory by category</h3>
                      <p>Current available units · demonstration data</p>
                    </div>
                    <span className="panel-icon">
                      <ChartNoAxesCombined size={17} />
                    </span>
                  </div>
                  <CategoryChart items={allInventory} />
                </section>
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <h3>Stock health</h3>
                      <p>Items grouped by current status</p>
                    </div>
                  </div>
                  <div className="health-list">
                    {[
                      [
                        'In stock',
                        allInventory.filter(
                          i =>
                            Number(i.availableQuantity ?? i.currentQuantity) >
                            Number(i.reorderLevel || 0)
                        ).length,
                        'good',
                      ],
                      [
                        'Low stock',
                        alerts.filter(
                          i =>
                            Number(i.availableQuantity ?? i.currentQuantity) > 0
                        ).length,
                        'warn',
                      ],
                      [
                        'Out of stock',
                        allInventory.filter(
                          i =>
                            Number(i.availableQuantity ?? i.currentQuantity) <=
                            0
                        ).length,
                        'bad',
                      ],
                    ].map(([label, count, tone]: any) => (
                      <div className="health-row" key={label}>
                        <span className={'health-dot ' + tone} />
                        <span>{label}</span>
                        <strong>{count}</strong>
                      </div>
                    ))}
                  </div>
                  <div className="panel-footnote">
                    Thresholds are evaluated from each item's reorder level.
                  </div>
                </section>
              </div>
              <div className="dashboard-grid lower-grid">
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <h3>Recent stock movements</h3>
                      <p>Latest recorded inventory activity</p>
                    </div>
                    <button
                      className="text-btn"
                      onClick={() => setPage('movements')}
                    >
                      View all <ChevronRight size={14} />
                    </button>
                  </div>
                  <div className="compact-list">
                    {movements.slice(0, 5).map(m => (
                      <div className="compact-row" key={m.id}>
                        <div
                          className={
                            'movement-icon ' +
                            (m.type === 'Stock In' ? 'in' : 'out')
                          }
                        >
                          {m.type === 'Stock In' ? (
                            <ArrowDownToLine size={15} />
                          ) : (
                            <ArrowUpFromLine size={15} />
                          )}
                        </div>
                        <div className="compact-main">
                          <strong>{m.itemName || m.itemId}</strong>
                          <span>
                            {m.reference || 'General'} · {dateLabel(m.date)}
                          </span>
                        </div>
                        <b>
                          {m.type === 'Stock In' ? '+' : '−'}
                          {m.quantity}
                        </b>
                      </div>
                    ))}
                    {!movements.length && (
                      <Empty text="No stock movements recorded yet." />
                    )}
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <h3>Items requiring attention</h3>
                      <p>Replenishment may be needed</p>
                    </div>
                    <button
                      className="text-btn"
                      onClick={() => setPage('alerts')}
                    >
                      View alerts <ChevronRight size={14} />
                    </button>
                  </div>
                  <div className="compact-list">
                    {alerts.slice(0, 5).map(i => (
                      <div className="alert-row" key={i.id}>
                        <div>
                          <strong>{i.name}</strong>
                          <span>
                            {i.itemId} · Reorder at {i.reorderLevel}
                          </span>
                        </div>
                        <b>{i.availableQuantity ?? i.currentQuantity} left</b>
                      </div>
                    ))}
                    {!alerts.length && (
                      <Empty text="No low-stock alerts at this time." />
                    )}
                  </div>
                </section>
              </div>
            </>
          )}

          {page === 'inventory' && (
            <section className="panel">
              <div className="panel-toolbar">
                <div>
                  <h3>Inventory register</h3>
                  <p>{allInventory.length} records · sample dataset</p>
                </div>
                <div className="toolbar-controls">
                  <div className="search-box">
                    <Search size={16} />
                    <input
                      value={query}
                      onChange={e => setQuery(e.target.value)}
                      placeholder="Search items or IDs"
                    />
                  </div>
                  <button
                    className="secondary-btn small"
                    onClick={() => setQuery('')}
                  >
                    <Filter size={14} /> Clear
                  </button>
                </div>
              </div>
              {renderTable('inventory')}
            </section>
          )}
          {page === 'movements' && (
            <section className="panel">
              <div className="panel-toolbar">
                <div>
                  <h3>Transaction history</h3>
                  <p>Stock changes are recorded as traceable events.</p>
                </div>
              </div>
              {renderTable('movements')}
            </section>
          )}
          {page === 'alerts' && (
            <section className="panel">
              <div className="panel-toolbar">
                <div>
                  <h3>Replenishment watchlist</h3>
                  <p>Items at or below their configured reorder level.</p>
                </div>
                <span className="status status-low-stock">
                  {alerts.length} active alerts
                </span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Item ID</th>
                      <th>Available</th>
                      <th>Minimum level</th>
                      <th>Reorder level</th>
                      <th>Priority</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {alerts.map(i => (
                      <tr key={i.id}>
                        <td>{i.name}</td>
                        <td>{i.itemId}</td>
                        <td>{i.availableQuantity ?? i.currentQuantity}</td>
                        <td>{i.minimumStockLevel}</td>
                        <td>{i.reorderLevel}</td>
                        <td>
                          <span
                            className={
                              'status ' +
                              (Number(
                                i.availableQuantity ?? i.currentQuantity
                              ) <= 0
                                ? 'status-out-of-stock'
                                : 'status-low-stock')
                            }
                          >
                            {Number(i.availableQuantity ?? i.currentQuantity) <=
                            0
                              ? 'Critical'
                              : 'High'}
                          </span>
                        </td>
                        <td>
                          <button
                            className="text-btn"
                            onClick={() => {
                              setPage('procurement');
                              setForm({
                                itemName: i.name,
                                itemId: i.itemId,
                                requestedQuantity: String(
                                  Math.max(
                                    1,
                                    Number(i.reorderLevel) * 2 -
                                      Number(
                                        i.availableQuantity ?? i.currentQuantity
                                      )
                                  )
                                ),
                                status: 'Draft',
                                requestedBy: user?.name || user?.email || '',
                              });
                              setModal({ table: 'procurement' });
                            }}
                          >
                            Create request
                          </button>
                          {i.alertAcknowledgedAt ? <span className="status status-active">Acknowledged</span> : <button className="text-btn" onClick={() => acknowledgeAlert(i)}>Acknowledge</button>}
                        </td>
                      </tr>
                    ))}
                    {!alerts.length && (
                      <tr>
                        <td colSpan={7}>
                          <Empty text="All tracked items are above their reorder thresholds." />
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {page === 'procurement' && (
            <section className="panel">
              <div className="panel-toolbar">
                <div>
                  <h3>Procurement register</h3>
                  <p>Request review, approval and order progress.</p>
                </div>
              </div>
              {renderTable('procurement')}
              {isManager && (
                <div className="approval-strip">
                  <strong>Approval queue</strong>
                  <span>
                    {pendingProcurement.length} requests awaiting review
                  </span>
                  {pendingProcurement.slice(0, 3).map(p => (
                    <div className="approval-item" key={p.id}>
                      <span>
                        {p.requestId || p.itemName} · {p.requestedQuantity}{' '}
                        units
                      </span>
                      <div>
                        <button
                          className="approve-btn"
                          onClick={() => approveRequest(p, 'Approved')}
                        >
                          <Check size={14} /> Approve
                        </button>
                        <button
                          className="reject-btn"
                          onClick={() => approveRequest(p, 'Rejected')}
                        >
                          <X size={14} /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
          {page === 'suppliers' && (
            <section className="panel">
              <div className="panel-toolbar">
                <div>
                  <h3>Supplier directory</h3>
                  <p>Fictional supplier records for demonstration only.</p>
                </div>
              </div>
              {renderTable('suppliers')}
            </section>
          )}
          {page === 'deliveries' && (
            <section className="panel">
              <div className="panel-toolbar">
                <div>
                  <h3>Delivery register</h3>
                  <p>
                    Inventory increases only after a goods receipt is recorded.
                  </p>
                </div>
              </div>
              {renderTable('deliveries')}
            </section>
          )}
          {page === 'reports' && (
            <>
              <div className="metric-grid report-metrics">
                <Metric
                  icon={Boxes}
                  label="Items tracked"
                  value={allInventory.length}
                />
                <Metric
                  icon={ArrowDownToLine}
                  label="Units received"
                  value={movements
                    .filter(m => m.type === 'Stock In')
                    .reduce((a, m) => a + Number(m.quantity), 0)}
                />
                <Metric
                  icon={ArrowUpFromLine}
                  label="Units issued"
                  value={movements
                    .filter(m => m.type === 'Stock Out')
                    .reduce((a, m) => a + Number(m.quantity), 0)}
                />
                <Metric
                  icon={Truck}
                  label="Delayed deliveries"
                  value={deliveries.filter(d => d.status === 'Delayed').length}
                />
              </div>
              <section className="panel">
                <div className="panel-toolbar">
                  <div>
                    <h3>Inventory report</h3>
                    <p>
                      Current stock snapshot · generated{' '}
                      {new Date().toLocaleString()}
                    </p>
                  </div>
                  <button
                    className="secondary-btn"
                    onClick={() => {
                      const csv = [
                        'Item ID,Name,Category,Current Quantity,Reserved,Available,Reorder Level,Location,Status',
                        ...allInventory.map(i =>
                          [
                            i.itemId,
                            i.name,
                            i.category,
                            i.currentQuantity,
                            i.reservedQuantity,
                            i.availableQuantity,
                            i.reorderLevel,
                            i.location,
                            i.status,
                          ]
                            .map(
                              v =>
                                '"' +
                                String(v ?? '').replaceAll('"', '""') +
                                '"'
                            )
                            .join(',')
                        ),
                      ].join('\n');
                      const a = document.createElement('a');
                      a.href = URL.createObjectURL(
                        new Blob([csv], { type: 'text/csv' })
                      );
                      a.download = 'sicpa-inventory-report.csv';
                      a.click();
                      URL.revokeObjectURL(a.href);
                    }}
                  >
                    <Download size={15} /> Export CSV
                  </button>
                </div>
                {renderTable('inventory')}
              </section>
            </>
          )}
          {page === 'team' && (
            <section className="panel settings-panel">
              <div className="panel-head">
                <div>
                  <h3>Role-based access</h3>
                  <p>Application roles are enforced by backend route guards.</p>
                </div>
              </div>
              {isAdmin && (
                <div className="team-invite-form">
                  <h4>Invite a team member</h4>
                  <div className="team-invite-controls">
                    <input type="email" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} placeholder="Verified email address" />
                    <select value={inviteRole} onChange={e => setInviteRole(e.target.value)}>
                      <option value="staff">Inventory Staff</option>
                      <option value="manager">Supervisor / Manager</option>
                      <option value="senior_management">Senior Management</option>
                    </select>
                    <button className="primary-btn" disabled={inviteBusy || !inviteEmail.trim()} onClick={inviteMember}>{inviteBusy ? 'Sending…' : 'Send invitation'}</button>
                  </div>
                  {inviteLink && <p className="muted-note">Email delivery was unavailable. Share this invitation link securely: <a href={inviteLink}>{inviteLink}</a></p>}
                  <h4>Current workspace members</h4>
                  {teamMembers.map(member => <div className="role-row" key={member.userId}><div className="role-symbol"><Users size={17} /></div><div><strong>{member.name || member.email || member.userId}</strong><span>{member.email || 'No email available'}</span></div><code>{roleNames[member.role] || member.role}</code></div>)}
                  {!teamMembers.length && <p className="muted-note">No additional team members have been assigned yet.</p>}
                </div>
              )}
              {Object.entries(roleNames).map(([key, label]) => (
                <div className="role-row" key={key}>
                  <div className="role-symbol">
                    <ShieldCheck size={17} />
                  </div>
                  <div>
                    <strong>{label}</strong>
                    <span>
                      {key === 'owner'
                        ? 'Full system configuration and team administration.'
                        : key === 'senior_management'
                          ? 'Management dashboards, reports and operational visibility.'
                          : key === 'manager'
                            ? 'Inventory oversight, procurement approvals and adjustments.'
                            : 'Inventory records, stock movements and procurement requests.'}
                    </span>
                  </div>
                  <code>{key}</code>
                </div>
              ))}
              <p className="muted-note">
                The AppDeploy account owner receives System Administrator access
                automatically. Additional team members must be invited by an
                authorized administrator from the team administration workflow.
              </p>
            </section>
          )}
          {page === 'audit' && (
            <section className="panel">
              <div className="panel-toolbar">
                <div>
                  <h3>Audit history</h3>
                  <p>Recorded changes and inventory transactions.</p>
                </div>
              </div>
              {renderTable('audit')}
            </section>
          )}
          {page === 'settings' && (
            <section className="panel settings-panel">
              <div className="panel-head">
                <div>
                  <h3>Workspace configuration</h3>
                  <p>Prototype settings and operational conventions.</p>
                </div>
              </div>
              <div className="setting-row">
                <div>
                  <strong>Application environment</strong>
                  <span>Academic demonstration workspace</span>
                </div>
                <span className="status status-active">Demo</span>
              </div>
              <div className="setting-row">
                <div>
                  <strong>Data classification</strong>
                  <span>
                    All seeded records are fictional and illustrative.
                  </span>
                </div>
                <span className="status status-active">Sample data</span>
              </div>
              <div className="setting-row">
                <div>
                  <strong>Inventory availability</strong>
                  <span>
                    Available quantity = current quantity − reserved quantity.
                  </span>
                </div>
              </div>
              <div className="setting-row">
                <div>
                  <strong>Goods receipt policy</strong>
                  <span>
                    Stock is increased only by a recorded stock-in transaction.
                  </span>
                </div>
              </div>
              <div className="setting-row">
                <div>
                  <strong>Application identity</strong>
                  <span>
                    Proposed management solution · not an official SICPA system.
                  </span>
                </div>
              </div>
            </section>
          )}
          <footer className="page-footer">
            <span>© 2026 SICPA Smart Inventory & Supply Chain Management</span>
            <span>
              Academic Prototype | Proposed Management Solution | Not an
              Official SICPA System
            </span>
          </footer>
        </div>
      </main>
      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <span className="eyebrow">RECORD MANAGEMENT</span>
                <h2>
                  {modal.record
                    ? 'Update record'
                    : 'Create ' + modal.table.slice(0, -1)}
                </h2>
              </div>
              <button className="icon-btn" onClick={() => setModal(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="form-grid">
              {(modal.table === 'inventory'
                ? [
                    ['itemId', 'Item ID'],
                    ['name', 'Item name'],
                    ['category', 'Category'],
                    ['unit', 'Unit of measurement'],
                    ['currentQuantity', 'Current quantity'],
                    ['reservedQuantity', 'Reserved quantity'],
                    ['minimumStockLevel', 'Minimum stock level'],
                    ['reorderLevel', 'Reorder level'],
                    ['location', 'Storage location'],
                    ['description', 'Description'],
                  ]
                : modal.table === 'procurement'
                  ? [
                      ['requestId', 'Request ID'],
                      ['itemId', 'Item ID'],
                      ['itemName', 'Item name'],
                      ['requestedQuantity', 'Requested quantity'],
                      ['reason', 'Reason'],
                      ['preferredSupplier', 'Preferred supplier'],
                      ['requestedBy', 'Requested by'],
                      ['requestDate', 'Request date'],
                      ['requiredDate', 'Required date'],
                      ['status', 'Status'],
                    ]
                  : modal.table === 'suppliers'
                    ? [
                        ['supplierId', 'Supplier ID'],
                        ['name', 'Supplier name'],
                        ['contactPerson', 'Contact person'],
                        ['email', 'Email'],
                        ['phone', 'Phone'],
                        ['address', 'Address'],
                        ['categories', 'Supplied categories'],
                        ['status', 'Status'],
                      ]
                    : [
                        ['deliveryId', 'Delivery ID'],
                        ['requestId', 'Procurement request ID'],
                        ['supplierName', 'Supplier'],
                        ['expectedDate', 'Expected date'],
                        ['orderedQuantity', 'Ordered quantity'],
                        ['receivedQuantity', 'Received quantity'],
                        ['status', 'Delivery status'],
                        ['remarks', 'Remarks'],
                      ]
              ).map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    readOnly={Boolean(modal.record && key === 'currentQuantity')}
                    value={form[key] || ''}
                    onChange={e =>
                      setForm(f => ({ ...f, [key]: e.target.value }))
                    }
                    placeholder={label}
                  />
                </label>
              ))}
            </div>
            <div className="modal-actions">
              <button className="secondary-btn" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button
                className="primary-btn"
                disabled={saving}
                onClick={saveRecord}
              >
                {saving ? 'Saving…' : 'Save record'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Metric({ icon: Icon, label, value, note, tone = '' }: any) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span>{label}</span>
        <div className={'metric-icon ' + tone}>
          <Icon size={17} />
        </div>
      </div>
      <strong>{value}</strong>
      <small>{note || 'Based on recorded application data'}</small>
    </div>
  );
}
function Empty({ text }: { text: string }) {
  return (
    <div className="empty-state">
      <div className="empty-symbol">
        <FileText size={18} />
      </div>
      <span>{text}</span>
    </div>
  );
}
function CategoryChart({ items }: { items: RecordRow[] }) {
  const groups = Object.entries(
    items.reduce((a: Record<string, number>, i) => {
      const k = i.category || 'Uncategorised';
      a[k] =
        (a[k] || 0) + Number(i.availableQuantity ?? i.currentQuantity ?? 0);
      return a;
    }, {})
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const max = Math.max(1, ...groups.map(g => g[1]));
  return (
    <div className="category-chart">
      {groups.map(([name, value], i) => (
        <div className="bar-row" key={name}>
          <div className="bar-label">
            <span>{name}</span>
            <b>{value.toLocaleString()}</b>
          </div>
          <div className="bar-track">
            <div
              className={'bar-fill bar-' + i}
              style={{ width: (value / max) * 100 + '%' }}
            />
          </div>
        </div>
      ))}
      {!groups.length && (
        <Empty text="Category data will appear as inventory records are added." />
      )}
    </div>
  );
}
export default App;
